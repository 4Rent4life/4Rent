-- Fixes from the Supabase advisor after the first push:
-- 1. RLS policies call auth.uid() / is_admin() through a sub-select, so Postgres
--    evaluates them once per query instead of once per row (auth_rls_initplan).
-- 2. Owner "for all" policies on item_photos and availability_blocks are split
--    into insert/update/delete, so each table has one SELECT policy
--    (multiple_permissive_policies).
-- 3. The security-definer view bookings_busy is replaced by security-definer
--    functions that return only dates (security_definer_view).

-- ---------------------------------------------------------------------------
-- 3. Busy dates as functions instead of a view
-- ---------------------------------------------------------------------------
create or replace function public.item_is_busy(p_item_id bigint, p_range daterange)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bookings b
    where b.item_id = p_item_id and b.during && p_range
      and b.status in ('approved', 'paid', 'picked_up'));
$$;

-- For the availability calendar: taken date ranges of one item, no booking details.
create or replace function public.item_busy_ranges(p_item_id bigint)
returns table (during daterange) language sql stable security definer set search_path = '' as $$
  select b.during from public.bookings b
  where b.item_id = p_item_id and b.status in ('approved', 'paid', 'picked_up')
    and upper(b.during) > public.israel_today()
  union all
  select a.during from public.availability_blocks a
  where a.item_id = p_item_id and upper(a.during) > public.israel_today();
$$;

revoke execute on function public.item_is_busy(bigint, daterange) from public;
revoke execute on function public.item_busy_ranges(bigint) from public;
grant execute on function public.item_is_busy(bigint, daterange) to anon, authenticated, service_role;
grant execute on function public.item_busy_ranges(bigint) to anon, authenticated, service_role;

create or replace function public.search_items(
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

drop view public.bookings_busy;

-- ---------------------------------------------------------------------------
-- 1 + 2. Policies: evaluate auth once per query; one SELECT policy per table
-- ---------------------------------------------------------------------------
drop policy "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy "read own private data" on public.profile_private;
drop policy "edit own private data" on public.profile_private;
create policy "read own private data" on public.profile_private for select to authenticated
  using (user_id = (select auth.uid()));
create policy "edit own private data" on public.profile_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy "active items are public" on public.items;
drop policy "create own items" on public.items;
drop policy "edit own items" on public.items;
create policy "active items are public" on public.items for select
  using (status = 'active' or owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "create own items" on public.items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "edit own items" on public.items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy "owner reads pickup address" on public.item_private;
drop policy "owner writes pickup address" on public.item_private;
drop policy "owner edits pickup address" on public.item_private;
create policy "owner reads pickup address" on public.item_private for select to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "owner writes pickup address" on public.item_private for insert to authenticated
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "owner edits pickup address" on public.item_private for update to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));

drop policy "owner manages photos" on public.item_photos;
create policy "owner adds photos" on public.item_photos for insert to authenticated
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "owner edits photos" on public.item_photos for update to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "owner deletes photos" on public.item_photos for delete to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));

drop policy "owner manages blocked dates" on public.availability_blocks;
create policy "owner adds blocked dates" on public.availability_blocks for insert to authenticated
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "owner deletes blocked dates" on public.availability_blocks for delete to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid())));

drop policy "parties read bookings" on public.bookings;
create policy "parties read bookings" on public.bookings for select to authenticated
  using (renter_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()));

drop policy "parties read messages" on public.booking_messages;
drop policy "parties send messages" on public.booking_messages;
create policy "parties read messages" on public.booking_messages for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and (select auth.uid()) in (b.renter_id, b.owner_id)));
create policy "parties send messages" on public.booking_messages for insert to authenticated
  with check (sender_id = (select auth.uid()));

drop policy "parties read payments" on public.payments;
create policy "parties read payments" on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and ((select auth.uid()) in (b.renter_id, b.owner_id) or (select public.is_admin()))));

drop policy "write own review" on public.reviews;
create policy "write own review" on public.reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid()));

drop policy "own favorites" on public.favorites;
create policy "own favorites" on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy "file a report" on public.reports;
drop policy "read own reports" on public.reports;
create policy "file a report" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
create policy "read own reports" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));

drop policy "own notifications" on public.notifications;
drop policy "mark own notifications read" on public.notifications;
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy "own notification prefs" on public.notification_prefs;
create policy "own notification prefs" on public.notification_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
