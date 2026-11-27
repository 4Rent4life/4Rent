-- Username + password accounts.
-- Sign up: first name, last name, username, password, phone verified by SMS.
-- Sign in: username + password.
--
-- How it maps onto Supabase Auth: every account is a phone + password user.
-- The SMS code at sign-up confirms the phone (Supabase's own flow).
-- The username lives in profile_private; at sign-in the server (service role)
-- looks up the phone for the username and calls signInWithPassword(phone, password).
-- Usernames and last names are private: never readable by other users.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.profile_private
  add column last_name text check (char_length(last_name) between 1 and 40),
  add column username text;

-- existing accounts (demo data) get a generated username
update public.profile_private
set username = 'user_' || right(replace(user_id::text, '-', ''), 14)
where username is null;

alter table public.profile_private
  alter column username set not null,
  add constraint profile_private_username_format
    check (username ~ '^[a-z0-9_.]{3,20}$'),
  add constraint profile_private_username_key unique (username);

grant update (last_name) on public.profile_private to authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up: copy names and username from the sign-up metadata
-- (supabase.auth.signUp({ phone, password, options: { data: { first_name, last_name, username } } }))
-- ---------------------------------------------------------------------------
create or replace function public.normalize_username(p_username text)
returns text language sql immutable set search_path = '' as $$
  select lower(trim(p_username));
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := public.normalize_username(v_meta ->> 'username');
  v_first text := nullif(left(trim(v_meta ->> 'first_name'), 40), '');
  v_last text := nullif(left(trim(v_meta ->> 'last_name'), 40), '');
  v_default public.channel[];
begin
  if v_username is null or v_username !~ '^[a-z0-9_.]{3,20}$' then
    -- accounts created without a username (staff tools, imports) get a placeholder
    v_username := 'user_' || right(replace(new.id::text, '-', ''), 14);
  elsif exists (select 1 from public.profile_private where username = v_username) then
    raise exception 'שם המשתמש תפוס' using errcode = 'unique_violation';
  end if;

  insert into public.profiles (id, first_name) values (new.id, v_first);
  insert into public.profile_private (user_id, username, last_name, phone, phone_verified_at, email, email_verified_at)
  values (new.id, v_username, v_last, new.phone, new.phone_confirmed_at, new.email, new.email_confirmed_at);

  v_default := case when new.phone is not null and new.phone <> '' then array['sms']::public.channel[]
                    else array['email']::public.channel[] end;
  insert into public.notification_prefs (user_id, event, channels)
  select new.id, e, case when e = 'marketing' then '{}'::public.channel[] else v_default end
  from unnest(enum_range(null::public.notification_event)) as e;
  return new;
end $$;

-- Sign-up form: is this username free and valid? (anyone may ask)
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.normalize_username(p_username) ~ '^[a-z0-9_.]{3,20}$'
     and not exists (select 1 from public.profile_private
                     where username = public.normalize_username(p_username));
$$;

-- Sign-in: the phone that belongs to a username. SERVER ONLY (service role),
-- so a username can never be turned into a phone number from the browser.
-- Returns null when the username does not exist or the phone is not verified.
create or replace function public.phone_for_username(p_username text)
returns text language sql stable security definer set search_path = '' as $$
  select pp.phone from public.profile_private pp
  where pp.username = public.normalize_username(p_username)
    and pp.phone_verified_at is not null;
$$;

-- ---------------------------------------------------------------------------
-- Contact details after payment now include the last name
-- ---------------------------------------------------------------------------
drop function public.get_booking_contact(bigint);
create function public.get_booking_contact(p_booking_id bigint)
returns table (role text, first_name text, last_name text, phone text, pickup_address text, pickup_notes text)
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
      select 'owner'::text, p.first_name, pp.last_name, pp.phone, ip.pickup_address, ip.pickup_notes
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      left join public.item_private ip on ip.item_id = v_b.item_id
      where p.id = v_b.owner_id;
  else
    return query
      select 'renter'::text, p.first_name, pp.last_name, pp.phone, null::text, null::text
      from public.profiles p
      join public.profile_private pp on pp.user_id = p.id
      where p.id = v_b.renter_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Execute rights (Supabase grants new functions to anon/authenticated by default)
-- ---------------------------------------------------------------------------
revoke execute on function public.normalize_username(text) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.username_available(text) from public;
revoke execute on function public.phone_for_username(text) from public, anon, authenticated;
revoke execute on function public.get_booking_contact(bigint) from public, anon;

grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.get_booking_contact(bigint) to authenticated;
grant execute on function public.normalize_username(text) to service_role;
grant execute on function public.phone_for_username(text) to service_role;
grant execute on function public.username_available(text) to service_role;
grant execute on function public.get_booking_contact(bigint) to service_role;
