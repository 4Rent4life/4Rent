-- Value the site shows people, from real data only:
--   * items.new_price_agorot: what the owner says the item costs new (optional). The item page
--     shows it as the owner's estimate next to the rental price ("לשכור במקום לקנות"), and
--     search_items returns it.
--   * renter_records(): a renter's record on the site (rentals, rating from owners), for owners
--     answering their requests and for the renter themself.
--   * my_renter_summary(): the signed-in renter's record and an estimate of what they saved this
--     year against buying new (only rentals whose owner gave a new price).

alter table public.items
  add column new_price_agorot integer check (new_price_agorot is null or new_price_agorot between 0 and 100000000);
grant insert (new_price_agorot), update (new_price_agorot) on public.items to authenticated;

-- ---------------------------------------------------------------------------
-- Search with the new price (same as migration 19, one more column)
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
  owner_response_min integer, new_price_agorot integer)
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
            from public.bookings b where b.owner_id = i.owner_id and b.responded_at is not null),
         i.new_price_agorot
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

-- ---------------------------------------------------------------------------
-- Renter records
-- ---------------------------------------------------------------------------
-- For each asked user: rentals they took through the site (picked up or completed) and the
-- rating owners gave them. Only for the caller themself, or renters who asked the caller
-- (an owner) for one of their items.
create or replace function public.renter_records(p_ids uuid[])
returns table (user_id uuid, rentals integer, rating_avg numeric, rating_count integer)
language sql stable security definer set search_path = '' as $$
  select u.id,
    (select count(*) from public.bookings b where b.renter_id = u.id and b.status in ('picked_up', 'completed'))::integer,
    (select round(avg(r.rating), 1) from public.reviews r where r.reviewee_id = u.id and not r.reviewer_is_renter),
    (select count(*) from public.reviews r where r.reviewee_id = u.id and not r.reviewer_is_renter)::integer
  from unnest(p_ids) as u(id)
  where u.id = (select auth.uid())
     or exists (select 1 from public.bookings b where b.renter_id = u.id and b.owner_id = (select auth.uid()));
$$;

-- The signed-in user as a renter: their record, and this year's estimated saving against
-- buying new = for each rental that happened, the owner's new price minus what was paid
-- (rental price + the renter's operating fee), never below zero.
create or replace function public.my_renter_summary()
returns table (rentals integer, rating_avg numeric, rating_count integer, saved_agorot bigint, saved_rentals integer)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select b.price_agorot + b.renter_fee_agorot as paid, i.new_price_agorot as new_price
    from public.bookings b join public.items i on i.id = b.item_id
    where b.renter_id = (select auth.uid()) and b.status in ('picked_up', 'completed')
      and lower(b.during) >= date_trunc('year', public.israel_today())::date
  )
  select r.rentals, r.rating_avg, r.rating_count,
         (select coalesce(sum(greatest(m.new_price - m.paid, 0)), 0) from mine m where m.new_price is not null)::bigint,
         (select count(*) from mine m where m.new_price is not null and m.new_price > m.paid)::integer
  from public.renter_records(array[(select auth.uid())]) r;
$$;

revoke execute on function public.renter_records(uuid[]) from public, anon;
grant execute on function public.renter_records(uuid[]) to authenticated;
revoke execute on function public.my_renter_summary() from public, anon;
grant execute on function public.my_renter_summary() to authenticated;
