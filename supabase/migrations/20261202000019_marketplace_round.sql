-- Marketplace round (2026-12-02):
--   * listings: optional deposit (paid directly to the owner at pickup, returned at return)
--     and an optional weekly price for day-priced items (7+ days cost less)
--   * views per day, so cards can say "נצפה 14 פעמים השבוע"
--   * search_items returns the new fields plus owner stats (joined, rentals, rating,
--     typical answer time) and item rentals in the last 30 days
--   * busy_item_ids(): which items are taken on given dates (search hides them)
--   * search alerts ("קבלו התראה כשיתפרסם") and favourites alerts (price drop, back
--     for rent, dates freed up), as bell notifications
--   * a review request to both sides when a rental is completed

-- ---------------------------------------------------------------------------
-- Listing fields
-- ---------------------------------------------------------------------------
alter table public.items
  add column deposit_agorot integer check (deposit_agorot is null or deposit_agorot between 0 and 10000000),
  add column week_price_agorot integer check (week_price_agorot is null or week_price_agorot >= 2000);

grant insert (deposit_agorot, week_price_agorot), update (deposit_agorot, week_price_agorot)
  on public.items to authenticated;

-- Price of a booking. Day items with a weekly price: every full week costs the weekly
-- price, the days left over cost the day price but never more than one more week.
create or replace function public.booking_price(p_day integer, p_week integer, p_unit public.price_unit, p_days integer)
returns integer language sql immutable set search_path = '' as $$
  select case
    when p_unit = 'day' and p_week is not null and p_days >= 7
      then (p_days / 7) * p_week + least((p_days % 7) * p_day, p_week)
    else p_day * public.price_units(p_unit, p_days)
  end;
$$;
revoke execute on function public.booking_price(integer, integer, public.price_unit, integer) from public, anon, authenticated;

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
  v_price := public.booking_price(v_item.price_agorot, v_item.week_price_agorot, v_item.price_unit, v_days);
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

-- ---------------------------------------------------------------------------
-- Views per day
-- ---------------------------------------------------------------------------
create table public.item_view_days (
  item_id bigint not null references public.items (id) on delete cascade,
  day date not null,
  n integer not null default 0,
  primary key (item_id, day)
);
alter table public.item_view_days enable row level security;   -- no policies: functions only

create or replace function public.increment_item_views(p_item_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.items set views = views + 1 where id = p_item_id and status = 'active';
  if found then
    insert into public.item_view_days (item_id, day, n) values (p_item_id, public.israel_today(), 1)
    on conflict (item_id, day) do update set n = public.item_view_days.n + 1;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Search with the new fields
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
  cover_path text, distance_km double precision, description text, media jsonb,
  owner_id uuid, owner_avatar_path text,
  deposit_agorot integer, week_price_agorot integer, views_week integer, rentals_30d integer,
  owner_joined timestamptz, owner_rentals integer, owner_rating numeric, owner_rating_count integer,
  owner_response_min integer)
language sql stable security definer set search_path = '' as $$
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
                   from public.item_photos ph where ph.item_id = i.id), '[]'::jsonb),
         i.owner_id, p.avatar_path,
         i.deposit_agorot, i.week_price_agorot,
         coalesce((select sum(v.n) from public.item_view_days v
                   where v.item_id = i.id and v.day > public.israel_today() - 7), 0)::integer,
         (select count(*) from public.bookings b where b.item_id = i.id
            and b.status in ('paid', 'picked_up', 'completed') and b.created_at > now() - interval '30 days')::integer,
         p.created_at,
         (select count(*) from public.bookings b where b.owner_id = i.owner_id
            and b.status in ('paid', 'picked_up', 'completed'))::integer,
         p.rating_avg, p.rating_count,
         (select (percentile_cont(0.5) within group (order by extract(epoch from b.responded_at - b.created_at) / 60))::integer
            from public.bookings b where b.owner_id = i.owner_id and b.responded_at is not null)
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
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;
revoke execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) from public;
grant execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) to anon, authenticated, service_role;

-- Which active items are taken (booked or blocked) on any day of a range. Only ids, never who.
create or replace function public.busy_item_ids(p_start date, p_end date)
returns setof bigint language sql stable security definer set search_path = '' as $$
  select i.id from public.items i
  where i.status = 'active' and p_start is not null
    and (exists (select 1 from public.availability_blocks b
                 where b.item_id = i.id and b.during && daterange(p_start, coalesce(p_end, p_start) + 1, '[)'))
      or public.item_is_busy(i.id, daterange(p_start, coalesce(p_end, p_start) + 1, '[)')));
$$;
revoke execute on function public.busy_item_ids(date, date) from public;
grant execute on function public.busy_item_ids(date, date) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Search alerts: "קבלו התראה כשיתפרסם"
-- ---------------------------------------------------------------------------
create table public.search_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  q text not null default '' check (char_length(q) <= 80),
  category_id text references public.categories (id),
  region_id text references public.regions (id),
  created_at timestamptz not null default now()
);
create unique index search_alerts_unique on public.search_alerts (user_id, q, coalesce(category_id, ''), coalesce(region_id, ''));
alter table public.search_alerts enable row level security;
create policy "own search alerts" on public.search_alerts for select to authenticated using (user_id = (select auth.uid()));
create policy "add own search alerts" on public.search_alerts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "remove own search alerts" on public.search_alerts for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.search_alerts to authenticated;
grant insert (q, category_id, region_id) on public.search_alerts to authenticated;

-- a listing goes live: tell everyone whose saved search matches (not the owner)
create or replace function public.notify_search_alerts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_city text; v_region text; v_hay text; r record;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return null; end if;
  select ci.name_he, ci.region_id into v_city, v_region from public.cities ci where ci.id = new.city_id;
  select new.title || ' ' || new.description || ' ' || c.name_he || ' ' || c.search_words into v_hay
    from public.categories c where c.id = new.category_id;
  for r in
    select a.user_id from public.search_alerts a
    where a.user_id <> new.owner_id
      and (a.category_id is null or a.category_id = new.category_id)
      and (a.region_id is null or a.region_id = v_region)
      and (a.q = '' or not exists (select 1 from unnest(regexp_split_to_array(trim(a.q), '\s+')) w where v_hay not ilike '%' || w || '%'))
    group by a.user_id
  loop
    perform public.notify_user(r.user_id, 'listing_update', 'התפרסם פריט שחיפשת: ' || new.title,
      'פריט חדש להשכרה ב' || v_city || '. כדאי לבדוק לפני שמישהו אחר יזמין.', '/item/' || new.id);
  end loop;
  return null;
end $$;
create trigger items_search_alerts after insert or update of status on public.items
  for each row execute function public.notify_search_alerts();

-- ---------------------------------------------------------------------------
-- Favourites alerts: price drop, back for rent
-- ---------------------------------------------------------------------------
create or replace function public.notify_favorites_item()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_title text; v_body text;
begin
  if new.status = 'active' and old.status = 'active' and new.price_agorot < old.price_agorot then
    v_title := 'ירד המחיר: ' || new.title;
    v_body := 'פריט ששמרת זול יותר עכשיו: ₪' || ceil(new.price_agorot * 1.075 / 100)::integer
              || ' במקום ₪' || ceil(old.price_agorot * 1.075 / 100)::integer || '.';
  elsif new.status = 'active' and old.status = 'paused' then
    v_title := 'חזר להשכרה: ' || new.title;
    v_body := 'פריט ששמרת זמין שוב להשכרה.';
  else
    return null;
  end if;
  for r in select f.user_id from public.favorites f where f.item_id = new.id and f.user_id <> new.owner_id loop
    perform public.notify_user(r.user_id, 'listing_update', v_title, v_body, '/item/' || new.id);
  end loop;
  return null;
end $$;
create trigger items_favorites_alerts after update of price_agorot, status on public.items
  for each row execute function public.notify_favorites_item();

-- ---------------------------------------------------------------------------
-- Booking changes: freed dates (favourites) and a review request on completion
-- ---------------------------------------------------------------------------
create or replace function public.notify_booking_followups()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_title text;
begin
  if new.status = old.status then return null; end if;
  select title into v_title from public.items where id = new.item_id;
  -- a confirmed booking was cancelled: its dates are free again
  if new.status in ('cancelled_by_owner', 'cancelled_by_renter') and old.status in ('approved', 'paid') then
    for r in select f.user_id from public.favorites f
             where f.item_id = new.item_id and f.user_id not in (new.owner_id, new.renter_id) loop
      perform public.notify_user(r.user_id, 'listing_update', 'התפנו תאריכים: ' || v_title,
        'פריט ששמרת פנוי שוב ב-' || to_char(lower(new.during), 'DD.MM') || '–' || to_char(upper(new.during) - 1, 'DD.MM') || '.',
        '/item/' || new.item_id);
    end loop;
  end if;
  -- the rental is over: both sides rate each other
  if new.status = 'completed' then
    perform public.notify_user(new.renter_id, 'review_request', 'איך היה? ' || v_title,
      'דרגו את ההשכרה וכתבו כמה מילים. זה עוזר לשוכרים הבאים.', '/bookings/' || new.id);
    perform public.notify_user(new.owner_id, 'review_request', 'איך היה השוכר? ' || v_title,
      'דרגו את השוכר וכתבו כמה מילים. זה עוזר למשכירים הבאים.', '/bookings/' || new.id);
  end if;
  return null;
end $$;
create trigger bookings_followups after update of status on public.bookings
  for each row execute function public.notify_booking_followups();

revoke execute on function public.notify_search_alerts() from public, anon, authenticated;
revoke execute on function public.notify_favorites_item() from public, anon, authenticated;
revoke execute on function public.notify_booking_followups() from public, anon, authenticated;
