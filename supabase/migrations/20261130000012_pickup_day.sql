-- Pickup day ("יום האיסוף") and wording (built 2026-11-30).
--
-- 1. From the first rental day, on a paid booking, both sides photograph the item
--    (photos and videos, private bucket `handover`, rows in booking_media). Each
--    side then confirms the item is in good order and that the media shows it.
--    Adding or removing media clears both confirmations. When both confirmed,
--    the booking moves to picked_up (confirm_pickup). The owner or renter can no
--    longer jump from paid to picked_up without the two confirmations.
-- 2. Wording: "דמי תפעול" instead of "מקדמת שירות" in notifications and errors.
--
-- Online payment of the operating fees runs in test mode for now: the server
-- writes a payments row with provider 'test' and moves the booking to paid as
-- the system (no client can do either).

-- ---------------------------------------------------------------------------
-- 1. Pickup media and confirmations
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column pickup_ok_owner_at timestamptz,
  add column pickup_ok_renter_at timestamptz;

create table public.booking_media (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings (id) on delete cascade,
  uploader_id uuid not null default auth.uid() references public.profiles (id),
  stage text not null default 'pickup' check (stage in ('pickup', 'return')),
  storage_path text not null unique,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  created_at timestamptz not null default now(),
  -- files live at <booking id>/<uploader id>/<file> in the handover bucket
  constraint booking_media_path_own check (storage_path like booking_id::text || '/' || uploader_id::text || '/%')
);
create index booking_media_booking_idx on public.booking_media (booking_id);
alter table public.booking_media enable row level security;

-- Is the signed-in user one of the two sides? (text folder name or id; false for anything else)
create or replace function public.is_booking_party(p_booking text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_booking ~ '^\d{1,18}$' then exists (
    select 1 from public.bookings b
    where b.id = p_booking::bigint and (select auth.uid()) in (b.owner_id, b.renter_id)) else false end;
$$;

-- The pickup page takes photos from the first rental day until the last, while the booking is paid.
create or replace function public.pickup_open(p_booking text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_booking ~ '^\d{1,18}$' then exists (
    select 1 from public.bookings b
    where b.id = p_booking::bigint and (select auth.uid()) in (b.owner_id, b.renter_id)
      and b.status = 'paid'
      and lower(b.during) <= public.israel_today() and upper(b.during) > public.israel_today()) else false end;
$$;

create policy "booking media: the two sides" on public.booking_media for select to authenticated
  using (public.is_booking_party(booking_id::text));
create policy "booking media: add own on pickup day" on public.booking_media for insert to authenticated
  with check (uploader_id = (select auth.uid()) and stage = 'pickup' and public.pickup_open(booking_id::text));
create policy "booking media: remove own on pickup day" on public.booking_media for delete to authenticated
  using (uploader_id = (select auth.uid()) and public.pickup_open(booking_id::text));
grant select, insert, delete on public.booking_media to authenticated;

-- new or removed media: both sides confirm again
create or replace function public.booking_media_resets_ok()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set pickup_ok_owner_at = null, pickup_ok_renter_at = null
  where id = coalesce(new.booking_id, old.booking_id) and status = 'paid'
    and (pickup_ok_owner_at is not null or pickup_ok_renter_at is not null);
  return null;
end $$;
create trigger booking_media_resets_ok after insert or delete on public.booking_media
  for each row execute function public.booking_media_resets_ok();

-- Private bucket: only the two sides can see the files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('handover', 'handover', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create policy "handover: the two sides read" on storage.objects for select to authenticated
  using (bucket_id = 'handover' and public.is_booking_party((storage.foldername(name))[1]));
create policy "handover: upload own on pickup day" on storage.objects for insert to authenticated
  with check (bucket_id = 'handover' and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.pickup_open((storage.foldername(name))[1]));
create policy "handover: delete own on pickup day" on storage.objects for delete to authenticated
  using (bucket_id = 'handover' and (storage.foldername(name))[2] = (select auth.uid())::text
         and public.pickup_open((storage.foldername(name))[1]));

-- One side confirms; when both have, the item counts as handed over (picked_up).
create or replace function public.confirm_pickup(p_booking_id bigint)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
  v_title text;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_uid is null or v_uid not in (v_b.owner_id, v_b.renter_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status <> 'paid' then
    raise exception 'אפשר לאשר את מצב הפריט רק אחרי תשלום דמי התפעול ולפני המסירה' using errcode = 'check_violation';
  end if;
  if lower(v_b.during) > public.israel_today() then
    raise exception 'אישור מצב הפריט נפתח ביום תחילת ההשכרה' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.booking_media m
                 where m.booking_id = p_booking_id and m.uploader_id = v_uid and m.stage = 'pickup') then
    raise exception 'צריך להעלות לפחות תמונה או סרטון אחד של הפריט לפני האישור' using errcode = 'check_violation';
  end if;

  update public.bookings set
    pickup_ok_owner_at = case when v_uid = owner_id then now() else pickup_ok_owner_at end,
    pickup_ok_renter_at = case when v_uid = renter_id then now() else pickup_ok_renter_at end
  where id = p_booking_id
  returning * into v_b;

  if v_b.pickup_ok_owner_at is not null and v_b.pickup_ok_renter_at is not null then
    v_b := public.booking_transition(p_booking_id, 'picked_up');
  else
    select title into v_title from public.items where id = v_b.item_id;
    perform public.notify_user(case when v_uid = v_b.owner_id then v_b.renter_id else v_b.owner_id end,
      'booking_update', v_title, 'הצד השני אישר את מצב הפריט. נשאר רק האישור שלך.',
      '/bookings/' || p_booking_id || '/pickup');
  end if;
  return v_b;
end $$;

-- ---------------------------------------------------------------------------
-- booking_transition: same as migration 2, except
--   * owner / renter: paid → picked_up only after both pickup confirmations
--   * wording: דמי תפעול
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
    else
         (v_b.status = 'requested' and p_to in ('approved', 'declined', 'expired', 'cancelled_by_renter'))
      or (v_b.status = 'approved' and p_to in ('paid', 'expired', 'cancelled_by_owner', 'cancelled_by_renter'))
      or (v_b.status = 'paid' and p_to in ('picked_up', 'cancelled_by_owner', 'cancelled_by_renter'))
      or (v_b.status = 'picked_up' and p_to = 'completed')
    end;
  if not v_ok then
    raise exception 'אי אפשר להעביר הזמנה מ-% ל-%', v_b.status, p_to using errcode = 'check_violation';
  end if;

  if p_to = 'picked_up' and v_role <> 'system'
     and (v_b.pickup_ok_owner_at is null or v_b.pickup_ok_renter_at is null) then
    raise exception 'המסירה נרשמת אחרי ששני הצדדים צילמו ואישרו את מצב הפריט' using errcode = 'check_violation';
  end if;

  if p_to = 'approved' and upper(v_b.during) <= public.israel_today() then
    raise exception 'מועד ההזמנה כבר עבר' using errcode = 'check_violation';
  end if;

  begin
    update public.bookings set
      status = p_to,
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

  -- reliability strikes when an owner cancels a booking that was already confirmed
  if p_to = 'cancelled_by_owner' then
    update public.profiles set
      reliability_strikes = reliability_strikes + 1,
      suspended_until = case
        when reliability_strikes + 1 >= 3 then 'infinity'::timestamptz
        when reliability_strikes + 1 = 2 then now() + interval '30 days'
        else suspended_until end
    where id = v_b.owner_id;
  end if;

  select title into v_title from public.items where id = v_b.item_id;
  v_other := case when v_uid = v_b.owner_id then v_b.renter_id
                  when v_uid = v_b.renter_id then v_b.owner_id
                  else null end;
  if v_other is not null then
    perform public.notify_user(v_other, 'booking_update', v_title,
      case p_to
        when 'approved' then 'בעל הפריט אישר. אפשר לשלם את דמי התפעול.'
        when 'declined' then 'בעל הפריט לא יכול בתאריכים האלה.'
        when 'cancelled_by_owner' then 'בעל הפריט ביטל את ההזמנה. דמי התפעול יוחזרו במלואם.'
        when 'cancelled_by_renter' then 'השוכר ביטל את ההזמנה.'
        when 'picked_up' then 'שני הצדדים אישרו את מצב הפריט. הפריט נמסר.'
        when 'completed' then 'ההשכרה הסתיימה. אפשר לדרג.'
        else 'סטטוס ההזמנה עודכן.' end,
      '/bookings/' || v_b.id);
  elsif p_to in ('paid', 'expired') then
    perform public.notify_user(v_b.renter_id, 'booking_update', v_title,
      case p_to when 'paid' then 'התשלום התקבל. פרטי הקשר וכתובת האיסוף זמינים עכשיו.'
                else 'הבקשה פגה בלי תשובה. לא חויבת.' end, '/bookings/' || v_b.id);
    if p_to = 'paid' then
      perform public.notify_user(v_b.owner_id, 'booking_update', v_title,
        'השוכר שילם את דמי התפעול. פרטי הקשר זמינים עכשיו.', '/bookings/' || v_b.id);
    end if;
  end if;
  return v_b;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Wording in the contact reveal
-- ---------------------------------------------------------------------------
create or replace function public.get_booking_contact(p_booking_id bigint)
returns table (role text, first_name text, last_name text, phone text, pickup_address text, pickup_notes text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_b public.bookings;
  v_uid uuid := auth.uid();
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_uid is null or v_uid not in (v_b.renter_id, v_b.owner_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status not in ('paid', 'picked_up', 'completed') then
    raise exception 'פרטי הקשר נחשפים אחרי תשלום דמי התפעול' using errcode = 'insufficient_privilege';
  end if;

  if v_uid = v_b.renter_id then
    return query
      select 'owner'::text, p.first_name, pp.last_name, pp.phone, ip.pickup_address, ip.pickup_notes
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      left join public.item_private ip on ip.item_id = v_b.item_id
      where p.id = v_b.owner_id;
  else
    return query
      select 'renter'::text, p.first_name, pp.last_name, pp.phone, null::text, null::text
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      where p.id = v_b.renter_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Execute rights
-- ---------------------------------------------------------------------------
revoke execute on function public.is_booking_party(text) from public, anon;
revoke execute on function public.pickup_open(text) from public, anon;
revoke execute on function public.confirm_pickup(bigint) from public, anon;
revoke execute on function public.booking_media_resets_ok() from public, anon, authenticated;
grant execute on function public.is_booking_party(text) to authenticated, service_role;
grant execute on function public.pickup_open(text) to authenticated, service_role;
grant execute on function public.confirm_pickup(bigint) to authenticated, service_role;
