-- Admin users list: a user who never set a city (sign-up does not ask for one)
-- shows the city of their latest listing. Same function as migration 15 otherwise.

create or replace function public.admin_users()
returns table (
  id uuid, first_name text, last_name text, username text, email text, phone text, city text, avatar_path text,
  created_at timestamptz, last_sign_in_at timestamptz, is_admin boolean, verified boolean, trusted boolean,
  strikes smallint, suspended boolean, is_test boolean, items integer, bookings integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, pp.last_name, pp.username, pp.email, pp.phone,
         -- sign-up asks no city: fall back to the city of the user's latest listing
         coalesce(c.name_he, (select ci.name_he from public.items i join public.cities ci on ci.id = i.city_id
                              where i.owner_id = p.id order by i.created_at desc limit 1)),
         p.avatar_path,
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
