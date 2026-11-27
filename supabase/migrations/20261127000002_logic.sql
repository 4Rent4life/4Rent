-- 4Rent business logic: fees, user bootstrap, item guards, booking flow,
-- contact reveal, search, reviews, message masking.
-- Every security definer function pins search_path = '' and qualifies names.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

-- "System" = no signed-in user: service role (server, webhooks, cron) or SQL editor.
create or replace function public.is_system()
returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is null;
$$;

create or replace function public.israel_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Jerusalem')::date;
$$;

-- Hide phone numbers and emails in free text written before payment,
-- so the two sides cannot take the deal off the platform.
create or replace function public.mask_contacts(p_text text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(coalesce(p_text, ''), '(\+?972|0)[\s.-]*5\d([\s.-]*\d){7}', '[מספר טלפון הוסתר]', 'g'),
             '\d([\s.-]*\d){8,}', '[מספר הוסתר]', 'g'),
           '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[מייל הוסתר]', 'g');
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Fees. 7.5% renter + 7.5% owner = 15%, VAT included (4Rent absorbs the VAT).
-- Renter pays the deposit (both fees) on site and the rest to the owner.
-- vat_included is the VAT part inside the deposit, for invoices and accounting:
-- deposit − deposit / 1.18.
-- ₪600 (60000) → fees 4500 + 4500, deposit 9000 (of which VAT 1373), pay owner 55500.
-- ---------------------------------------------------------------------------
create or replace function public.compute_fees(p_price_agorot integer)
returns table (renter_fee integer, owner_fee integer, vat_included integer, deposit integer, pay_owner integer)
language sql immutable set search_path = '' as $$
  with f as (
    select round(p_price_agorot * 0.075)::integer as rf,
           round(p_price_agorot * 0.075)::integer as ofee
  )
  select f.rf, f.ofee,
         (f.rf + f.ofee) - round((f.rf + f.ofee) / 1.18)::integer,
         f.rf + f.ofee,
         p_price_agorot - f.ofee
  from f;
$$;

-- How many price units a date span costs. Day: per day. Week: per started week.
-- Weekend and event: one fixed price.
create or replace function public.price_units(p_unit public.price_unit, p_days integer)
returns integer language sql immutable set search_path = '' as $$
  select case p_unit
    when 'day' then greatest(p_days, 1)
    when 'week' then greatest(ceil(p_days / 7.0)::integer, 1)
    else 1
  end;
$$;

-- ---------------------------------------------------------------------------
-- New users: create profile, private row and default notification channels.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_default public.channel[];
begin
  insert into public.profiles (id) values (new.id);
  insert into public.profile_private (user_id, phone, phone_verified_at, email, email_verified_at)
  values (new.id, new.phone, new.phone_confirmed_at, new.email, new.email_confirmed_at);

  v_default := case when new.phone is not null and new.phone <> '' then array['sms']::public.channel[]
                    else array['email']::public.channel[] end;
  insert into public.notification_prefs (user_id, event, channels)
  select new.id, e, case when e = 'marketing' then '{}'::public.channel[] else v_default end
  from unnest(enum_range(null::public.notification_event)) as e;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep verified phone / email in sync when the user verifies or changes them.
create or replace function public.handle_user_contact_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profile_private set
    phone = new.phone,
    phone_verified_at = new.phone_confirmed_at,
    email = new.email,
    email_verified_at = new.email_confirmed_at,
    updated_at = now()
  where user_id = new.id;
  return new;
end $$;

create trigger on_auth_user_contact_changed
  after update of phone, phone_confirmed_at, email, email_confirmed_at on auth.users
  for each row execute function public.handle_user_contact_change();

create trigger profile_private_touch before update on public.profile_private
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Items: owners cannot publish themselves, change counters or take over items.
-- New listings wait for staff approval (pending_review → active).
-- ---------------------------------------------------------------------------
-- Not security definer on purpose: current_user tells us who is writing.
-- A client writes as 'authenticated'; our own security definer functions
-- (reviews, view counter) write as the table owner and are trusted.
create or replace function public.guard_item()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_staff boolean := current_user not in ('authenticated', 'anon') or public.is_admin();
begin
  if tg_op = 'INSERT' then
    if not v_staff then
      new.owner_id := auth.uid();
      new.approved_at := null; new.views := 0; new.rating_avg := null; new.rating_count := 0;
      new.is_featured := false;
      if new.status not in ('draft', 'pending_review') then
        raise exception 'מודעה חדשה נשמרת כטיוטה או נשלחת לאישור' using errcode = 'check_violation';
      end if;
    end if;
  else
    new.updated_at := now();
    if not v_staff then
      if new.owner_id <> old.owner_id or new.approved_at is distinct from old.approved_at
         or new.is_featured <> old.is_featured
         or new.views <> old.views or new.rating_avg is distinct from old.rating_avg
         or new.rating_count <> old.rating_count then
        raise exception 'אין הרשאה לשנות את השדות האלה' using errcode = 'insufficient_privilege';
      end if;
      if new.status <> old.status and not (
           (old.status in ('draft', 'rejected') and new.status = 'pending_review')
        or (old.status in ('pending_review', 'rejected') and new.status = 'draft')
        or (old.status = 'active' and new.status = 'paused')
        or (old.status = 'paused' and new.status = 'active' and old.approved_at is not null)
        or (old.status <> 'removed' and new.status = 'removed')) then
        raise exception 'אי אפשר להעביר מודעה מ-% ל-%', old.status, new.status using errcode = 'check_violation';
      end if;
    elsif new.status = 'active' and new.approved_at is null then
      new.approved_at := now();
    end if;
  end if;

  -- phone verification is required before a first listing goes to review
  if new.status = 'pending_review' and not v_staff then
    if tg_op = 'UPDATE' then
      if old.status = 'pending_review' then
        return new;
      end if;
    end if;
    if not exists (select 1 from public.profile_private pp
                   where pp.user_id = new.owner_id and pp.phone_verified_at is not null) then
      raise exception 'צריך לאמת מספר טלפון לפני פרסום מודעה' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger items_guard before insert or update on public.items
  for each row execute function public.guard_item();

create or replace function public.increment_item_views(p_item_id bigint)
returns void language sql security definer set search_path = '' as $$
  update public.items set views = views + 1 where id = p_item_id and status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- In-site notification helper (the bell). External SMS/WhatsApp/email is sent
-- by the server from the same events.
-- ---------------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_event public.notification_event,
                                              p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, event, title, body, link)
  values (p_user, p_event, p_title, p_body, p_link);
$$;

-- ---------------------------------------------------------------------------
-- Bookings. Clients never write the table directly: they call these functions.
-- ---------------------------------------------------------------------------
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
  if not exists (select 1 from public.profile_private where user_id = v_uid and phone_verified_at is not null) then
    raise exception 'צריך לאמת מספר טלפון לפני הזמנה ראשונה' using errcode = 'check_violation';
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
  v_price := v_item.price_agorot * v_units;
  select * into v_fees from public.compute_fees(v_price);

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

-- All status changes go through here. Who may do what:
--   owner : requested→approved|declined, approved|paid→cancelled_by_owner, paid→picked_up, picked_up→completed
--   renter: requested|approved|paid→cancelled_by_renter, paid→picked_up
--   system: anything below, plus requested|approved→expired and approved→paid (payment webhook only)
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
      -- after approval the renter has 24 hours to pay the deposit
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
        when 'approved' then 'בעל הפריט אישר. אפשר לשלם את מקדמת השירות.'
        when 'declined' then 'בעל הפריט לא יכול בתאריכים האלה.'
        when 'cancelled_by_owner' then 'בעל הפריט ביטל את ההזמנה. מקדמת השירות תוחזר במלואה.'
        when 'cancelled_by_renter' then 'השוכר ביטל את ההזמנה.'
        when 'picked_up' then 'הפריט נמסר.'
        when 'completed' then 'ההשכרה הסתיימה. אפשר לדרג.'
        else 'סטטוס ההזמנה עודכן.' end,
      '/bookings/' || v_b.id);
  elsif p_to in ('paid', 'expired') then
    perform public.notify_user(v_b.renter_id, 'booking_update', v_title,
      case p_to when 'paid' then 'התשלום התקבל. פרטי הקשר וכתובת האיסוף זמינים עכשיו.'
                else 'הבקשה פגה בלי תשובה. לא חויבת.' end, '/bookings/' || v_b.id);
    if p_to = 'paid' then
      perform public.notify_user(v_b.owner_id, 'booking_update', v_title,
        'השוכר שילם את מקדמת השירות. פרטי הקשר זמינים עכשיו.', '/bookings/' || v_b.id);
    end if;
  end if;
  return v_b;
end $$;

-- Cron job (server, every few minutes): expire requests and unpaid approvals.
create or replace function public.expire_overdue_bookings()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_n integer := 0;
begin
  for v_id in select id from public.bookings
              where status in ('requested', 'approved') and expires_at < now()
              for update skip locked loop
    perform public.booking_transition(v_id, 'expired');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Contact details of the other side. Only after the deposit is paid.
create or replace function public.get_booking_contact(p_booking_id bigint)
returns table (role text, first_name text, phone text, pickup_address text, pickup_notes text)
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
    raise exception 'פרטי הקשר נחשפים אחרי תשלום מקדמת השירות' using errcode = 'insufficient_privilege';
  end if;

  if v_uid = v_b.renter_id then
    return query
      select 'owner'::text, p.first_name, pp.phone, ip.pickup_address, ip.pickup_notes
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      left join public.item_private ip on ip.item_id = v_b.item_id
      where p.id = v_b.owner_id;
  else
    return query
      select 'renter'::text, p.first_name, pp.phone, null::text, null::text
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      where p.id = v_b.renter_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Search. Runs with the caller's rights, so RLS limits it to visible items.
-- ---------------------------------------------------------------------------
create or replace function public.distance_km(lat1 double precision, lon1 double precision,
                                              lat2 double precision, lon2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)));
$$;

-- Busy date ranges per item (no booking details), readable by everyone so the
-- calendar and search can hide taken dates. Runs with the view owner's rights
-- on purpose: it exposes only item_id and dates, never who booked.
create or replace view public.bookings_busy with (security_invoker = false) as
  select b.item_id, b.during
  from public.bookings b
  where b.status in ('approved', 'paid', 'picked_up');

create or replace function public.search_items(
  p_q text default null,
  p_category text default null,
  p_region text default null,
  p_city_id integer default null,
  p_start date default null,
  p_end date default null,
  p_lat double precision default null,
  p_lon double precision default null,
  p_sort text default 'new',            -- new | views | rating | distance | price
  p_limit integer default 50,
  p_offset integer default 0)
returns table (
  id bigint, title text, category_id text, price_agorot integer, price_unit public.price_unit,
  city text, region_id text, lat double precision, lon double precision,
  owner_first_name text, owner_verified boolean, owner_trusted boolean,
  rating_avg numeric, rating_count integer, views integer, is_featured boolean, created_at timestamptz,
  cover_path text, distance_km double precision)
language sql stable set search_path = '' as $$
  select i.id, i.title, i.category_id, i.price_agorot, i.price_unit,
         ci.name_he, ci.region_id, i.lat, i.lon,
         p.first_name, p.id_verified_at is not null, p.is_trusted,
         i.rating_avg, i.rating_count, i.views, i.is_featured, i.created_at,
         (select ph.storage_path from public.item_photos ph where ph.item_id = i.id order by ph.sort limit 1),
         case when p_lat is not null and p_lon is not null
              then public.distance_km(p_lat, p_lon, i.lat, i.lon) end
  from public.items i
  join public.cities ci on ci.id = i.city_id
  join public.categories c on c.id = i.category_id
  left join public.profiles p on p.id = i.owner_id
  where i.status = 'active'
    and (p_category is null or i.category_id = p_category)
    and (p_region is null or ci.region_id = p_region)
    and (p_city_id is null or i.city_id = p_city_id)
    and (coalesce(trim(p_q), '') = '' or not exists (
          select 1 from unnest(regexp_split_to_array(trim(p_q), '\s+')) w
          where (i.title || ' ' || i.description || ' ' || c.name_he || ' ' || c.search_words)
                not ilike '%' || w || '%'))
    and (p_start is null or not exists (
          select 1 from public.availability_blocks b
          where b.item_id = i.id and b.during && daterange(p_start, coalesce(p_end, p_start) + 1, '[)')))
    and (p_start is null or not exists (
          select 1 from public.bookings_busy bb
          where bb.item_id = i.id and bb.during && daterange(p_start, coalesce(p_end, p_start) + 1, '[)')))
  order by
    case when p_sort = 'distance' and p_lat is not null
         then public.distance_km(p_lat, p_lon, i.lat, i.lon) end asc nulls last,
    case when p_sort = 'views' then i.views end desc nulls last,
    case when p_sort = 'rating' then i.rating_avg end desc nulls last,
    case when p_sort = 'price' then i.price_agorot end asc nulls last,
    i.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

-- ---------------------------------------------------------------------------
-- Reviews: only parties of a completed booking, once each; keep averages.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_review()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = new.booking_id;
  if not found or v_b.status <> 'completed' then
    raise exception 'אפשר לדרג רק אחרי שההשכרה הסתיימה' using errcode = 'check_violation';
  end if;
  if new.reviewer_id not in (v_b.renter_id, v_b.owner_id) then
    raise exception 'אין הרשאה לדרג את ההזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  new.reviewer_is_renter := new.reviewer_id = v_b.renter_id;
  new.reviewee_id := case when new.reviewer_is_renter then v_b.owner_id else v_b.renter_id end;
  new.item_id := v_b.item_id;
  return new;
end $$;

create trigger reviews_prepare before insert on public.reviews
  for each row execute function public.prepare_review();

create or replace function public.refresh_review_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p set
    rating_avg = s.avg, rating_count = s.n
  from (select round(avg(rating)::numeric, 1) as avg, count(*)::integer as n
        from public.reviews where reviewee_id = new.reviewee_id) s
  where p.id = new.reviewee_id;

  if new.reviewer_is_renter then
    update public.items i set
      rating_avg = s.avg, rating_count = s.n
    from (select round(avg(rating)::numeric, 1) as avg, count(*)::integer as n
          from public.reviews where item_id = new.item_id and reviewer_is_renter) s
    where i.id = new.item_id;
  end if;
  return null;
end $$;

create trigger reviews_stats after insert on public.reviews
  for each row execute function public.refresh_review_stats();

-- ---------------------------------------------------------------------------
-- Messages: only parties, only while the booking is live; before payment,
-- phone numbers and emails are hidden so the deal stays on the platform.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = new.booking_id;
  if not found or new.sender_id not in (v_b.renter_id, v_b.owner_id) then
    raise exception 'אין הרשאה לשלוח הודעה בהזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status not in ('requested', 'approved', 'paid', 'picked_up') then
    raise exception 'ההזמנה סגורה להודעות' using errcode = 'check_violation';
  end if;
  if v_b.status in ('requested', 'approved') then
    new.body := public.mask_contacts(new.body);
  end if;
  return new;
end $$;

create trigger booking_messages_prepare before insert on public.booking_messages
  for each row execute function public.prepare_message();
