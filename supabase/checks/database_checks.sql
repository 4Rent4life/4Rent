-- 4Rent database checks. Plain SQL, no extensions needed.
-- Runs inside one transaction and rolls back, so it leaves no data behind.
-- Run on a dev project only (Supabase SQL editor, or the local runner).
-- Any failed check raises an exception and stops the script.

begin;

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

-- back to the server/system context: no signed-in user (like the service role)
create function tests.system() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'none', true);
end $$;

create function tests.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

-- runs p_sql and passes only if it fails
create function tests.fails(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok - % (%)', p_msg, sqlerrm;
    return;
  end;
  raise exception 'CHECK FAILED: expected an error: %', p_msg;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

-- test users (as the system)
insert into auth.users (id, aud, role, phone, phone_confirmed_at, email, email_confirmed_at, created_at, updated_at) values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', '972541110001', now(), null, null, now(), now()), -- owner
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', '972541110002', now(), null, null, now(), now()), -- renter
  ('33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', '972541110003', now(), null, null, now(), now()), -- stranger
  ('44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', null, null, 'u@4rent.test', now(), now(), now()); -- email only, phone not verified

create temp table t (k text primary key, v bigint);
grant all on t to anon, authenticated;

-- ---------------------------------------------------------------- fees
select tests.ok((select (renter_fee, owner_fee, vat_included, deposit, pay_owner) = (4500, 4500, 1373, 9000, 55500)
                 from public.compute_fees(60000)), 'fees for ₪600: deposit ₪90 (VAT ₪13.73 inside), owner gets ₪555');
select tests.ok((select deposit = 5400 and pay_owner = 33300 from public.compute_fees(36000)), 'fees for ₪360: deposit ₪54, owner gets ₪333');
select tests.ok((select deposit = 2 * renter_fee and renter_fee = owner_fee from public.compute_fees(4500)),
                'odd amounts: both sides pay the same fee');
select tests.ok(public.price_units('week', 8) = 2 and public.price_units('day', 3) = 3
                and public.price_units('event', 5) = 1, 'price units per unit type');

-- ---------------------------------------------------------------- signup trigger
select tests.ok((select count(*) = 4 from public.profiles where id::text like '_1111111%' or id::text like '_2222222%'
                 or id::text like '_3333333%' or id::text like '_4444444%'), 'profiles created on signup');
select tests.ok((select channels = '{sms}' from public.notification_prefs
                 where user_id = '22222222-2222-4222-8222-222222222222' and event = 'booking_request'),
                'phone users default to SMS');
select tests.ok((select channels = '{}' from public.notification_prefs
                 where user_id = '22222222-2222-4222-8222-222222222222' and event = 'marketing'),
                'marketing is off by default');

-- ---------------------------------------------------------------- usernames
insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, created_at, updated_at) values
  ('55555555-5555-4555-8555-555555555555', 'authenticated', 'authenticated', '972541110005', now(),
   '{"first_name": "דנה", "last_name": "כהן", "username": "Dana.K"}', now(), now());
select tests.ok((select p.first_name = 'דנה' and pp.last_name = 'כהן' and pp.username = 'dana.k'
                 from public.profiles p join public.profile_private pp on pp.user_id = p.id
                 where p.id = '55555555-5555-4555-8555-555555555555'),
                'sign-up saves first name, last name and a lower-case username');
select tests.fails($$insert into auth.users (id, aud, role, phone, raw_user_meta_data, created_at, updated_at) values
  ('66666666-6666-4666-8666-666666666666', 'authenticated', 'authenticated', '972541110006',
   '{"first_name": "דני", "username": "DANA.K"}', now(), now())$$, 'a taken username is refused (any letter case)');
select tests.ok((select username ~ '^user_[0-9a-f]{14}$' from public.profile_private
                 where user_id = '11111111-1111-4111-8111-111111111111'),
                'accounts without a username get a placeholder');

select tests.anon();
select tests.ok(public.username_available('new_user.1') and not public.username_available('dana.k')
                and not public.username_available('DANA.K') and not public.username_available('ab')
                and not public.username_available('דנה') and not public.username_available('has space'),
                'username availability and format check');
select tests.fails($$select public.phone_for_username('dana.k')$$, 'visitors cannot look up a phone by username');

select tests.login('22222222-2222-4222-8222-222222222222');
select tests.fails($$select public.phone_for_username('dana.k')$$, 'signed-in users cannot look up a phone by username');
select tests.ok((select count(*) = 0 from public.profile_private where username = 'dana.k'),
                'usernames are private to their owner');

select tests.system();
select tests.ok(public.phone_for_username('Dana.K') = '972541110005', 'the server finds the phone for a username at sign-in');
select tests.ok(public.phone_for_username('nobody_here') is null, 'unknown username gives nothing');
update public.profile_private set last_name = 'לוי' where user_id = '11111111-1111-4111-8111-111111111111';

-- ---------------------------------------------------------------- items
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.fails($$insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'אוהל בדיקה', 9000, 'day', 1, 32.08, 34.79, 'active')$$, 'owner cannot publish directly');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'אוהל בדיקה', 9000, 'day', 1, 32.08, 34.79, 'pending_review');
insert into t select 'item', id from public.items where title = 'אוהל בדיקה';
insert into public.item_private (item_id, pickup_address) select v, 'רחוב הבדיקה 1' from t where k = 'item';
select tests.fails($$update public.items set approved_at = now() where title = 'אוהל בדיקה'$$, 'owner cannot set approval');
select tests.fails($$update public.items set views = 999 where title = 'אוהל בדיקה'$$, 'owner cannot inflate views');
select tests.fails($$update public.items set status = 'active' where title = 'אוהל בדיקה'$$, 'owner cannot approve own item');

select tests.login('44444444-4444-4444-8444-444444444444');
select tests.fails($$insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'בלי טלפון', 9000, 'day', 1, 32.08, 34.79, 'pending_review')$$, 'listing needs a verified phone');
update public.items set title = 'נחטף' where title = 'אוהל בדיקה';   -- RLS: matches no rows

select tests.system();
select tests.ok((select count(*) = 0 from public.items where title = 'נחטף'), 'cannot edit someone else''s item');
update public.items set status = 'active' where id = (select v from t where k = 'item');   -- staff approves
select tests.ok((select approved_at is not null from public.items where id = (select v from t where k = 'item')),
                'approval stamps approved_at');

select tests.anon();
select tests.ok((select count(*) = 1 from public.items where title = 'אוהל בדיקה'), 'anonymous visitors see active items');
select tests.ok((select count(*) = 0 from public.item_private), 'anonymous visitors cannot see pickup addresses');
select tests.ok((select count(*) = 0 from public.profile_private), 'anonymous visitors cannot see phones');
select tests.fails($$select * from public.notification_log$$, 'notification log is closed to clients');
select tests.ok((select count(*) >= 1 from public.search_items(p_q => 'אוהל בדיקה')), 'search finds the item by text');

-- ---------------------------------------------------------------- booking flow
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((select count(*) = 0 from public.profile_private where user_id <> '22222222-2222-4222-8222-222222222222'),
                'users see only their own private data');
insert into t select 'b1', id from public.create_booking((select v from t where k = 'item'),
  public.israel_today() + 20, public.israel_today() + 22, 'אפשר לאסוף בערב?');
select tests.ok((select status = 'requested' and units = 3 and price_agorot = 27000 and deposit_agorot = 4050
                        and pay_owner_agorot = 24975 and expires_at > now() + interval '23 hours'
                 from public.bookings where id = (select v from t where k = 'b1')),
                'request: 3 days × ₪90, deposit ₪40.50, 24h to answer');
select tests.fails($$update public.bookings set status = 'paid'$$, 'renter cannot change status directly');
select tests.fails($$select public.booking_transition((select v from t where k = 'b1'), 'approved')$$, 'renter cannot approve');
select tests.fails($$select * from public.get_booking_contact((select v from t where k = 'b1'))$$, 'no contact details before payment');
select tests.fails($$select public.create_booking((select v from t where k = 'item'), public.israel_today() - 1, public.israel_today())$$,
                   'cannot book past dates');

select tests.login('44444444-4444-4444-8444-444444444444');
select tests.fails($$select public.create_booking((select v from t where k = 'item'), public.israel_today() + 40, public.israel_today() + 41)$$,
                   'booking needs a verified phone');

select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((select count(*) = 0 from public.bookings where id = (select v from t where k = 'b1')), 'strangers cannot see the booking');
select tests.fails($$select public.booking_transition((select v from t where k = 'b1'), 'declined')$$, 'strangers cannot change the booking');
-- stranger asks for overlapping dates while b1 is only requested: allowed
insert into t select 'b2', id from public.create_booking((select v from t where k = 'item'),
  public.israel_today() + 21, public.israel_today() + 23, 'אפשר? 050-1234567 או a@b.co');

select tests.login('11111111-1111-4111-8111-111111111111');
select tests.ok((select count(*) >= 1 from public.notifications where event = 'booking_request'), 'owner got an in-site notification');
select tests.ok((select request_message not like '%1234567%' and request_message not like '%a@b.co%'
                 from public.bookings where id = (select v from t where k = 'b2')),
                'phone and email are hidden in the request message');
select public.booking_transition((select v from t where k = 'b1'), 'approved');
select tests.fails($$select public.booking_transition((select v from t where k = 'b2'), 'approved')$$,
                   'cannot approve a second booking on overlapping dates');

select tests.login('33333333-3333-4333-8333-333333333333');
insert into public.booking_messages (booking_id, body) select v, 'תתקשר אליי 054-765-4321' from t where k = 'b2';
select tests.ok((select body not like '%4321%' from public.booking_messages where booking_id = (select v from t where k = 'b2')),
                'phone numbers are hidden in messages before payment');
select tests.fails($$select public.create_booking((select v from t where k = 'item'), public.israel_today() + 22, public.israel_today() + 22)$$,
                   'new request on dates that are already approved is refused');

select tests.login('22222222-2222-4222-8222-222222222222');
select tests.fails($$select public.booking_transition((select v from t where k = 'b1'), 'paid')$$, 'renter cannot mark as paid');

select tests.system();   -- payment webhook (server) confirms the deposit
select public.booking_transition((select v from t where k = 'b1'), 'paid');

select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((select phone = '972541110001' and pickup_address = 'רחוב הבדיקה 1' and last_name = 'לוי'
                 from public.get_booking_contact((select v from t where k = 'b1'))),
                'after payment the renter gets the owner full name, phone and pickup address');
select tests.fails($$insert into public.reviews (booking_id, rating) select v, 5 from t where k = 'b1'$$,
                   'cannot review before the rental is completed');

select tests.login('33333333-3333-4333-8333-333333333333');
select tests.fails($$select * from public.get_booking_contact((select v from t where k = 'b1'))$$, 'strangers never get contact details');

select tests.anon();
select tests.ok((select count(*) = 0 from public.search_items(p_q => 'אוהל בדיקה', p_start => public.israel_today() + 21, p_end => public.israel_today() + 21)),
                'search hides items that are booked on the requested dates');
select tests.ok((select count(*) = 1 from public.search_items(p_q => 'אוהל בדיקה', p_start => public.israel_today() + 30, p_end => public.israel_today() + 31)),
                'search shows the item on free dates');
select tests.fails($$select public.expire_overdue_bookings()$$, 'clients cannot run the expiry job');
select tests.ok((select count(*) >= 1 from public.item_busy_ranges((select v from t where k = 'item'))),
                'calendar shows taken dates to visitors, without booking details');

-- pickup, return, reviews
select tests.login('11111111-1111-4111-8111-111111111111');
select public.booking_transition((select v from t where k = 'b1'), 'picked_up');
select public.booking_transition((select v from t where k = 'b1'), 'completed');
select tests.login('22222222-2222-4222-8222-222222222222');
insert into public.reviews (booking_id, rating, body) select v, 5, 'מעולה' from t where k = 'b1';
select tests.fails($$insert into public.reviews (booking_id, rating) select v, 4 from t where k = 'b1'$$, 'one review per side');
select tests.ok((select rating_avg = 5.0 and rating_count = 1 from public.items where id = (select v from t where k = 'item')),
                'item rating updated from the renter review');

-- ---------------------------------------------------------------- expiry and strikes
select tests.system();
update public.bookings set expires_at = now() - interval '1 minute' where id = (select v from t where k = 'b2');
select tests.ok(public.expire_overdue_bookings() >= 1, 'expiry job runs');
select tests.ok((select status = 'expired' from public.bookings where id = (select v from t where k = 'b2')),
                'unanswered request expires');

select tests.login('22222222-2222-4222-8222-222222222222');
insert into t select 'b3', id from public.create_booking((select v from t where k = 'item'),
  public.israel_today() + 45, public.israel_today() + 46);
select tests.login('11111111-1111-4111-8111-111111111111');
select public.booking_transition((select v from t where k = 'b3'), 'approved');
select public.booking_transition((select v from t where k = 'b3'), 'cancelled_by_owner');
select tests.system();
select tests.ok((select reliability_strikes = 1 and suspended_until is null from public.profiles
                 where id = '11111111-1111-4111-8111-111111111111'), 'owner cancellation adds a strike');

-- ---------------------------------------------------------------- seed sanity (if seed.sql was loaded)
select tests.ok((select count(*) = 0 or count(*) >= 36 from public.items where title <> 'אוהל בדיקה'), 'seed items present (or no seed)');

select tests.ok(true, 'ALL CHECKS PASSED');
rollback;
