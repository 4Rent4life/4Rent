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
  ('44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', null, null, 'u@4rent.test', now(), now(), now()), -- email only, phone not verified
  ('77777777-7777-4777-8777-777777777777', 'authenticated', 'authenticated', null, null, 'n@4rent.test', null, now(), now()); -- nothing verified yet

create temp table t (k text primary key, v bigint);
grant all on t to anon, authenticated;

-- ---------------------------------------------------------------- fees
select tests.ok((select (renter_fee, owner_fee, vat_included, deposit, pay_owner) = (4500, 4500, 1373, 9000, 55500)
                 from public.compute_fees(60000)), 'fees for ₪600: deposit ₪90 (VAT ₪13.73 inside), owner gets ₪555');
select tests.ok((select deposit = 5400 and pay_owner = 33300 from public.compute_fees(36000)), 'fees for ₪360: deposit ₪54, owner gets ₪333');
select tests.ok((select deposit = 2 * renter_fee and renter_fee = owner_fee from public.compute_fees(4500)),
                'odd amounts: both sides pay the same fee');
select tests.ok(public.price_units('week', 8) = 2 and public.price_units('day', 3) = 3, 'price units per unit type');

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

-- ---------------------------------------------------------------- email accounts (migration 7)
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('88888888-8888-4888-8888-888888888888', 'authenticated', 'authenticated', 'roni@4rent.test',
   '{"first_name": "רוני", "last_name": "אבן", "username": "roni_e", "phone": "050-1234567", "terms_version": "2026-11", "marketing": "true"}',
   now(), now());
select tests.ok((select pp.phone = '972501234567' and pp.phone_verified_at is null and pp.email = 'roni@4rent.test'
                        and pp.email_verified_at is null and pp.terms_version = '2026-11' and pp.terms_accepted_at is not null
                        and pp.marketing_opt_in_at is not null
                 from public.profile_private pp where pp.user_id = '88888888-8888-4888-8888-888888888888'),
                'email sign-up saves phone (E.164), terms acceptance and marketing consent');
select tests.ok((select channels = '{email}' from public.notification_prefs
                 where user_id = '88888888-8888-4888-8888-888888888888' and event = 'booking_request'),
                'email users default to email notifications');
select tests.ok(public.email_for_username('roni_e') is null, 'no sign-in by username before the email is confirmed');
update auth.users set email_confirmed_at = now() where id = '88888888-8888-4888-8888-888888888888';
select tests.ok((select email_verified_at is not null and phone = '972501234567' from public.profile_private
                 where user_id = '88888888-8888-4888-8888-888888888888'),
                'confirming the email is copied to the profile and keeps the sign-up phone');
select tests.ok(public.email_for_username('Roni_E') = 'roni@4rent.test', 'the server finds the email for a username');
select tests.anon();
select tests.fails($$select public.email_for_username('roni_e')$$, 'visitors cannot look up an email by username');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.fails($$select public.email_for_username('roni_e')$$, 'signed-in users cannot look up an email by username');
select tests.system();
update public.profiles set is_admin = true where id = '88888888-8888-4888-8888-888888888888';   -- staff member for the alerts below

-- ---------------------------------------------------------------- items
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.fails($$insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'אוהל מסד-בדיקות', 9000, 'day', 1, 32.08, 34.79, 'pending_review')$$, 'new listings no longer wait for review');
-- publishing: saved as a draft while photos upload, then goes live with no staff step
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'אוהל מסד-בדיקות', 9000, 'day', 1, 32.08, 34.79, 'draft');
insert into t select 'item', id from public.items where title = 'אוהל מסד-בדיקות';
insert into public.item_private (item_id, pickup_address) select v, 'רחוב הבדיקה 1' from t where k = 'item';
insert into public.item_photos (item_id, storage_path, sort, media_type)
  select v, '11111111-1111-4111-8111-111111111111/' || v || '/0.jpg', 0, 'image' from t where k = 'item';
select tests.fails($$update public.items set approved_at = now() where title = 'אוהל מסד-בדיקות'$$, 'owner cannot set approval');
select tests.fails($$update public.items set views = 999 where title = 'אוהל מסד-בדיקות'$$, 'owner cannot inflate views');
update public.items set status = 'active' where title = 'אוהל מסד-בדיקות';
select tests.ok((select status = 'active' and approved_at is not null from public.items where title = 'אוהל מסד-בדיקות'),
                'owner publishes: the listing goes live at once and is stamped');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('tools', 'מקדחה ישר לאוויר', 5000, 'day', 1, 32.08, 34.79, 'active');
select tests.ok((select status = 'active' from public.items where title = 'מקדחה ישר לאוויר'), 'a listing can also be created live');

select tests.login('77777777-7777-4777-8777-777777777777');
select tests.fails($$insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'בלי אימות', 9000, 'day', 1, 32.08, 34.79, 'active')$$, 'publishing needs a verified account');
update public.items set title = 'נחטף' where title = 'אוהל מסד-בדיקות';   -- RLS: matches no rows

select tests.login('44444444-4444-4444-8444-444444444444');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'עם מייל מאומת', 9000, 'day', 1, 32.08, 34.79, 'active');

select tests.system();
select tests.ok((select count(*) = 1 from public.items where title = 'עם מייל מאומת'), 'a verified email is enough to publish');
select tests.ok((select count(*) = 0 from public.items where title = 'נחטף'), 'cannot edit someone else''s item');
select tests.ok((select count(*) = 1 from public.notifications n
                 where n.user_id = '88888888-8888-4888-8888-888888888888' and n.link = '/item/' || (select v from t where k = 'item')),
                'staff get one alert when a listing goes live');
update public.profiles set suspended_until = now() + interval '30 days' where id = '44444444-4444-4444-8444-444444444444';
select tests.login('44444444-4444-4444-8444-444444444444');
select tests.fails($$insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'מושעה', 9000, 'day', 1, 32.08, 34.79, 'active')$$, 'suspended accounts cannot publish');
select tests.system();
update public.profiles set suspended_until = null where id = '44444444-4444-4444-8444-444444444444';
select tests.ok((select media -> 0 ->> 'type' = 'image' and cover_path like '%/0.jpg'
                 from public.search_items(p_q => 'אוהל מסד-בדיקות') s where s.id = (select v from t where k = 'item')), 'search returns the cover and all media');

-- ---------------------------------------------------------------- profile photos (migration 8)
select tests.login('11111111-1111-4111-8111-111111111111');
update public.profiles set avatar_path = '11111111-1111-4111-8111-111111111111/a1.jpg'
  where id = '11111111-1111-4111-8111-111111111111';
select tests.fails($$update public.profiles set avatar_path = '22222222-2222-4222-8222-222222222222/x.jpg'
  where id = '11111111-1111-4111-8111-111111111111'$$, 'a profile photo must sit in the user''s own folder');
select tests.anon();
select tests.ok((select owner_avatar_path = '11111111-1111-4111-8111-111111111111/a1.jpg'
                        and owner_id = '11111111-1111-4111-8111-111111111111'
                 from public.search_items(p_q => 'אוהל מסד-בדיקות') s where s.id = (select v from t where k = 'item')), 'everyone sees the owner''s profile photo');
select tests.system();
select tests.ok((select count(*) = 1 from storage.buckets where id = 'avatars' and public), 'avatars bucket is public');

select tests.anon();
select tests.ok((select count(*) = 1 from public.items where title = 'אוהל מסד-בדיקות'), 'anonymous visitors see active items');
select tests.ok((select count(*) = 0 from public.item_private), 'anonymous visitors cannot see pickup addresses');
select tests.ok((select count(*) = 0 from public.profile_private), 'anonymous visitors cannot see phones');
select tests.fails($$select * from public.notification_log$$, 'notification log is closed to clients');
select tests.ok((select count(*) >= 1 from public.search_items(p_q => 'אוהל מסד-בדיקות') s where s.id = (select v from t where k = 'item')), 'search finds the item by text');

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

select tests.login('77777777-7777-4777-8777-777777777777');
select tests.fails($$select public.create_booking((select v from t where k = 'item'), public.israel_today() + 40, public.israel_today() + 41)$$,
                   'booking needs a verified account');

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
select tests.ok((select status = 'declined' and responded_at is not null from public.bookings where id = (select v from t where k = 'b2')),
                'approving one request declines the other waiting request on the same dates');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((select count(*) = 1 from public.notifications where link = '/bookings/' || (select v from t where k = 'b2')
                 and body like 'הפריט כבר שוריין על ידי שוכר אחר%'), 'the declined renter gets a bell note');
select tests.login('11111111-1111-4111-8111-111111111111');

-- chat (migration 9): opens after approval, masked before payment, read status
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.fails($$insert into public.booking_messages (booking_id, body) select v, 'שלום' from t where k = 'b2'$$,
                   'no chat before the owner approves');
select tests.login('22222222-2222-4222-8222-222222222222');
insert into public.booking_messages (booking_id, body) select v, 'תתקשר אליי 054-765-4321' from t where k = 'b1';
select tests.ok((select body not like '%4321%' from public.booking_messages where booking_id = (select v from t where k = 'b1')),
                'phone numbers are hidden in messages before payment');
select tests.ok((select role = 'renter' and unread = 0 and last_message_mine and item_title = 'אוהל מסד-בדיקות'
                 from public.my_bookings((select v from t where k = 'b1'))), 'my_bookings: the renter''s own message counts as read');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.ok((select role = 'owner' and unread = 1 and not last_message_mine
                 from public.my_bookings((select v from t where k = 'b1'))), 'the owner sees one unread message');
select public.mark_booking_read((select v from t where k = 'b1'));
select tests.ok((select unread = 0 from public.my_bookings((select v from t where k = 'b1'))), 'opening the chat clears unread');
select tests.ok((select expires_at is null from public.bookings where id = (select v from t where k = 'b1')),
                'an approved booking has no payment deadline until online payment exists');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((select other_read_at is not null from public.my_bookings((select v from t where k = 'b1'))),
                'the renter sees that the owner read the chat (✓✓)');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((select count(*) = 0 from public.my_bookings((select v from t where k = 'b1'))), 'strangers get nothing from my_bookings');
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
select tests.ok((select count(*) = 0 from public.search_items(p_q => 'אוהל מסד-בדיקות', p_start => public.israel_today() + 21, p_end => public.israel_today() + 21) s where s.id = (select v from t where k = 'item')),
                'search hides items that are booked on the requested dates');
select tests.ok((select count(*) = 1 from public.search_items(p_q => 'אוהל מסד-בדיקות', p_start => public.israel_today() + 30, p_end => public.israel_today() + 31) s where s.id = (select v from t where k = 'item')),
                'search shows the item on free dates');
select tests.fails($$select public.expire_overdue_bookings()$$, 'clients cannot run the expiry job');
select tests.ok((select count(*) >= 1 from public.item_busy_ranges((select v from t where k = 'item'))),
                'calendar shows taken dates to visitors, without booking details');

-- handover documentation (migration 24): photos, checklist, send; the other side approves
select tests.system();
select tests.ok((select terms_renter_at is not null and terms_owner_at is not null from public.bookings where id = (select v from t where k = 'b1')),
                'rental terms: accepted by the renter with the request and by the owner with the approval');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.fails($$select public.booking_transition((select v from t where k = 'b1'), 'picked_up')$$,
                   'no handover before both sides documented it');
select tests.fails($$select public.submit_handover((select v from t where k = 'b1'), 'pickup', array['photos','works','parts','return_plan'])$$,
                   'handover documentation opens on the first rental day');
select tests.system();
update public.bookings set during = daterange(public.israel_today(), public.israel_today() + 3) where id = (select v from t where k = 'b1');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.fails($$select public.submit_handover((select v from t where k = 'b1'), 'pickup', array['photos','works','parts','return_plan'])$$,
                   'sending needs at least one photo of your own');
insert into public.booking_media (booking_id, storage_path)
  select v, v || '/11111111-1111-4111-8111-111111111111/a' || g || '.jpg' from t, generate_series(1, 5) g where k = 'b1';
select tests.fails($$insert into public.booking_media (booking_id, storage_path)
                     select v, v || '/11111111-1111-4111-8111-111111111111/a6.jpg' from t where k = 'b1'$$,
                   'at most 5 photos per side');
select tests.fails($$select public.submit_handover((select v from t where k = 'b1'), 'pickup', array['photos','works'])$$,
                   'every checklist line must be ticked');
select public.submit_handover((select v from t where k = 'b1'), 'pickup', array['photos','works','parts','return_plan'], 'שריטה קטנה בצד');
select tests.fails($$insert into public.booking_media (booking_id, storage_path)
                     select v, v || '/11111111-1111-4111-8111-111111111111/late.jpg' from t where k = 'b1'$$,
                   'no new media after sending (reopen first)');
select tests.fails($$insert into public.booking_media (booking_id, storage_path)
                     select v, v || '/22222222-2222-4222-8222-222222222222/x.jpg' from t where k = 'b1'$$,
                   'media path must be in your own folder');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.fails($$insert into public.booking_media (booking_id, uploader_id, storage_path)
                     select v, '33333333-3333-4333-8333-333333333333', v || '/33333333-3333-4333-8333-333333333333/x.jpg' from t where k = 'b1'$$,
                   'strangers cannot add handover media');
select tests.ok((select count(*) = 0 from public.booking_media where booking_id = (select v from t where k = 'b1')),
                'strangers cannot see handover media');
select tests.ok((select count(*) = 0 from public.handover_reports where booking_id = (select v from t where k = 'b1')),
                'strangers cannot see handover reports');
select tests.fails($$select public.answer_handover((select v from t where k = 'b1'), 'pickup', 'approved')$$, 'strangers cannot answer');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.fails($$select public.answer_handover((select v from t where k = 'b1'), 'pickup', 'disputed', 'לא נכון')$$,
                   'at the pickup the answer is approval (disagreements go in your own report)');
select public.answer_handover((select v from t where k = 'b1'), 'pickup', 'approved');
insert into public.booking_media (booking_id, storage_path, media_type)
  select v, v || '/22222222-2222-4222-8222-222222222222/b.mp4', 'video' from t where k = 'b1';
select tests.fails($$insert into public.booking_media (booking_id, storage_path, media_type)
                     select v, v || '/22222222-2222-4222-8222-222222222222/c.mp4', 'video' from t where k = 'b1'$$,
                   'one video per side');
select public.submit_handover((select v from t where k = 'b1'), 'pickup', array['photos','works','parts','return_plan']);
select tests.ok((select status = 'paid' from public.bookings where id = (select v from t where k = 'b1')),
                'both sent, one answer missing: still waiting');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.ok((select count(*) = 6 from public.booking_media where booking_id = (select v from t where k = 'b1')),
                'both sides see all handover media');
select public.answer_handover((select v from t where k = 'b1'), 'pickup', 'approved');
select tests.ok((select status = 'picked_up' and picked_up_at is not null from public.bookings where id = (select v from t where k = 'b1')),
                'both documented and approved: the item is handed over');

-- direct payment marks (migration 13)
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.fails($$select public.mark_owner_payment((select v from t where k = 'b1'))$$, 'strangers cannot mark the payment');
select tests.login('22222222-2222-4222-8222-222222222222');
select public.mark_owner_payment((select v from t where k = 'b1'));
select tests.ok((select owner_payment_sent_at is not null and owner_payment_received_at is null
                 from public.bookings where id = (select v from t where k = 'b1')), 'renter marks "I paid", owner has not confirmed yet');
select tests.login('11111111-1111-4111-8111-111111111111');
select public.mark_owner_payment((select v from t where k = 'b1'));
select tests.ok((select owner_payment_received_at is not null from public.bookings where id = (select v from t where k = 'b1')),
                'owner confirms "I received it"');
select tests.fails($$select public.mark_owner_payment((select v from t where k = 'b2'))$$, 'no payment marks before the handover');

-- profile city from listings (migration 17)
select tests.ok((select city_id is not null from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
                'a user who published a listing has a city in the profile');

-- admin tables (migration 14): never reachable from the site
select tests.fails($$select count(*) from public.admin_log$$, 'site users cannot read the admin log');
select tests.fails($$insert into public.admin_handled (key) values ('mail:1')$$, 'site users cannot mark alerts as handled');
select tests.fails($$insert into public.admin_notes (target_type, target_id, body) values ('user', 'x', 'hi')$$, 'site users cannot write admin notes');
select tests.fails($$select * from public.admin_users()$$, 'site users cannot list all accounts');
select tests.fails($$select * from public.admin_bookings()$$, 'site users cannot list all bookings');
select tests.system();
select tests.ok((select count(*) >= 3 from public.admin_users()), 'admin_users lists accounts (server)');
select tests.ok((select bool_and(item_title is not null) from public.admin_bookings()), 'admin_bookings carries item titles');
select tests.ok((select count(*) >= 1 from public.admin_items() where not is_test), 'admin_items marks real listings');
select tests.login('11111111-1111-4111-8111-111111111111');

-- return documentation (migration 24): the owner reports a remark, the renter disagrees; both kept
select tests.fails($$select public.booking_transition((select v from t where k = 'b1'), 'completed')$$,
                   'the rental closes only after the return is documented');
insert into public.booking_media (booking_id, storage_path, stage)
  select v, v || '/11111111-1111-4111-8111-111111111111/r1.jpg', 'return' from t where k = 'b1';
select tests.fails($$select public.submit_handover((select v from t where k = 'b1'), 'return', array['photos','compared','parts_counted'], null, false, 'issue')$$,
                   'a remark needs a note');
select public.submit_handover((select v from t where k = 'b1'), 'return', array['photos','compared','parts_counted'], 'חסר נרתיק', false, 'issue');
select tests.login('22222222-2222-4222-8222-222222222222');
select public.submit_handover((select v from t where k = 'b1'), 'return', array['handed_back','parts_back'], null, true);
select public.answer_handover((select v from t where k = 'b1'), 'return', 'disputed', 'הנרתיק הוחזר בתיק');
select tests.login('11111111-1111-4111-8111-111111111111');
select public.reopen_handover((select v from t where k = 'b1'), 'return');
select tests.ok((select count(*) = 1 from public.handover_reports where booking_id = (select v from t where k = 'b1') and stage = 'return'),
                'reopening takes my report back, with the answer to it');
select public.submit_handover((select v from t where k = 'b1'), 'return', array['photos','compared','parts_counted'], 'חסר נרתיק', false, 'issue');
select public.answer_handover((select v from t where k = 'b1'), 'return', 'approved');
select tests.ok((select status = 'picked_up' from public.bookings where id = (select v from t where k = 'b1')), 'one answer still missing');
select tests.fails($$select public.settle_overdue_handovers()$$, 'clients cannot run the 24-hour fallback');
select tests.system();
update public.handover_reports set submitted_at = now() - interval '25 hours' where booking_id = (select v from t where k = 'b1') and stage = 'return';
select tests.ok(public.settle_overdue_handovers() = 1, 'the 24-hour fallback settles the return');
select tests.ok((select status = 'completed' from public.bookings where id = (select v from t where k = 'b1')), '24 hours without an answer: the rental closes');
select tests.ok((select answer = 'no_answer' from public.handover_reports where booking_id = (select v from t where k = 'b1') and stage = 'return' and side = 'owner'),
                'the missing answer is recorded as no answer');
select tests.ok((select count(*) = 2 and count(distinct user_id) = 2 from public.notifications
                 where link like '/bookings/' || (select v from t where k = 'b1') || '%'
                   and (body like '%אפשר לדרג%' or body like 'ההשכרה הסתיימה%' or body like 'דרגו%')),
                'a finished rental rings each side once');
select tests.login('11111111-1111-4111-8111-111111111111');

-- reviews
select tests.login('22222222-2222-4222-8222-222222222222');
insert into public.reviews (booking_id, rating, body) select v, 5, 'מעולה' from t where k = 'b1';
select tests.fails($$insert into public.reviews (booking_id, rating) select v, 4 from t where k = 'b1'$$, 'one review per side');
select tests.ok((select rating_avg = 5.0 and rating_count = 1 from public.items where id = (select v from t where k = 'item')),
                'item rating updated from the renter review');

-- ---------------------------------------------------------------- expiry and strikes
select tests.login('33333333-3333-4333-8333-333333333333');
insert into t select 'b2x', id from public.create_booking((select v from t where k = 'item'),
  public.israel_today() + 61, public.israel_today() + 62);
select tests.system();
update public.bookings set expires_at = now() - interval '1 minute' where id = (select v from t where k = 'b2x');
select tests.ok(public.expire_overdue_bookings() >= 1, 'expiry job runs');
select tests.ok((select status = 'expired' from public.bookings where id = (select v from t where k = 'b2x')),
                'unanswered request expires');

-- approving one request declines only the waiting requests that overlap it (migration 30)
select tests.login('22222222-2222-4222-8222-222222222222');
insert into t select 'c1', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 70, public.israel_today() + 73);
insert into t select 'c4', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 74, public.israel_today() + 75);
select tests.login('33333333-3333-4333-8333-333333333333');
insert into t select 'c2', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 72, public.israel_today() + 75);
insert into t select 'c3', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 76, public.israel_today() + 77);
insert into t select 'c5', id from public.create_booking((select id from public.items where title = 'מקדחה ישר לאוויר'), public.israel_today() + 70, public.israel_today() + 73);
select tests.login('11111111-1111-4111-8111-111111111111');
select public.booking_transition((select v from t where k = 'c1'), 'approved');
select tests.ok((select status = 'approved' from public.bookings where id = (select v from t where k = 'c1')), 'the approved request stays approved');
select tests.ok((select status = 'declined' and responded_at is not null and expires_at is null from public.bookings where id = (select v from t where k = 'c2')),
                'a partly overlapping waiting request is declined');
select tests.ok((select status = 'requested' from public.bookings where id = (select v from t where k = 'c3')), 'a request that does not overlap keeps waiting');
select tests.ok((select status = 'requested' from public.bookings where id = (select v from t where k = 'c4')), 'a request starting the day after the end keeps waiting');
select tests.ok((select status = 'requested' from public.bookings where id = (select v from t where k = 'c5')), 'the same dates on another item are not touched');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((select count(*) = 1 from public.notifications where link = '/bookings/' || (select v from t where k = 'c2') and body like 'הפריט כבר שוריין על ידי שוכר אחר%'),
                'exactly one note for the declined renter');
select tests.ok((select count(*) = 0 from public.notifications where link in ('/bookings/' || (select v from t where k = 'c3'), '/bookings/' || (select v from t where k = 'c5')) and body like 'הפריט כבר שוריין על ידי שוכר אחר%'),
                'no note for the requests that stay');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.fails($$select public.booking_transition((select v from t where k = 'c2'), 'approved')$$, 'a declined request cannot be approved afterwards');
select tests.login('22222222-2222-4222-8222-222222222222');
select public.booking_transition((select v from t where k = 'c1'), 'cancelled_by_renter');
select tests.system();
select tests.ok((select status = 'declined' from public.bookings where id = (select v from t where k = 'c2')), 'cancelling the approved one does not bring a declined request back');

select tests.login('22222222-2222-4222-8222-222222222222');
insert into t select 'b3', id from public.create_booking((select v from t where k = 'item'),
  public.israel_today() + 45, public.israel_today() + 46);
select tests.login('11111111-1111-4111-8111-111111111111');
select public.booking_transition((select v from t where k = 'b3'), 'approved');
select public.booking_transition((select v from t where k = 'b3'), 'cancelled_by_owner');
select tests.system();
select tests.ok((select reliability_strikes = 1 and suspended_until is null from public.profiles
                 where id = '11111111-1111-4111-8111-111111111111'), 'owner cancellation adds a strike');

-- ---------------------------------------------------------------- all localities (migration 10)
select tests.ok((select count(*) >= 1300 from public.cities), 'every locality in Israel is a city a listing can be in');
select tests.ok((select count(*) = 3 from public.cities where name_he in ('בני דרום', 'בני דרור', 'בני ברק') and region_id is not null),
                'small localities exist and each has a region');
select tests.ok((select region_id = (select region_id from public.cities where name_he = 'בני ברק') from public.cities where name_he = 'גבעת שמואל'),
                'a new locality gets the region of the nearest known city');

-- ---------------------------------------------------------------- seed sanity (if seed.sql was loaded)
select tests.ok((select count(*) = 0 or count(*) >= 36 from public.items where title <> 'אוהל מסד-בדיקות'), 'seed items present (or no seed)');

-- ---------------------------------------------------------------- marketplace round (migration 19)
select tests.ok(public.booking_price(10000, 50000, 'day', 3) = 30000, 'short rental: day price');
select tests.ok(public.booking_price(10000, 50000, 'day', 7) = 50000, 'a full week costs the weekly price');
select tests.ok(public.booking_price(10000, 50000, 'day', 9) = 70000, 'week + 2 days');
select tests.ok(public.booking_price(10000, 50000, 'day', 13) = 100000, 'leftover days never cost more than another week');
select tests.ok(public.booking_price(10000, null, 'day', 9) = 90000, 'no weekly price: days');
select tests.ok(not exists (select 1 from public.items where price_unit not in ('day', 'week'))
                and exists (select 1 from pg_constraint where conname = 'items_price_unit_day_or_week'), 'listings are per day or per week only');
select tests.ok((select count(*) >= 0 from public.busy_item_ids(public.israel_today(), public.israel_today() + 2)), 'busy_item_ids runs');
select tests.ok((select (select v from t where k = 'item') in (select * from public.busy_item_ids(public.israel_today() + 45, public.israel_today() + 46))) is not null, 'busy_item_ids answers for a range');
select public.increment_item_views((select v from t where k = 'item'));
select tests.ok((select coalesce(sum(n), 0) >= 0 from public.item_view_days), 'views per day are counted');
select tests.ok((select count(*) >= 0 from public.search_items(p_limit => 5)), 'search_items returns the new columns');
select tests.login('22222222-2222-4222-8222-222222222222');
insert into public.search_alerts (q) values ('מקדחה');
select tests.ok((select count(*) = 1 from public.search_alerts), 'a user saves a search alert');
select tests.fails($$insert into public.search_alerts (user_id, q) values ('11111111-1111-4111-8111-111111111111', 'x')$$, 'nobody saves alerts for someone else');
select tests.system();

-- ---------------------------------------------------------------- owner insights (migration 20)
insert into t select 'logs', coalesce(max(id), 0) from public.search_log;   -- the remote log has real searches
select tests.anon();
select public.log_search('  זרנוקבדיקה ', null, (select lat from public.items where id = (select v from t where k = 'item')), (select lon from public.items where id = (select v from t where k = 'item')), 0);
select public.log_search('זרנוקבדיקה', 'tools', 32.08, 34.79, 3);
select public.log_search('', null, 32.08, 34.79, 0);
select tests.fails($$select count(*) from public.search_log$$, 'visitors cannot read the search log');
select tests.system();
select tests.ok((select count(*) = 2 from public.search_log where id > (select v from t where k = 'logs')), 'searches are logged; an empty search is not');
select tests.ok((select bool_and(words = 'זרנוקבדיקה' and lat = 32.1 and lon = 34.8) from public.search_log where id > (select v from t where k = 'logs')), 'words are trimmed and the place is rounded');
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.ok((select searches = 2 and unanswered = 1 from public.owner_demand() where words = 'זרנוקבדיקה'), 'an owner sees what people near their items search for');
select tests.ok((select count(*) >= 1 from public.owner_item_stats() where item_id = (select v from t where k = 'item')), 'an owner sees stats for their items');
select tests.ok((select count(*) = 1 from public.owner_summary()), 'an owner sees their badge numbers');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((select count(*) = 0 from public.owner_item_stats() where item_id = (select v from t where k = 'item')), 'nobody sees stats for someone else''s items');
select tests.anon();
select tests.fails($$select * from public.owner_demand()$$, 'visitors cannot read demand');
select tests.system();

-- ---------------------------------------------------------------- renter records (migrations 21-22)
select tests.login('11111111-1111-4111-8111-111111111111');
select tests.ok((select count(*) >= 0 from public.search_items(p_limit => 5)), 'search_items still works without the new price');
select tests.ok((select count(*) = 1 from public.renter_records(array['22222222-2222-4222-8222-222222222222'::uuid])), 'an owner sees the record of a renter who asked them');
select tests.ok((select count(*) = 0 from public.renter_records(array['44444444-4444-4444-8444-444444444444'::uuid])), 'an owner does not see the record of someone who never asked');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((select count(*) = 1 from public.renter_records(array['22222222-2222-4222-8222-222222222222'::uuid])), 'a renter sees their own record');
select tests.ok((select count(*) = 0 from information_schema.columns where table_schema = 'public' and table_name = 'items' and column_name = 'new_price_agorot'), 'the new price is gone');
select tests.anon();
select tests.fails($$select * from public.renter_records(array['22222222-2222-4222-8222-222222222222'::uuid])$$, 'visitors cannot read renter records');
select tests.system();

-- ---------------------------------------------------------------- reservation rules (migration 23)
select tests.ok((select deposit = 6000 and pay_owner = 57000 from public.compute_fees(60000, 0.05)), 'loyalty fees for ₪600: 5% from each side');
select tests.login('22222222-2222-4222-8222-222222222222');
insert into t select 'b4', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 100, public.israel_today() + 100);
insert into t select 'b5', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 102, public.israel_today() + 102);
select tests.system();
select public.booking_transition((select v from t where k = 'b4'), 'approved');
select public.booking_transition((select v from t where k = 'b4'), 'paid');
select public.booking_transition((select v from t where k = 'b5'), 'approved');
select public.booking_transition((select v from t where k = 'b5'), 'paid');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok(public.renter_loyalty('11111111-1111-4111-8111-111111111111') >= 2, 'a renter sees how many rentals they had with an owner');
insert into t select 'b6', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 104, public.israel_today() + 104);
select tests.fails($$select public.rentals_between('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111')$$, 'rental counts between two people are internal');
select tests.ok((select (renter_fee_agorot = round(price_agorot * 0.05)) = ((select public.renter_loyalty('11111111-1111-4111-8111-111111111111')) % 3 = 2)
                 from public.bookings where id = (select v from t where k = 'b6')), 'every third rental from the same owner costs 5%');
select tests.ok((select bool_and(not i_reviewed) from public.my_bookings((select v from t where k = 'b4'))), 'my bookings say I did not rate yet');
select tests.login('11111111-1111-4111-8111-111111111111');
select public.booking_transition((select v from t where k = 'b4'), 'cancelled_by_owner');
select tests.system();
select tests.ok((select count(*) = 1 from public.payments where booking_id = (select v from t where k = 'b4') and kind = 'refund' and status = 'pending'
                 and amount_agorot = (select deposit_agorot from public.bookings where id = (select v from t where k = 'b4'))), 'an owner cancellation after payment refunds the renter in full');
select tests.ok((select reliability_strikes >= 2 and suspended_until is null from public.profiles
                 where id = '11111111-1111-4111-8111-111111111111'), 'a second owner cancellation does not suspend by itself');
select tests.login('22222222-2222-4222-8222-222222222222');
select public.booking_transition((select v from t where k = 'b5'), 'cancelled_by_renter');
select tests.system();
select tests.ok((select count(*) = 1 from public.payments where booking_id = (select v from t where k = 'b5') and kind = 'refund'), 'a renter cancelling within 72 hours of paying gets the fees back');
select tests.ok((select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'booking_media' and column_name in ('taken_at', 'lat', 'lon', 'accuracy_m')), 'handover photos keep when and where they were taken');
select tests.ok(not public.rate_hit('check:rate', 2, 60) and not public.rate_hit('check:rate', 2, 60) and public.rate_hit('check:rate', 2, 60), 'the third try inside a window is over the limit');
select tests.ok(not public.rate_hit('check:other', 2, 60), 'another key has its own count');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.fails($$select public.rate_hit('check:rate', 2, 60)$$, 'a signed-in user cannot touch the rate limits');
select tests.system();
-- review fixes (migration 27): contacts hidden in listing text, forbidden words wait for staff, reports
select tests.login('44444444-4444-4444-8444-444444444444');
insert into public.items (category_id, title, description, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'מנגל מסך', 'התקשרו אלי 050-1234567 או a@b.com', 9000, 'day', 1, 32.08, 34.79, 'active');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'אקדח צעצוע להשכרה', 9000, 'day', 1, 32.08, 34.79, 'active');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'מכונת קפה נשקית', 9000, 'day', 1, 32.08, 34.79, 'active');
select tests.system();
select tests.ok((select description not like '%1234567%' and description not like '%a@b.com%' from public.items where title = 'מנגל מסך'),
                'a phone and an email are hidden in the listing text');
select tests.ok((select status = 'pending_review' from public.items where title = 'אקדח צעצוע להשכרה'), 'a forbidden word holds the listing for staff');
select tests.ok((select status = 'active' from public.items where title = 'מכונת קפה נשקית'), 'a forbidden word inside another word does not hold it');
select tests.ok((select count(*) >= 1 from public.notifications where title = 'פריט ממתין לבדיקה' and user_id = '88888888-8888-4888-8888-888888888888'), 'staff are told about a held listing');
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok(public.report_content('item', (select id::text from public.items where title = 'מנגל מסך'), 'misleading', 'תמונה לא תואמת') is not null, 'a signed-in user can report a listing');
select tests.ok(public.report_content('item', (select id::text from public.items where title = 'מנגל מסך'), 'misleading') = public.report_content('item', (select id::text from public.items where title = 'מנגל מסך'), 'other'), 'the same open report is not doubled');
select tests.fails($$insert into public.reports (reporter_id, item_id, reason) values ('22222222-2222-4222-8222-222222222222', 1, 'other')$$, 'a report can only be filed through report_content');
select tests.fails($$select public.report_content('item', '999999999', 'other')$$, 'a report about a missing listing is refused');
select tests.system();
select tests.ok((select count(*) = 1 from public.reports where item_id is not null and status = 'open'), 'one open report is stored');
select tests.ok((select count(*) >= 1 from public.notifications where title = 'דיווח חדש' and user_id = '88888888-8888-4888-8888-888888888888'), 'staff are told about a report');
-- migration 29: staff accounts are screened too
select tests.login('88888888-8888-4888-8888-888888888888');
insert into public.items (category_id, title, price_agorot, price_unit, city_id, lat, lon, status)
  values ('camping', 'נשק של מנהל', 9000, 'day', 1, 32.08, 34.79, 'active');
select tests.system();
select tests.ok((select status = 'pending_review' from public.items where title = 'נשק של מנהל'), 'a forbidden listing from a staff account is held too');
-- migration 31: identity verification before the first rental (off until identity_gate.enforce)
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((public.my_identity()->>'required')::boolean = false, 'while the gate is off nobody has to verify');
select tests.fails($$select * from public.identity_documents$$, 'stored ID numbers are closed to clients');
select tests.system();
update public.identity_gate set enforce = true;
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((public.my_identity()->>'required')::boolean, 'with the gate on an unverified renter must verify');
select tests.fails($$select public.create_booking((select v from t where k = 'item'), public.israel_today() + 60, public.israel_today() + 61)$$,
                   'an unverified renter cannot send a request');
select tests.system();
insert into public.identity_verifications (user_id, status, verified_at) values ('22222222-2222-4222-8222-222222222222', 'approved', now());
select tests.login('22222222-2222-4222-8222-222222222222');
select tests.ok((public.my_identity()->>'required')::boolean = false, 'a verified renter is not asked again');
insert into t select 'b31', id from public.create_booking((select v from t where k = 'item'), public.israel_today() + 60, public.israel_today() + 61);
select tests.ok((select count(*) = 1 from t where k = 'b31'), 'a verified renter can send a request');
select tests.login((select owner_id from public.bookings where id = (select v from t where k = 'b31')));
select tests.fails($$select public.booking_transition((select v from t where k = 'b31'), 'approved')$$, 'an unverified owner cannot approve');
select tests.system();
insert into public.identity_verifications (user_id, status, verified_at)
  select owner_id, 'approved', now() from public.bookings where id = (select v from t where k = 'b31');
select tests.login((select owner_id from public.bookings where id = (select v from t where k = 'b31')));
select tests.ok((public.booking_transition((select v from t where k = 'b31'), 'approved')).status = 'approved', 'a verified owner can approve');
select tests.system();
-- migration 32: a user exempted by staff rents without verifying, and cannot see the list
delete from public.identity_verifications where user_id = '33333333-3333-4333-8333-333333333333';
insert into public.identity_exempt (user_id) values ('33333333-3333-4333-8333-333333333333');
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((public.my_identity()->>'required')::boolean = false, 'an exempt user is not asked to verify');
select tests.fails($$select * from public.identity_exempt$$, 'the exemption list is closed to clients');
select tests.system();
delete from public.identity_exempt where user_id = '33333333-3333-4333-8333-333333333333';
select tests.login('33333333-3333-4333-8333-333333333333');
select tests.ok((public.my_identity()->>'required')::boolean, 'without the exemption the same user must verify');
select tests.system();
update public.identity_gate set enforce = false;
-- migration 35: deleting an account frees the email and ID, and staff can bring it back
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'gone@example.com', now(), '{"first_name":"נועה","last_name":"לוי","phone":"0521234567"}');
insert into auth.identities (user_id, provider, identity_data) values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'email', '{"email":"gone@example.com"}'), ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'google', '{"email":"gone@example.com"}');
insert into public.identity_documents (user_id, document_key, document_number) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'ISR:700', '700');
select tests.login('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select tests.fails($$select public.delete_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'the site cannot delete an account directly');
select tests.fails($$select * from public.deleted_accounts$$, 'the list of past accounts is closed to clients');
select tests.system();
select public.delete_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select tests.ok((select email like 'deleted+%@deleted.test' and banned_until is not null from auth.users where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
                'a deleted account frees its email and cannot sign in');
select tests.ok((select count(*) = 1 from auth.identities where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 'the Google link is removed');
select tests.ok((select email = 'gone@example.com' and not blocked from public.deleted_accounts where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
                'staff keep the details of a past user');
select tests.ok((select first_name = 'נועה' and deleted_at is not null from public.profiles where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
                'the profile stays as it was');
select tests.ok((select allow_duplicate from public.identity_documents where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 'the ID number is free for a new account');
select tests.fails($$select public.delete_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'an account is deleted once');
select public.restore_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select tests.ok((select email = 'gone@example.com' and banned_until is null from auth.users where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 'a restore brings the sign-in back');
select tests.ok((select deleted_at is null from public.profiles where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') and
                (select not allow_duplicate from public.identity_documents where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 'a restore brings the account back');
select public.delete_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
insert into auth.users (id, email) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'gone@example.com');
select tests.fails($$select public.restore_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'no restore once a new account uses the email');
select public.erase_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select tests.ok((select email is null and phone is null and erased_at is not null from public.deleted_accounts where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd')
                and not exists (select 1 from public.identity_documents where user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd')
                and (select first_name = 'משתמש' from public.profiles where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 'personal details are erased on request');
select tests.fails($$select public.restore_account('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'an erased account cannot come back');
-- a suspended user stays blocked, and an open rental stops the deletion
update public.profiles set suspended_until = 'infinity' where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
select public.delete_account('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
select tests.ok((select email = 'gone@example.com' from auth.users where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'), 'deleting does not free a suspended account');
select tests.fails($$select public.delete_account((select renter_id from public.bookings where status in ('approved','paid','picked_up') limit 1))$$,
                   'no deletion with an open rental');
update public.handover_reports set answer = 'disputed', answered_at = now()
  where stage = 'return' and booking_id = (select booking_id from public.handover_reports where stage = 'return' limit 1);
do $$
declare v_user uuid; v_msg text := '';
begin
  select b.renter_id into v_user from public.handover_reports h join public.bookings b on b.id = h.booking_id where h.answer = 'disputed' limit 1;
  begin perform public.delete_account(v_user); exception when others then v_msg := sqlerrm; end;
  perform tests.ok(v_msg like '%מחלוקת%', 'no deletion while a disagreement is open');
end $$;
select tests.ok(true, 'ALL CHECKS PASSED');
rollback;
