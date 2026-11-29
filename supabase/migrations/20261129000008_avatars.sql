-- Profile photos in storage (shared with everyone), instead of each browser.
-- Bucket `avatars`: public read; users write only inside their own folder "<uid>/".
-- profiles.avatar_path (from migration 1) holds the file path; search_items now
-- returns the owner's id and photo so listings and profile pages can show it.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars are public" on storage.objects for select
  using (bucket_id = 'avatars');
create policy "upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "update own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- the stored path must point into the user's own folder
alter table public.profiles
  add constraint profiles_avatar_path_own check (avatar_path is null or avatar_path like id::text || '/%');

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
  owner_id uuid, owner_avatar_path text)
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
                   from public.item_photos ph where ph.item_id = i.id), '[]'::jsonb),
         i.owner_id, p.avatar_path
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

revoke execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) from public;
grant execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) to anon, authenticated, service_role;
