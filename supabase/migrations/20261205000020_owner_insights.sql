-- Owner insights: what people near you search for ("12 אנשים חיפשו מקדחה השבוע"), what each
-- of your items brought in, and the numbers behind the badges. Searches are logged with no
-- user id and a place rounded to about 5 km; they are kept for 90 days.

create table public.search_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  words text not null default '' check (char_length(words) <= 60),
  category_id text,
  lat double precision check (lat between 29 and 34),
  lon double precision check (lon between 34 and 36),
  results integer not null default 0 check (results >= 0)
);
create index search_log_created_idx on public.search_log (created_at desc);
alter table public.search_log enable row level security;
-- no policies and no table rights: only the functions below read or write it
revoke all on public.search_log from public, anon, authenticated;

-- One search from the site (called a moment after the visitor stops typing).
create or replace function public.log_search(p_words text, p_category text, p_lat double precision, p_lon double precision, p_results integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  w text := left(lower(regexp_replace(trim(coalesce(p_words, '')), '\s+', ' ', 'g')), 60);
  placed boolean := p_lat between 29 and 34 and p_lon between 34 and 36;
begin
  if p_category is not null and not exists (select 1 from public.categories c where c.id = p_category) then p_category := null; end if;
  if w = '' and p_category is null then return; end if;
  -- flood guard: at most 600 searches a minute are kept, site-wide
  if (select count(*) from public.search_log s where s.created_at > now() - interval '1 minute') >= 600 then return; end if;
  insert into public.search_log (words, category_id, lat, lon, results)
  values (w, p_category,
          case when placed then round(p_lat::numeric * 20) / 20 end,
          case when placed then round(p_lon::numeric * 20) / 20 end,
          greatest(coalesce(p_results, 0), 0));
  delete from public.search_log s where s.created_at < now() - interval '90 days';
end $$;

-- What people searched for within 15 km of the signed-in owner's items (or their city when
-- they have none), in the last p_days days. Only words searched at least twice.
create or replace function public.owner_demand(p_days integer default 7)
returns table (words text, category_id text, searches integer, unanswered integer, area text)
language sql stable security definer set search_path = '' as $$
  with centre as (
    select i.lat, i.lon, ci.name_he from public.items i join public.cities ci on ci.id = i.city_id
    where i.owner_id = (select auth.uid()) and i.status <> 'removed'
    union all
    select ci.lat, ci.lon, ci.name_he from public.profiles p join public.cities ci on ci.id = p.city_id
    where p.id = (select auth.uid())
      and not exists (select 1 from public.items i where i.owner_id = p.id and i.status <> 'removed')
  ), home as (
    select c.name_he from centre c group by c.name_he order by count(*) desc, c.name_he limit 1
  )
  select s.words, max(s.category_id), count(*)::integer,
         (count(*) filter (where s.results = 0))::integer, (select h.name_he from home h)
  from public.search_log s
  where s.created_at > now() - make_interval(days => least(greatest(p_days, 1), 30))
    and s.words <> '' and s.lat is not null
    and exists (select 1 from centre c where public.distance_km(c.lat, c.lon, s.lat, s.lon) <= 15)
  group by s.words
  having count(*) >= 2
  order by count(*) desc, s.words
  limit 20;
$$;

-- Per item of the signed-in owner: rentals that happened, money from them (what the renter
-- pays the owner directly), money from approved / paid bookings still to come, views,
-- hearts and requests in the last 30 days.
create or replace function public.owner_item_stats()
returns table (item_id bigint, rentals integer, earned_agorot bigint, upcoming_agorot bigint,
               views integer, views_week integer, favorites integer, requests_30d integer)
language sql stable security definer set search_path = '' as $$
  select i.id,
    (select count(*) from public.bookings b where b.item_id = i.id and b.status in ('picked_up', 'completed'))::integer,
    (select coalesce(sum(b.pay_owner_agorot), 0) from public.bookings b where b.item_id = i.id and b.status in ('picked_up', 'completed'))::bigint,
    (select coalesce(sum(b.pay_owner_agorot), 0) from public.bookings b where b.item_id = i.id and b.status in ('approved', 'paid'))::bigint,
    i.views,
    coalesce((select sum(v.n) from public.item_view_days v where v.item_id = i.id and v.day > public.israel_today() - 7), 0)::integer,
    (select count(*) from public.favorites f where f.item_id = i.id)::integer,
    (select count(*) from public.bookings b where b.item_id = i.id and b.created_at > now() - interval '30 days')::integer
  from public.items i
  where i.owner_id = (select auth.uid()) and i.status <> 'removed';
$$;

-- The signed-in owner's totals, for the badges and their progress. "rentals" counts the
-- same bookings as search_items.owner_rentals, so what the owner sees matches the public card.
create or replace function public.owner_summary()
returns table (rentals integer, rating_avg numeric, rating_count integer, response_min integer,
               answered integer, repeat_renters integer, earned_agorot bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.bookings b where b.owner_id = p.id and b.status in ('paid', 'picked_up', 'completed'))::integer,
    p.rating_avg, p.rating_count,
    (select (percentile_cont(0.5) within group (order by extract(epoch from b.responded_at - b.created_at) / 60))::integer
       from public.bookings b where b.owner_id = p.id and b.responded_at is not null),
    (select count(*) from public.bookings b where b.owner_id = p.id and b.responded_at is not null)::integer,
    (select count(*) from (select b.renter_id from public.bookings b
                           where b.owner_id = p.id and b.status in ('picked_up', 'completed')
                           group by b.renter_id having count(*) >= 2) r)::integer,
    (select coalesce(sum(b.pay_owner_agorot), 0) from public.bookings b
       where b.owner_id = p.id and b.status in ('picked_up', 'completed'))::bigint
  from public.profiles p
  where p.id = (select auth.uid());
$$;

revoke execute on function public.log_search(text, text, double precision, double precision, integer) from public;
grant execute on function public.log_search(text, text, double precision, double precision, integer) to anon, authenticated;
revoke execute on function public.owner_demand(integer) from public, anon;
grant execute on function public.owner_demand(integer) to authenticated;
revoke execute on function public.owner_item_stats() from public, anon;
grant execute on function public.owner_item_stats() to authenticated;
revoke execute on function public.owner_summary() from public, anon;
grant execute on function public.owner_summary() to authenticated;
