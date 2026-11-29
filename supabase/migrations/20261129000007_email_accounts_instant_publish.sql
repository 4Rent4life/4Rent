-- Email accounts and instant publishing (decided by the user on 2026-11-29).
--
-- 1. Accounts verify their EMAIL with a 6-digit code (Supabase email OTP)
--    instead of an SMS. Sign-up still asks for a mobile number: it is the
--    contact revealed to the other side after payment, but it is not verified.
--    Sign-in stays username + password: the server looks up the email for the
--    username (email_for_username, service role only) and signs in with it.
-- 2. Listings go live at once: no staff approval. A verified (email or phone)
--    account that is not suspended may publish. Staff can still reject/remove.
-- 3. Every new listing notifies staff in the site (bell). The server also
--    sends staff an email.
-- 4. The item-photos bucket accepts videos too (up to 50 MB).
-- 5. search_items returns the description and all photos/videos of an item.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.profile_private
  add column terms_accepted_at timestamptz,
  add column terms_version text check (char_length(terms_version) <= 20);

alter table public.item_photos
  add column media_type text not null default 'image' check (media_type in ('image', 'video'));

-- ---------------------------------------------------------------------------
-- Sign-up: names, username, phone, terms and marketing consent from the metadata
-- supabase.auth.signUp({ email, password, options: { data: {
--   first_name, last_name, username, phone, terms_version, marketing } } })
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := public.normalize_username(v_meta ->> 'username');
  v_first text := nullif(left(trim(v_meta ->> 'first_name'), 40), '');
  v_last text := nullif(left(trim(v_meta ->> 'last_name'), 40), '');
  v_phone text := nullif(regexp_replace(coalesce(nullif(new.phone, ''), v_meta ->> 'phone', ''), '\D', '', 'g'), '');
  v_terms text := nullif(left(trim(v_meta ->> 'terms_version'), 20), '');
  v_default public.channel[];
begin
  if v_username is null or v_username !~ '^[a-z0-9_.]{3,20}$' then
    -- accounts created without a username (staff tools, imports) get a placeholder
    v_username := 'user_' || right(replace(new.id::text, '-', ''), 14);
  elsif exists (select 1 from public.profile_private where username = v_username) then
    raise exception 'שם המשתמש תפוס' using errcode = 'unique_violation';
  end if;

  -- Israeli mobile 05XXXXXXXX -> 9725XXXXXXXX (E.164 without the plus, like auth.users.phone)
  if v_phone ~ '^05\d{8}$' then v_phone := '972' || substr(v_phone, 2); end if;
  if v_phone is not null and v_phone !~ '^9725\d{8}$' then v_phone := null; end if;

  insert into public.profiles (id, first_name) values (new.id, v_first);
  insert into public.profile_private (user_id, username, last_name, phone, phone_verified_at, email, email_verified_at,
                                      terms_accepted_at, terms_version, marketing_opt_in_at)
  values (new.id, v_username, v_last, v_phone, new.phone_confirmed_at, new.email, new.email_confirmed_at,
          case when v_terms is not null then now() end, v_terms,
          case when v_meta ->> 'marketing' = 'true' then now() end);

  v_default := case when new.phone_confirmed_at is not null then array['sms']::public.channel[]
                    else array['email']::public.channel[] end;
  insert into public.notification_prefs (user_id, event, channels)
  select new.id, e, case when e = 'marketing' then '{}'::public.channel[] else v_default end
  from unnest(enum_range(null::public.notification_event)) as e;
  return new;
end $$;

-- Keep email / phone in step with Supabase Auth. Email accounts have no phone in
-- auth.users (it was given at sign-up, unverified), so only a phone that Auth
-- itself holds replaces the stored one.
create or replace function public.handle_user_contact_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profile_private set
    phone = coalesce(nullif(new.phone, ''), phone),
    phone_verified_at = case when nullif(new.phone, '') is not null then new.phone_confirmed_at else phone_verified_at end,
    email = new.email,
    email_verified_at = new.email_confirmed_at,
    updated_at = now()
  where user_id = new.id;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Bookings: a verified account (email or phone) may book. Same as migration 2 otherwise.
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

-- Sign-in and password reset: the verified email of a username. SERVER ONLY
-- (service role), so a username can never be turned into an email in the browser.
create or replace function public.email_for_username(p_username text)
returns text language sql stable security definer set search_path = '' as $$
  select u.email from public.profile_private pp
  join auth.users u on u.id = pp.user_id
  where pp.username = public.normalize_username(p_username)
    and u.email is not null and u.email_confirmed_at is not null;
$$;

-- ---------------------------------------------------------------------------
-- Items: publishing goes live at once
-- ---------------------------------------------------------------------------
-- Not security definer on purpose: current_user tells us who is writing (see migration 2).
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
      if new.status not in ('draft', 'active') then
        raise exception 'מודעה חדשה נשמרת כטיוטה או מתפרסמת' using errcode = 'check_violation';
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
           (old.status in ('draft', 'pending_review') and new.status = 'active')
        or (old.status in ('pending_review', 'rejected', 'active', 'paused') and new.status = 'draft')
        or (old.status = 'active' and new.status = 'paused')
        or (old.status = 'paused' and new.status = 'active')
        or (old.status <> 'removed' and new.status = 'removed')) then
        raise exception 'אי אפשר להעביר מודעה מ-% ל-%', old.status, new.status using errcode = 'check_violation';
      end if;
    end if;
  end if;

  -- going live: a verified account that is not suspended
  if new.status = 'active' and not v_staff
     and (tg_op = 'INSERT' or old.status <> 'active') then
    if not exists (select 1 from public.profile_private pp
                   where pp.user_id = new.owner_id
                     and (pp.email_verified_at is not null or pp.phone_verified_at is not null)) then
      raise exception 'צריך לאמת את החשבון לפני פרסום מודעה' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.profiles p
               where p.id = new.owner_id and p.suspended_until > now()) then
      raise exception 'החשבון מושעה זמנית ולא ניתן לפרסם מודעות' using errcode = 'check_violation';
    end if;
  end if;

  if new.status = 'active' and new.approved_at is null then
    new.approved_at := now();            -- first time live (no staff step any more)
  end if;
  return new;
end $$;

-- Staff hear about every listing the first time it goes live (in-site bell).
create or replace function public.notify_staff_new_item()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.approved_at is null) then
    insert into public.notifications (user_id, event, title, body, link)
    select p.id, 'listing_update', 'פריט חדש פורסם', new.title, '/item/' || new.id
    from public.profiles p where p.is_admin;
  end if;
  return new;
end $$;

create trigger items_notify_staff after insert or update of status on public.items
  for each row execute function public.notify_staff_new_item();

-- ---------------------------------------------------------------------------
-- Storage: videos too
-- ---------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 52428800,         -- 50 MB (videos); photos are limited to 8 MB in the form
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
where id = 'item-photos';

-- ---------------------------------------------------------------------------
-- search_items: description and all media
-- ---------------------------------------------------------------------------
drop function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer);
create function public.search_items(
  p_q text default null,
  p_category text default null,
  p_region text default null,
  p_city_id integer default null,
  p_start date default null,
  p_end date default null,
  p_lat double precision default null,
  p_lon double precision default null,
  p_sort text default 'new',
  p_limit integer default 50,
  p_offset integer default 0)
returns table (
  id bigint, title text, category_id text, price_agorot integer, price_unit public.price_unit,
  city text, region_id text, lat double precision, lon double precision,
  owner_first_name text, owner_verified boolean, owner_trusted boolean,
  rating_avg numeric, rating_count integer, views integer, is_featured boolean, created_at timestamptz,
  cover_path text, distance_km double precision, description text, media jsonb)
language sql stable set search_path = '' as $$
  select i.id, i.title, i.category_id, i.price_agorot, i.price_unit,
         ci.name_he, ci.region_id, i.lat, i.lon,
         p.first_name, p.id_verified_at is not null, p.is_trusted,
         i.rating_avg, i.rating_count, i.views, i.is_featured, i.created_at,
         (select ph.storage_path from public.item_photos ph
          where ph.item_id = i.id and ph.media_type = 'image' order by ph.sort, ph.id limit 1),
         case when p_lat is not null and p_lon is not null
              then public.distance_km(p_lat, p_lon, i.lat, i.lon) end,
         i.description,
         coalesce((select jsonb_agg(jsonb_build_object('path', ph.storage_path, 'type', ph.media_type) order by ph.sort, ph.id)
                   from public.item_photos ph where ph.item_id = i.id), '[]'::jsonb)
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
    and (p_start is null or not public.item_is_busy(i.id, daterange(p_start, coalesce(p_end, p_start) + 1, '[)')))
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
-- Execute rights (Supabase grants new functions to anon/authenticated by default)
-- ---------------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_contact_change() from public, anon, authenticated;
revoke execute on function public.create_booking(bigint, date, date, text) from public, anon;
grant execute on function public.create_booking(bigint, date, date, text) to authenticated, service_role;
revoke execute on function public.email_for_username(text) from public, anon, authenticated;
revoke execute on function public.guard_item() from public, anon, authenticated;
revoke execute on function public.notify_staff_new_item() from public, anon, authenticated;
revoke execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) from public;

grant execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) to anon, authenticated, service_role;
grant execute on function public.email_for_username(text) to service_role;
