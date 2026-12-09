-- Review fixes (7.12.2026):
--  1. Phones and emails are hidden in an item's title and description, like in chat (before,
--     an owner could write a number there and the renter would skip the reservation fees).
--  2. A new listing that contains a forbidden word does not go live: it waits (pending_review)
--     and the staff get a bell alert. Staff can approve it by setting it active.
--  3. Reports: any signed-in user can report an item, a profile or a chat message.

-- ---------------------------------------------------------------------------
-- 1. Contacts hidden in the listing text
-- ---------------------------------------------------------------------------
create or replace function public.mask_item_text()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.title := public.mask_contacts(new.title);
  new.description := case when new.description is null then null else public.mask_contacts(new.description) end;
  return new;
end $$;

create trigger items_mask_text before insert or update of title, description on public.items
  for each row execute function public.mask_item_text();

-- ---------------------------------------------------------------------------
-- 2. Forbidden words: the listing waits for staff
-- ---------------------------------------------------------------------------
create table public.forbidden_words (
  word text primary key
);
alter table public.forbidden_words enable row level security;
revoke all on public.forbidden_words from public, anon, authenticated;

-- Items the terms forbid (weapons, drugs, explosives). Staff add or remove words with SQL.
insert into public.forbidden_words (word) values
  ('נשק'), ('אקדח'), ('אקדחים'), ('רובה'), ('רובים'), ('תחמושת'), ('רימון'), ('חומרי נפץ'), ('זיקוקים'),
  ('סמים'), ('קוקאין'), ('הרואין'), ('גראס'), ('קנאביס'), ('מריחואנה'), ('תרופות מרשם'),
  ('gun'), ('pistol'), ('rifle'), ('ammo'), ('explosive'), ('cocaine'), ('heroin'), ('cannabis'), ('marijuana');

-- true when the text has a forbidden word as a whole word (also with a one-letter Hebrew prefix
-- like ה / ו / ב / ל / מ / כ / ש in front of it)
create or replace function public.has_forbidden_word(p_text text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare w text;
begin
  for w in select word from public.forbidden_words loop
    if lower(coalesce(p_text, '')) ~ ('(^|[^א-תa-z0-9])[והבלמכש]?' || regexp_replace(lower(w), '([^א-תa-z0-9 ])', '\\\1', 'g') || '([^א-תa-z0-9]|$)') then
      return true;
    end if;
  end loop;
  return false;
end $$;

-- Runs after items_guard (triggers fire in name order). Only for people writing from the site:
-- staff and the server are never held back.
create or replace function public.screen_item()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active')
     and public.has_forbidden_word(new.title || ' ' || coalesce(new.description, '')) then
    new.status := 'pending_review';
    new.approved_at := null;
    insert into public.notifications (user_id, event, title, body, link)
    select p.id, 'listing_update', 'פריט ממתין לבדיקה', new.title, '/admin/items'
    from public.profiles p where p.is_admin;
  end if;
  return new;
end $$;

create trigger items_screen before insert or update on public.items
  for each row execute function public.screen_item();

revoke execute on function public.mask_item_text() from public, anon, authenticated;
revoke execute on function public.has_forbidden_word(text) from public, anon, authenticated;
revoke execute on function public.screen_item() from public, anon, authenticated;
-- ---------------------------------------------------------------------------
-- 3. Reports: the table exists since migration 1; the site files a report only through this
--    function (message reports are stored against their booking)
-- ---------------------------------------------------------------------------
revoke insert on public.reports from authenticated;

-- one open report per person and subject
create unique index reports_open_once on public.reports
  (reporter_id, coalesce(item_id, 0), coalesce(reported_user_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(booking_id, 0))
  where status = 'open';

create or replace function public.report_content(p_type text, p_target text, p_reason text, p_details text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_item bigint; v_user uuid; v_booking bigint;
  v_id bigint;
begin
  if v_me is null then raise exception 'צריך להתחבר כדי לדווח' using errcode = 'insufficient_privilege'; end if;
  if p_reason not in ('misleading', 'forbidden', 'abusive', 'other') then
    raise exception 'סיבת הדיווח לא מוכרת' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.reports where reporter_id = v_me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'שלחתם הרבה דיווחים בשעה האחרונה. נסו שוב מאוחר יותר.' using errcode = 'check_violation';
  end if;
  if p_type = 'item' then
    select id into v_item from public.items where id::text = p_target;
    if v_item is null then raise exception 'המודעה לא נמצאה' using errcode = 'check_violation'; end if;
  elsif p_type = 'profile' then
    select id into v_user from public.profiles where id::text = p_target;
    if v_user is null then raise exception 'המשתמש לא נמצא' using errcode = 'check_violation'; end if;
  elsif p_type = 'message' then   -- p_target = the booking whose chat it is
    select b.id into v_booking from public.bookings b
      where b.id::text = p_target and v_me in (b.renter_id, b.owner_id);
    if v_booking is null then raise exception 'השיחה לא נמצאה' using errcode = 'check_violation'; end if;
  else
    raise exception 'סוג דיווח לא מוכר' using errcode = 'check_violation';
  end if;

  insert into public.reports (reporter_id, item_id, reported_user_id, booking_id, reason, details)
  values (v_me, v_item, v_user, v_booking, p_reason, coalesce(nullif(left(btrim(coalesce(p_details, '')), 500), ''), ''))
  on conflict do nothing
  returning id into v_id;

  if v_id is null then   -- already reported and still open
    select id into v_id from public.reports
      where reporter_id = v_me and status = 'open'
        and coalesce(item_id, 0) = coalesce(v_item, 0)
        and coalesce(reported_user_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(v_user, '00000000-0000-0000-0000-000000000000'::uuid)
        and coalesce(booking_id, 0) = coalesce(v_booking, 0);
  else
    insert into public.notifications (user_id, event, title, body, link)
    select p.id, 'listing_update', 'דיווח חדש', 'דיווח חדש ממתין לבדיקה', '/admin/reports'
    from public.profiles p where p.is_admin;
  end if;
  return v_id;
end $$;

revoke execute on function public.report_content(text, text, text, text) from public, anon, authenticated;
grant execute on function public.report_content(text, text, text, text) to authenticated;
