-- Migration 24: handover and return documentation (user decisions 2026-12-06).
--
-- At the pickup (booking paid, from the first rental day) and at the return (booking picked_up)
-- each side documents the item on their own phone, in this order:
--   1. photos: at least one photo, up to 5 photos and 1 video (or a waiver: "I chose not to
--      photograph and know what that means"),
--   2. a short checklist that confirms what was checked and documented,
--   3. an optional note,
--   4. sending it (submit_handover). At the return the owner also says "returned fine" or
--      "returned with a remark" (a remark needs a note).
-- The other side then answers the sent report in one tap (answer_handover): "approved", or at the
-- return also "disputed" with a note. Both views are kept; 4Rent does not decide between them.
-- When both sides sent and answered, the booking moves on (pickup -> picked_up, return ->
-- completed). If someone does not answer, 24 hours after the last report was sent the
-- booking moves on anyway and the missing answers are recorded as "no_answer"
-- (settle_overdue_handovers, run by the booking cron job).
-- Rental terms: the renter accepts them with the request (stamped by a trigger; the site
-- requires the checkbox) and the owner with the approval (booking_transition stamps it).
-- Replaces migration 12's confirm_pickup and the pickup_ok_* columns.

-- ---------------------------------------------------------------------------
-- 1. Reports
-- ---------------------------------------------------------------------------
create table public.handover_reports (
  booking_id bigint not null references public.bookings (id) on delete cascade,
  stage text not null check (stage in ('pickup', 'return')),
  side text not null check (side in ('owner', 'renter')),
  user_id uuid not null references public.profiles (id),
  checks text[] not null default '{}',
  note text check (char_length(note) <= 1000),
  no_media boolean not null default false,              -- chose not to photograph (waiver)
  outcome text check (outcome in ('ok', 'issue')),       -- owner at the return only
  submitted_at timestamptz not null default now(),
  answer text check (answer in ('approved', 'disputed', 'no_answer')),   -- the other side's answer
  answer_note text check (char_length(answer_note) <= 1000),
  answered_at timestamptz,
  primary key (booking_id, stage, side)
);
alter table public.handover_reports enable row level security;
create policy "handover reports: the two sides" on public.handover_reports for select to authenticated
  using (public.is_booking_party(booking_id::text));
grant select on public.handover_reports to authenticated;

alter table public.bookings
  add column terms_renter_at timestamptz,   -- the renter accepted the rental terms (with the request)
  add column terms_owner_at timestamptz;    -- the owner accepted them (with the approval)

create or replace function public.bookings_stamp_renter_terms()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.terms_renter_at := now();
  return new;
end $$;
create trigger bookings_stamp_renter_terms before insert on public.bookings
  for each row execute function public.bookings_stamp_renter_terms();

-- The checklist lines each side must tick (keys; the texts are on the site, lib/handover.ts).
create or replace function public.handover_required_checks(p_stage text, p_side text, p_no_media boolean)
returns text[] language sql immutable set search_path = '' as $$
  select case
    when p_stage = 'pickup' then
      (case when p_no_media then '{}'::text[] else array['photos'] end) || array['works', 'parts', 'return_plan']
    when p_side = 'owner' then
      (case when p_no_media then '{}'::text[] else array['photos'] end) || array['compared', 'parts_counted']
    else
      (case when p_no_media then '{}'::text[] else array['photos'] end) || array['handed_back', 'parts_back']
  end;
$$;

-- Both sides sent their report for the stage and both were answered.
create or replace function public.handover_done(p_booking bigint, p_stage text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) = 2 and bool_and(answer is not null)
  from public.handover_reports where booking_id = p_booking and stage = p_stage;
$$;

-- Media: at most 5 photos and 1 video per side and stage, and nothing changes after sending.
create or replace function public.booking_media_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.booking_media := coalesce(new, old);
begin
  if (select auth.uid()) is null then return coalesce(new, old); end if;   -- system / cascades
  if exists (select 1 from public.handover_reports h join public.bookings b on b.id = h.booking_id
             where h.booking_id = r.booking_id and h.stage = r.stage and h.user_id = r.uploader_id) then
    raise exception 'התיעוד כבר נשלח. כדי לשנות אותו, פתחו אותו לעריכה.' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.booking_media m
      where m.booking_id = r.booking_id and m.stage = r.stage and m.uploader_id = r.uploader_id
        and m.media_type = r.media_type) >= (case r.media_type when 'video' then 1 else 5 end) then
    raise exception '%', case r.media_type when 'video' then 'אפשר סרטון אחד בלבד. כדי לצלם אחר, מחקו את הקודם.'
                                          else 'אפשר עד 5 תמונות. כדי לצלם אחרת, מחקו אחת מהקודמות.' end
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end $$;
drop trigger booking_media_resets_ok on public.booking_media;
drop function public.booking_media_resets_ok();
create trigger booking_media_rules before insert or delete on public.booking_media
  for each row execute function public.booking_media_rules();

-- ---------------------------------------------------------------------------
-- 2. booking_transition: as migration 23, except
--   * paid -> picked_up and picked_up -> completed only once both sides documented and answered
--     (handover_done); the renter may close the return too; the system (cron fallback) always
--   * the owner's approval stamps terms_owner_at
-- ---------------------------------------------------------------------------
create or replace function public.booking_transition(p_booking_id bigint, p_to public.booking_status)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
  v_role text;
  v_ok boolean;
  v_title text;
  v_other uuid;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'ההזמנה לא נמצאה' using errcode = 'no_data_found';
  end if;

  v_role := case
    when public.is_system() or public.is_admin() then 'system'
    when v_uid = v_b.owner_id then 'owner'
    when v_uid = v_b.renter_id then 'renter'
    else null end;
  if v_role is null then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;

  v_ok := case v_role
    when 'owner' then
         (v_b.status = 'requested' and p_to in ('approved', 'declined'))
      or (v_b.status in ('approved', 'paid') and p_to = 'cancelled_by_owner')
      or (v_b.status = 'paid' and p_to = 'picked_up')
      or (v_b.status = 'picked_up' and p_to = 'completed')
    when 'renter' then
         (v_b.status in ('requested', 'approved', 'paid') and p_to = 'cancelled_by_renter')
      or (v_b.status = 'paid' and p_to = 'picked_up')
      or (v_b.status = 'picked_up' and p_to = 'completed')
    else
         (v_b.status = 'requested' and p_to in ('approved', 'declined', 'expired', 'cancelled_by_renter'))
      or (v_b.status = 'approved' and p_to in ('paid', 'expired', 'cancelled_by_owner', 'cancelled_by_renter'))
      or (v_b.status = 'paid' and p_to in ('picked_up', 'cancelled_by_owner', 'cancelled_by_renter'))
      or (v_b.status = 'picked_up' and p_to = 'completed')
    end;
  if not v_ok then
    raise exception 'אי אפשר להעביר הזמנה מ-% ל-%', v_b.status, p_to using errcode = 'check_violation';
  end if;

  if p_to = 'picked_up' and v_role <> 'system' and not public.handover_done(p_booking_id, 'pickup') then
    raise exception 'המסירה נרשמת אחרי ששני הצדדים תיעדו ואישרו אותה' using errcode = 'check_violation';
  end if;
  if p_to = 'completed' and v_role <> 'system' and not public.handover_done(p_booking_id, 'return') then
    raise exception 'ההשכרה נסגרת אחרי ששני הצדדים תיעדו ואישרו את ההחזרה' using errcode = 'check_violation';
  end if;

  if p_to = 'approved' and upper(v_b.during) <= public.israel_today() then
    raise exception 'מועד ההזמנה כבר עבר' using errcode = 'check_violation';
  end if;

  begin
    update public.bookings set
      status = p_to,
      terms_owner_at = case when p_to = 'approved' and v_role = 'owner' then now() else terms_owner_at end,
      responded_at = case when p_to in ('approved', 'declined') then now() else responded_at end,
      paid_at = case when p_to = 'paid' then now() else paid_at end,
      cancelled_at = case when p_to::text like 'cancelled%' then now() else cancelled_at end,
      picked_up_at = case when p_to = 'picked_up' then now() else picked_up_at end,
      completed_at = case when p_to = 'completed' then now() else completed_at end,
      -- after approval the renter has 24 hours to pay (cleared while payments are not live, migration 9)
      expires_at = case when p_to = 'approved' then now() + interval '24 hours' else null end
    where id = p_booking_id
    returning * into v_b;
  exception when exclusion_violation then
    raise exception 'הפריט כבר הוזמן לחלק מהתאריכים האלה' using errcode = 'exclusion_violation';
  end;

  -- a reliability point when an owner cancels a booking that was already confirmed; staff
  -- decide on suspension (no automatic suspension, user decision 2026-12-06)
  if p_to = 'cancelled_by_owner' then
    update public.profiles set reliability_strikes = reliability_strikes + 1 where id = v_b.owner_id;
  end if;

  -- money back to the renter: always when the owner cancels after payment; when the renter
  -- cancels within 72 hours of paying. Later renter cancellations follow the consumer protection
  -- law and are handled by staff. The refund row is "pending" until the payment provider does it.
  if v_b.paid_at is not null and (p_to = 'cancelled_by_owner'
      or (p_to = 'cancelled_by_renter' and now() - v_b.paid_at <= interval '72 hours')) then
    insert into public.payments (booking_id, kind, status, amount_agorot, provider)
    select v_b.id, 'refund', 'pending', v_b.deposit_agorot,
           coalesce((select p.provider from public.payments p where p.booking_id = v_b.id and p.kind = 'charge'
                     order by p.id desc limit 1), 'manual');
  end if;

  select title into v_title from public.items where id = v_b.item_id;
  v_other := case when v_uid = v_b.owner_id then v_b.renter_id
                  when v_uid = v_b.renter_id then v_b.owner_id
                  else null end;
  if v_other is not null then
    perform public.notify_user(v_other, 'booking_update', v_title,
      case p_to
        when 'approved' then 'בעל הפריט אישר. אפשר לשריין את הפריט.'
        when 'declined' then 'בעל הפריט לא יכול בתאריכים האלה.'
        when 'cancelled_by_owner' then 'בעל הפריט ביטל את ההזמנה. דמי השריון יוחזרו אליך במלואם.'
        when 'cancelled_by_renter' then 'השוכר ביטל את ההזמנה.'
        when 'picked_up' then 'שני הצדדים תיעדו ואישרו את המסירה. הפריט אצל השוכר.'
        when 'completed' then 'ההשכרה הסתיימה. הדירוג שלך חשוב לשניכם: לוקח 10 שניות.'
        else 'סטטוס ההזמנה עודכן.' end,
      '/bookings/' || v_b.id);
  elsif p_to in ('paid', 'expired') then
    perform public.notify_user(v_b.renter_id, 'booking_update', v_title,
      case p_to when 'paid' then 'התשלום התקבל. פרטי הקשר וכתובת האיסוף זמינים עכשיו.'
                else 'הבקשה פגה בלי תשובה. לא חויבת.' end, '/bookings/' || v_b.id);
    if p_to = 'paid' then
      perform public.notify_user(v_b.owner_id, 'booking_update', v_title,
        'השוכר שריין את הפריט. פרטי הקשר זמינים עכשיו.', '/bookings/' || v_b.id);
    end if;
  end if;
  return v_b;
end $$;


-- ---------------------------------------------------------------------------
-- 3. My bookings, with "did I rate it"

-- ---------------------------------------------------------------------------
-- 3. Sending, answering and reopening a report
-- ---------------------------------------------------------------------------
-- Is this stage open for documenting now?
create or replace function public.handover_stage_open(p_b public.bookings, p_stage text)
returns boolean language sql stable set search_path = '' as $$
  select case p_stage
    when 'pickup' then p_b.status = 'paid' and lower(p_b.during) <= public.israel_today()
    when 'return' then p_b.status = 'picked_up'
    else false end;
$$;

-- Moves the booking on when both sides sent and answered.
create or replace function public.handover_settle(p_booking bigint, p_stage text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.handover_done(p_booking, p_stage) then return; end if;
  if p_stage = 'pickup' and (select status from public.bookings where id = p_booking) = 'paid' then
    perform public.booking_transition(p_booking, 'picked_up');
  elsif p_stage = 'return' and (select status from public.bookings where id = p_booking) = 'picked_up' then
    perform public.booking_transition(p_booking, 'completed');
  end if;
end $$;

create or replace function public.submit_handover(p_booking_id bigint, p_stage text, p_checks text[],
  p_note text default null, p_no_media boolean default false, p_outcome text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
  v_side text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_title text;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_uid is null or v_uid not in (v_b.owner_id, v_b.renter_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  v_side := case when v_uid = v_b.owner_id then 'owner' else 'renter' end;
  if not public.handover_stage_open(v_b, p_stage) then
    raise exception '%', case p_stage when 'pickup' then 'תיעוד המסירה נפתח ביום תחילת ההשכרה, אחרי שריון הפריט'
                                       else 'תיעוד ההחזרה פתוח רק כשהפריט אצל השוכר' end
      using errcode = 'check_violation';
  end if;
  if not p_no_media and not exists (select 1 from public.booking_media m
      where m.booking_id = p_booking_id and m.stage = p_stage and m.uploader_id = v_uid) then
    raise exception 'צריך לצלם לפחות תמונה אחת, או לסמן שבחרת לא לצלם' using errcode = 'check_violation';
  end if;
  if not (coalesce(p_checks, '{}') @> public.handover_required_checks(p_stage, v_side, p_no_media)) then
    raise exception 'צריך לסמן את כל השורות ברשימת הבדיקה' using errcode = 'check_violation';
  end if;
  if p_stage = 'return' and v_side = 'owner' and coalesce(p_outcome, '') not in ('ok', 'issue') then
    raise exception 'בחרו אם הפריט חזר תקין או עם הערה' using errcode = 'check_violation';
  end if;
  if p_outcome = 'issue' and char_length(coalesce(v_note, '')) < 3 then
    raise exception 'כתבו בהערות מה ההערה או הפער' using errcode = 'check_violation';
  end if;

  insert into public.handover_reports (booking_id, stage, side, user_id, checks, note, no_media, outcome)
  values (p_booking_id, p_stage, v_side, v_uid, p_checks, v_note, p_no_media,
          case when p_stage = 'return' and v_side = 'owner' then p_outcome end)
  on conflict (booking_id, stage, side) do update set
    checks = excluded.checks, note = excluded.note, no_media = excluded.no_media, outcome = excluded.outcome,
    submitted_at = now(), answer = null, answer_note = null, answered_at = null;

  select title into v_title from public.items where id = v_b.item_id;
  perform public.notify_user(case when v_side = 'owner' then v_b.renter_id else v_b.owner_id end,
    'booking_update', v_title,
    case p_stage when 'pickup' then 'הצד השני שלח את תיעוד המסירה. נשאר לעבור עליו ולאשר.'
                 else 'הצד השני שלח את תיעוד ההחזרה. נשאר לעבור עליו ולענות.' end,
    '/bookings/' || p_booking_id || '/pickup');
  perform public.handover_settle(p_booking_id, p_stage);
end $$;

-- Answer the other side's report: approved, or (at the return) disputed with a note.
create or replace function public.answer_handover(p_booking_id bigint, p_stage text, p_answer text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_other text;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_uid is null or v_uid not in (v_b.owner_id, v_b.renter_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if not public.handover_stage_open(v_b, p_stage) then
    raise exception 'השלב הזה כבר נסגר' using errcode = 'check_violation';
  end if;
  if p_answer not in ('approved', 'disputed') or (p_answer = 'disputed' and p_stage <> 'return') then
    raise exception 'תשובה לא מוכרת' using errcode = 'check_violation';
  end if;
  if p_answer = 'disputed' and char_length(coalesce(v_note, '')) < 3 then
    raise exception 'כתבו במה את/ה לא מסכים/ה' using errcode = 'check_violation';
  end if;
  v_other := case when v_uid = v_b.owner_id then 'renter' else 'owner' end;
  update public.handover_reports set answer = p_answer, answer_note = v_note, answered_at = now()
  where booking_id = p_booking_id and stage = p_stage and side = v_other;
  if not found then
    raise exception 'הצד השני עוד לא שלח את התיעוד שלו' using errcode = 'check_violation';
  end if;
  perform public.handover_settle(p_booking_id, p_stage);
end $$;

-- Take my sent report back to change it (the other side's answer to it is cleared with it).
create or replace function public.reopen_handover(p_booking_id bigint, p_stage text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_uid is null or v_uid not in (v_b.owner_id, v_b.renter_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if not public.handover_stage_open(v_b, p_stage) then
    raise exception 'השלב הזה כבר נסגר' using errcode = 'check_violation';
  end if;
  delete from public.handover_reports where booking_id = p_booking_id and stage = p_stage and user_id = v_uid;
end $$;

-- ---------------------------------------------------------------------------
-- 4. The 24-hour fallback (cron): 24 hours after the last report of a stage was sent, the
--    missing answers become "no_answer" and the booking moves on (at the pickup only when both
--    sides sent a report; at the return also when only one side did).
-- ---------------------------------------------------------------------------
create or replace function public.settle_overdue_handovers()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_n integer := 0;
  v_title text;
begin
  if not public.is_system() then
    raise exception 'רק המערכת מריצה את זה' using errcode = 'insufficient_privilege';
  end if;
  for r in
    select h.booking_id, h.stage, count(*) as sent, b.owner_id, b.renter_id, b.item_id
    from public.handover_reports h join public.bookings b on b.id = h.booking_id
    where (h.stage = 'pickup' and b.status = 'paid') or (h.stage = 'return' and b.status = 'picked_up')
    group by h.booking_id, h.stage, b.owner_id, b.renter_id, b.item_id
    having max(h.submitted_at) < now() - interval '24 hours'
  loop
    if r.stage = 'pickup' and r.sent < 2 then continue; end if;
    update public.handover_reports set answer = 'no_answer', answered_at = now()
    where booking_id = r.booking_id and stage = r.stage and answer is null;
    perform public.booking_transition(r.booking_id, case r.stage when 'pickup' then 'picked_up' else 'completed' end::public.booking_status);
    select title into v_title from public.items where id = r.item_id;
    perform public.notify_user(u, 'booking_update', v_title,
      case r.stage when 'pickup' then 'עברו 24 שעות בלי תשובה, אז המסירה נרשמה לפי התיעוד שנשלח.'
                   else 'עברו 24 שעות בלי תשובה, אז ההחזרה נרשמה לפי התיעוד שנשלח וההשכרה נסגרה. אפשר לדרג.' end,
      '/bookings/' || r.booking_id || '/pickup')
    from unnest(array[r.owner_id, r.renter_id]) u;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.run_booking_jobs()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_key text;
begin
  perform public.expire_overdue_bookings();
  perform public.settle_overdue_handovers();
  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'site_url';
    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'cron_key';
  exception when others then return;   -- no vault here
  end;
  if v_url is null or v_key is null then return; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using rtrim(v_url, '/') || '/api/cron/bookings',
          jsonb_build_object('content-type', 'application/json', 'x-cron-key', v_key),
          '{}'::jsonb;
end $$;

-- ---------------------------------------------------------------------------
-- 5. The old pickup confirmation (migration 12) goes away
-- ---------------------------------------------------------------------------
drop function public.confirm_pickup(bigint);
alter table public.bookings drop column pickup_ok_owner_at, drop column pickup_ok_renter_at;

-- ---------------------------------------------------------------------------
-- Execute rights
-- ---------------------------------------------------------------------------
revoke execute on function public.bookings_stamp_renter_terms() from public, anon, authenticated;
revoke execute on function public.handover_required_checks(text, text, boolean) from public, anon, authenticated;
revoke execute on function public.handover_done(bigint, text) from public, anon, authenticated;
revoke execute on function public.booking_media_rules() from public, anon, authenticated;
revoke execute on function public.handover_stage_open(public.bookings, text) from public, anon, authenticated;
revoke execute on function public.handover_settle(bigint, text) from public, anon, authenticated;
revoke execute on function public.settle_overdue_handovers() from public, anon, authenticated;
revoke execute on function public.run_booking_jobs() from public, anon, authenticated;
revoke execute on function public.submit_handover(bigint, text, text[], text, boolean, text) from public, anon;
revoke execute on function public.answer_handover(bigint, text, text, text) from public, anon;
revoke execute on function public.reopen_handover(bigint, text) from public, anon;
grant execute on function public.submit_handover(bigint, text, text[], text, boolean, text) to authenticated, service_role;
grant execute on function public.answer_handover(bigint, text, text, text) to authenticated, service_role;
grant execute on function public.reopen_handover(bigint, text) to authenticated, service_role;
grant execute on function public.settle_overdue_handovers() to service_role;
grant execute on function public.run_booking_jobs() to service_role;
