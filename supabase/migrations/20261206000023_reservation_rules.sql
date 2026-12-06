-- Migration 23: reservation rules (user decisions 2026-12-06).
--   1. Fees: compute_fees() takes the rate; every third rental between the same renter and
--      owner (3rd, 6th, 9th...) costs 5% from each side instead of 7.5% (create_booking).
--      rentals_between() counts them; renter_loyalty() lets the item page show the benefit.
--   2. booking_transition(): no automatic suspension any more (staff decide; the point is still
--      counted), a pending refund row when the owner cancels after payment or the renter cancels
--      within 72 hours of paying, and the wording "דמי השריון" / "שריון הפריט".
--   3. my_bookings() also says whether I already rated the booking (i_reviewed), for the rating
--      reminders and the "rental finished" popup.
--   4. Handover photos are taken live: booking_media keeps when and where each one was taken,
--      and the owner (or renter) can add photos when the item comes back (stage 'return').

-- ---------------------------------------------------------------------------
-- 1. Fees
-- ---------------------------------------------------------------------------
drop function public.compute_fees(integer);
create function public.compute_fees(p_price_agorot integer, p_rate numeric default 0.075)
returns table (renter_fee integer, owner_fee integer, vat_included integer, deposit integer, pay_owner integer)
language sql immutable set search_path = '' as $$
  with f as (
    select round(p_price_agorot * p_rate)::integer as rf,
           round(p_price_agorot * p_rate)::integer as ofee
  )
  select f.rf, f.ofee,
         (f.rf + f.ofee) - round((f.rf + f.ofee) / 1.18)::integer,
         f.rf + f.ofee,
         p_price_agorot - f.ofee
  from f;
$$;
grant execute on function public.compute_fees(integer, numeric) to anon, authenticated, service_role;

-- Rentals that happened (paid or later) between one renter and one owner.
create or replace function public.rentals_between(p_renter uuid, p_owner uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.bookings b
  where b.renter_id = p_renter and b.owner_id = p_owner and b.status in ('paid', 'picked_up', 'completed');
$$;
revoke execute on function public.rentals_between(uuid, uuid) from public, anon, authenticated;

-- For the signed-in renter: how many rentals they already had with this owner.
create or replace function public.renter_loyalty(p_owner uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then 0 else public.rentals_between(auth.uid(), p_owner) end;
$$;
revoke execute on function public.renter_loyalty(uuid) from public, anon;
grant execute on function public.renter_loyalty(uuid) to authenticated;

create or replace function public.create_booking(p_item_id bigint, p_start date, p_end date,
                                                 p_message text default '')
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_item public.items;
  v_range daterange;
  v_days integer;
  v_units integer;
  v_price integer;
  v_fees record;
  v_rate numeric;
  v_row public.bookings;
begin
  if v_uid is null then
    raise exception 'יש להתחבר קודם' using errcode = 'insufficient_privilege';
  end if;
  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.status <> 'active' then
    raise exception 'הפריט לא זמין להשכרה' using errcode = 'no_data_found';
  end if;
  if v_item.owner_id = v_uid then
    raise exception 'אי אפשר להזמין פריט שלך' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.profile_private where user_id = v_uid
                 and (email_verified_at is not null or phone_verified_at is not null)) then
    raise exception 'צריך לאמת את החשבון לפני הזמנה ראשונה' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and suspended_until > now()) then
    raise exception 'החשבון מושעה זמנית' using errcode = 'insufficient_privilege';
  end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'תאריכים לא תקינים' using errcode = 'check_violation';
  end if;
  if p_start < public.israel_today() then
    raise exception 'אי אפשר להזמין תאריך שעבר' using errcode = 'check_violation';
  end if;
  v_days := p_end - p_start + 1;
  if v_days > 60 then
    raise exception 'אפשר להזמין עד 60 ימים ברצף' using errcode = 'check_violation';
  end if;

  v_range := daterange(p_start, p_end + 1, '[)');
  if exists (select 1 from public.availability_blocks b where b.item_id = p_item_id and b.during && v_range)
     or exists (select 1 from public.bookings b where b.item_id = p_item_id and b.during && v_range
                and b.status in ('approved', 'paid', 'picked_up')) then
    raise exception 'הפריט תפוס בחלק מהתאריכים' using errcode = 'exclusion_violation';
  end if;
  if exists (select 1 from public.bookings b where b.item_id = p_item_id and b.renter_id = v_uid
             and b.status in ('requested', 'approved') and b.during && v_range) then
    raise exception 'כבר שלחת בקשה לתאריכים האלה' using errcode = 'unique_violation';
  end if;

  v_units := public.price_units(v_item.price_unit, v_days);
  v_price := public.booking_price(v_item.price_agorot, v_item.week_price_agorot, v_item.price_unit, v_days);
  -- every third rental from the same owner (3rd, 6th, 9th...): 5% from each side instead of 7.5%
  v_rate := case when (public.rentals_between(v_uid, v_item.owner_id) + 1) % 3 = 0 then 0.05 else 0.075 end;
  select * into v_fees from public.compute_fees(v_price, v_rate);

  insert into public.bookings (item_id, renter_id, owner_id, during, status, units, price_agorot,
                               renter_fee_agorot, owner_fee_agorot, vat_included_agorot, deposit_agorot,
                               pay_owner_agorot, request_message, expires_at)
  values (p_item_id, v_uid, v_item.owner_id, v_range, 'requested', v_units, v_price,
          v_fees.renter_fee, v_fees.owner_fee, v_fees.vat_included, v_fees.deposit, v_fees.pay_owner,
          public.mask_contacts(left(p_message, 1000)), now() + interval '24 hours')
  returning * into v_row;

  perform public.notify_user(v_item.owner_id, 'booking_request', 'בקשה חדשה: ' || v_item.title,
    'יש לך 24 שעות לאשר או לדחות.', '/bookings/' || v_row.id);
  return v_row;
end $$;


-- ---------------------------------------------------------------------------
-- 2. Status changes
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
        when 'picked_up' then 'שני הצדדים אישרו את מצב הפריט. הפריט נמסר.'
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
drop function public.my_bookings(bigint);
create function public.my_bookings(p_booking_id bigint default null)
returns table (
  id bigint, role text, status public.booking_status,
  first_day date, last_day date, units integer, price_unit public.price_unit,
  price_agorot integer, deposit_agorot integer, pay_owner_agorot integer, owner_fee_agorot integer,
  request_message text, created_at timestamptz, responded_at timestamptz, expires_at timestamptz,
  cancelled_at timestamptz, paid_at timestamptz, picked_up_at timestamptz, completed_at timestamptz,
  item_id bigint, item_title text, item_cover_path text, item_city text,
  other_id uuid, other_first_name text, other_avatar_path text, other_read_at timestamptz,
  last_message text, last_message_at timestamptz, last_message_mine boolean, unread integer,
  i_reviewed boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid)
  select b.id,
         case when b.owner_id = me.uid then 'owner' else 'renter' end,
         b.status, lower(b.during), upper(b.during) - 1, b.units, i.price_unit,
         b.price_agorot, b.deposit_agorot, b.pay_owner_agorot, b.owner_fee_agorot,
         b.request_message, b.created_at, b.responded_at, b.expires_at,
         b.cancelled_at, b.paid_at, b.picked_up_at, b.completed_at,
         i.id, i.title,
         (select ph.storage_path from public.item_photos ph
          where ph.item_id = i.id and ph.media_type = 'image' order by ph.sort, ph.id limit 1),
         ci.name_he,
         o.id, o.first_name, o.avatar_path,
         case when b.owner_id = me.uid then b.renter_read_at else b.owner_read_at end,
         lm.body, lm.created_at, lm.sender_id = me.uid,
         (select count(*)::integer from public.booking_messages m
          where m.booking_id = b.id and m.sender_id <> me.uid
            and m.created_at > coalesce(case when b.owner_id = me.uid then b.owner_read_at else b.renter_read_at end, '-infinity'))
         + case when b.owner_id = me.uid and b.status = 'requested' and b.owner_read_at is null then 1 else 0 end,
         exists (select 1 from public.reviews r where r.booking_id = b.id and r.reviewer_id = me.uid)
  from public.bookings b
  cross join me
  join public.items i on i.id = b.item_id
  join public.cities ci on ci.id = i.city_id
  join public.profiles o on o.id = case when b.owner_id = me.uid then b.renter_id else b.owner_id end
  left join lateral (select m.body, m.created_at, m.sender_id from public.booking_messages m
                     where m.booking_id = b.id order by m.created_at desc, m.id desc limit 1) lm on true
  where me.uid is not null and me.uid in (b.owner_id, b.renter_id)
    and (p_booking_id is null or b.id = p_booking_id)
  order by coalesce(lm.created_at, b.created_at) desc;
$$;
revoke execute on function public.my_bookings(bigint) from public, anon;
grant execute on function public.my_bookings(bigint) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Live photos: when and where, and photos when the item comes back
-- ---------------------------------------------------------------------------
alter table public.booking_media
  add column taken_at timestamptz,          -- the device clock when the photo was taken
  add column lat double precision,          -- where (null when the device refused the location)
  add column lon double precision,
  add column accuracy_m real;

-- The return: while the item is out (picked_up), either side may add photos of it.
create or replace function public.return_open(p_booking text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_booking ~ '^\d{1,18}$' then exists (
    select 1 from public.bookings b
    where b.id = p_booking::bigint and (select auth.uid()) in (b.owner_id, b.renter_id)
      and b.status = 'picked_up') else false end;
$$;
revoke execute on function public.return_open(text) from public, anon;
grant execute on function public.return_open(text) to authenticated;

drop policy "booking media: add own on pickup day" on public.booking_media;
create policy "booking media: add own on pickup day" on public.booking_media for insert to authenticated
  with check (uploader_id = (select auth.uid())
              and ((stage = 'pickup' and public.pickup_open(booking_id::text))
                or (stage = 'return' and public.return_open(booking_id::text))));
drop policy "booking media: remove own on pickup day" on public.booking_media;
create policy "booking media: remove own on pickup day" on public.booking_media for delete to authenticated
  using (uploader_id = (select auth.uid())
         and ((stage = 'pickup' and public.pickup_open(booking_id::text))
           or (stage = 'return' and public.return_open(booking_id::text))));

drop policy "handover: upload own on pickup day" on storage.objects;
create policy "handover: upload own on pickup day" on storage.objects for insert to authenticated
  with check (bucket_id = 'handover' and (storage.foldername(name))[2] = (select auth.uid())::text
              and (public.pickup_open((storage.foldername(name))[1]) or public.return_open((storage.foldername(name))[1])));
drop policy "handover: delete own on pickup day" on storage.objects;
create policy "handover: delete own on pickup day" on storage.objects for delete to authenticated
  using (bucket_id = 'handover' and (storage.foldername(name))[2] = (select auth.uid())::text
         and (public.pickup_open((storage.foldername(name))[1]) or public.return_open((storage.foldername(name))[1])));
