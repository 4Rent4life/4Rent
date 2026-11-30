-- Admin area, speed (2026-12-01): each admin list comes from ONE database call
-- instead of many small ones (the site's server is far from the database, so
-- every extra round trip was visible as a delay). Server only: execute is
-- granted to service_role alone.
--   admin_users()     every account with private details, counts and last sign-in
--   admin_items()     every listing with owner name, cover photo and booking count
--   admin_bookings()  every booking with item title and both names
--   admin_jobs()      when the scheduled job (expiry, reminders) last ran

create or replace function public.admin_users()
returns table (
  id uuid, first_name text, last_name text, username text, email text, phone text, city text, avatar_path text,
  created_at timestamptz, last_sign_in_at timestamptz, is_admin boolean, verified boolean, trusted boolean,
  strikes smallint, suspended boolean, is_test boolean, items integer, bookings integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, pp.last_name, pp.username, pp.email, pp.phone, c.name_he, p.avatar_path,
         p.created_at, u.last_sign_in_at, p.is_admin, p.id_verified_at is not null, p.is_trusted,
         p.reliability_strikes, coalesce(p.suspended_until > now(), false), coalesce(pp.email like '%.test', false),
         (select count(*)::integer from public.items i where i.owner_id = p.id and i.status <> 'removed'),
         (select count(*)::integer from public.bookings b where b.owner_id = p.id or b.renter_id = p.id)
  from public.profiles p
  left join public.profile_private pp on pp.user_id = p.id
  left join public.cities c on c.id = p.city_id
  left join auth.users u on u.id = p.id
  order by p.created_at desc;
$$;

create or replace function public.admin_items()
returns table (
  id bigint, title text, status public.item_status, category text, city text, price_agorot integer, price_unit public.price_unit,
  views integer, is_featured boolean, created_at timestamptz, owner_id uuid, owner_name text, cover_path text, bookings integer, is_test boolean)
language sql stable security definer set search_path = '' as $$
  select i.id, i.title, i.status, cat.name_he, c.name_he, i.price_agorot, i.price_unit, i.views, i.is_featured, i.created_at,
         i.owner_id, trim(coalesce(p.first_name, '') || ' ' || coalesce(pp.last_name, '')),
         (select ph.storage_path from public.item_photos ph where ph.item_id = i.id and ph.media_type = 'image' order by ph.sort, ph.id limit 1),
         (select count(*)::integer from public.bookings b where b.item_id = i.id),
         coalesce(pp.email like '%.test', false)
  from public.items i
  join public.categories cat on cat.id = i.category_id
  join public.cities c on c.id = i.city_id
  left join public.profiles p on p.id = i.owner_id
  left join public.profile_private pp on pp.user_id = i.owner_id
  order by i.created_at desc;
$$;

create or replace function public.admin_bookings()
returns table (
  id bigint, status public.booking_status, first_day date, last_day date, created_at timestamptz, expires_at timestamptz,
  responded_at timestamptz, paid_at timestamptz, cancelled_at timestamptz, picked_up_at timestamptz,
  item_id bigint, item_title text, owner_id uuid, owner_name text, renter_id uuid, renter_name text,
  price_agorot integer, deposit_agorot integer, pay_owner_agorot integer, is_test boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.status, lower(b.during), upper(b.during) - 1, b.created_at, b.expires_at,
         b.responded_at, b.paid_at, b.cancelled_at, b.picked_up_at,
         b.item_id, i.title, b.owner_id, o.first_name, b.renter_id, r.first_name,
         b.price_agorot, b.deposit_agorot, b.pay_owner_agorot,
         coalesce(opp.email like '%.test', false) or coalesce(rpp.email like '%.test', false)
  from public.bookings b
  join public.items i on i.id = b.item_id
  left join public.profiles o on o.id = b.owner_id
  left join public.profiles r on r.id = b.renter_id
  left join public.profile_private opp on opp.user_id = b.owner_id
  left join public.profile_private rpp on rpp.user_id = b.renter_id
  order by b.created_at desc;
$$;

-- Last runs of the scheduled booking job (pg_cron on Supabase; empty elsewhere).
create or replace function public.admin_jobs()
returns table (started_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query execute
    'select d.start_time, d.status::text from cron.job_run_details d join cron.job j on j.jobid = d.jobid
     where j.jobname = ''4rent-bookings'' order by d.start_time desc limit 5';
exception when others then
  return;   -- no pg_cron here
end $$;

revoke execute on function public.admin_users() from public, anon, authenticated;
revoke execute on function public.admin_items() from public, anon, authenticated;
revoke execute on function public.admin_bookings() from public, anon, authenticated;
revoke execute on function public.admin_jobs() from public, anon, authenticated;
grant execute on function public.admin_users() to service_role;
grant execute on function public.admin_items() to service_role;
grant execute on function public.admin_bookings() to service_role;
grant execute on function public.admin_jobs() to service_role;
