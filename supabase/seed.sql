-- DEMO DATA FOR DEVELOPMENT ONLY. Do not run on the production project.
-- Generated from the prototype's app.js. Demo users have no phone and an
-- @4rent.test email (a reserved domain that never receives mail), so no real
-- person can be messaged and nobody can sign in as them.

insert into auth.users (id, aud, role, email, phone, email_confirmed_at, phone_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'demo1@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'demo2@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'demo3@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'demo4@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'demo5@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'demo6@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'demo7@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000008', 'authenticated', 'authenticated', 'demo8@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000009', 'authenticated', 'authenticated', 'demo9@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000010', 'authenticated', 'authenticated', 'demo10@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000011', 'authenticated', 'authenticated', 'demo11@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000012', 'authenticated', 'authenticated', 'demo12@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000013', 'authenticated', 'authenticated', 'demo13@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000014', 'authenticated', 'authenticated', 'demo14@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000015', 'authenticated', 'authenticated', 'demo15@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000016', 'authenticated', 'authenticated', 'demo16@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000017', 'authenticated', 'authenticated', 'demo17@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000018', 'authenticated', 'authenticated', 'demo18@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000019', 'authenticated', 'authenticated', 'demo19@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000020', 'authenticated', 'authenticated', 'demo20@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000021', 'authenticated', 'authenticated', 'demo21@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000022', 'authenticated', 'authenticated', 'demo22@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000023', 'authenticated', 'authenticated', 'demo23@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000024', 'authenticated', 'authenticated', 'demo24@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000025', 'authenticated', 'authenticated', 'demo25@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000026', 'authenticated', 'authenticated', 'demo26@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000027', 'authenticated', 'authenticated', 'demo27@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000028', 'authenticated', 'authenticated', 'demo28@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000029', 'authenticated', 'authenticated', 'demo29@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000030', 'authenticated', 'authenticated', 'demo30@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000031', 'authenticated', 'authenticated', 'demo31@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000032', 'authenticated', 'authenticated', 'demo32@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000033', 'authenticated', 'authenticated', 'demo33@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000034', 'authenticated', 'authenticated', 'demo34@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000035', 'authenticated', 'authenticated', 'demo35@4rent.test', null, now(), null, '{"provider":"email","providers":["email"]}', '{}', now(), now());

-- profiles and profile_private rows were created by the on_auth_user_created trigger
update public.profiles set first_name = 'אורי', city_id = (select id from public.cities where name_he = 'פתח תקווה'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 71 where id = '00000000-0000-4000-8000-000000000001';
update public.profiles set first_name = 'דניאל', city_id = (select id from public.cities where name_he = 'כפר סבא'), id_verified_at = null, is_trusted = false, rating_avg = 4.7, rating_count = 14 where id = '00000000-0000-4000-8000-000000000002';
update public.profiles set first_name = 'יואב', city_id = (select id from public.cities where name_he = 'רעננה'), id_verified_at = null, is_trusted = false, rating_avg = 4.6, rating_count = 9 where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set first_name = 'רון', city_id = (select id from public.cities where name_he = 'חולון'), id_verified_at = now(), is_trusted = false, rating_avg = 4.8, rating_count = 6 where id = '00000000-0000-4000-8000-000000000004';
update public.profiles set first_name = 'גל', city_id = (select id from public.cities where name_he = 'תל אביב'), id_verified_at = now(), is_trusted = false, rating_avg = 4.9, rating_count = 11 where id = '00000000-0000-4000-8000-000000000005';
update public.profiles set first_name = 'עידו', city_id = (select id from public.cities where name_he = 'רמת גן'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 27 where id = '00000000-0000-4000-8000-000000000006';
update public.profiles set first_name = 'הדר', city_id = (select id from public.cities where name_he = 'גבעתיים'), id_verified_at = null, is_trusted = false, rating_avg = 4.7, rating_count = 12 where id = '00000000-0000-4000-8000-000000000007';
update public.profiles set first_name = 'נועם', city_id = (select id from public.cities where name_he = 'תל אביב'), id_verified_at = now(), is_trusted = false, rating_avg = 5.0, rating_count = 19 where id = '00000000-0000-4000-8000-000000000008';
update public.profiles set first_name = 'אביב', city_id = (select id from public.cities where name_he = 'הרצליה'), id_verified_at = now(), is_trusted = false, rating_avg = 4.8, rating_count = 8 where id = '00000000-0000-4000-8000-000000000009';
update public.profiles set first_name = 'ליה', city_id = (select id from public.cities where name_he = 'נתניה'), id_verified_at = null, is_trusted = false, rating_avg = 4.9, rating_count = 15 where id = '00000000-0000-4000-8000-000000000010';
update public.profiles set first_name = 'משה', city_id = (select id from public.cities where name_he = 'חולון'), id_verified_at = null, is_trusted = false, rating_avg = 4.6, rating_count = 7 where id = '00000000-0000-4000-8000-000000000011';
update public.profiles set first_name = 'שי', city_id = (select id from public.cities where name_he = 'רעננה'), id_verified_at = null, is_trusted = false, rating_avg = 4.8, rating_count = 5 where id = '00000000-0000-4000-8000-000000000012';
update public.profiles set first_name = 'תומר', city_id = (select id from public.cities where name_he = 'כפר סבא'), id_verified_at = now(), is_trusted = false, rating_avg = 4.7, rating_count = 13 where id = '00000000-0000-4000-8000-000000000013';
update public.profiles set first_name = 'ים', city_id = (select id from public.cities where name_he = 'הרצליה'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 22 where id = '00000000-0000-4000-8000-000000000014';
update public.profiles set first_name = 'מיכל', city_id = (select id from public.cities where name_he = 'רמת גן'), id_verified_at = null, is_trusted = false, rating_avg = 4.8, rating_count = 16 where id = '00000000-0000-4000-8000-000000000015';
update public.profiles set first_name = 'רותם', city_id = (select id from public.cities where name_he = 'תל אביב'), id_verified_at = now(), is_trusted = false, rating_avg = 5.0, rating_count = 9 where id = '00000000-0000-4000-8000-000000000016';
update public.profiles set first_name = 'עומר', city_id = (select id from public.cities where name_he = 'תל אביב'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 25 where id = '00000000-0000-4000-8000-000000000017';
update public.profiles set first_name = 'קרן', city_id = (select id from public.cities where name_he = 'פתח תקווה'), id_verified_at = null, is_trusted = false, rating_avg = 4.5, rating_count = 4 where id = '00000000-0000-4000-8000-000000000018';
update public.profiles set first_name = 'אלון', city_id = (select id from public.cities where name_he = 'גבעתיים'), id_verified_at = null, is_trusted = false, rating_avg = 4.7, rating_count = 10 where id = '00000000-0000-4000-8000-000000000019';
update public.profiles set first_name = 'אסף', city_id = (select id from public.cities where name_he = 'נתניה'), id_verified_at = now(), is_trusted = false, rating_avg = 4.6, rating_count = 6 where id = '00000000-0000-4000-8000-000000000020';
update public.profiles set first_name = 'נגה', city_id = (select id from public.cities where name_he = 'רמת גן'), id_verified_at = null, is_trusted = false, rating_avg = 4.9, rating_count = 7 where id = '00000000-0000-4000-8000-000000000021';
update public.profiles set first_name = 'שירה', city_id = (select id from public.cities where name_he = 'רמת גן'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 23 where id = '00000000-0000-4000-8000-000000000022';
update public.profiles set first_name = 'איתי', city_id = (select id from public.cities where name_he = 'הרצליה'), id_verified_at = null, is_trusted = false, rating_avg = 4.8, rating_count = 5 where id = '00000000-0000-4000-8000-000000000023';
update public.profiles set first_name = 'מאיר', city_id = (select id from public.cities where name_he = 'ירושלים'), id_verified_at = now(), is_trusted = false, rating_avg = 4.8, rating_count = 18 where id = '00000000-0000-4000-8000-000000000024';
update public.profiles set first_name = 'תמר', city_id = (select id from public.cities where name_he = 'ירושלים'), id_verified_at = now(), is_trusted = false, rating_avg = 4.9, rating_count = 12 where id = '00000000-0000-4000-8000-000000000025';
update public.profiles set first_name = 'סלים', city_id = (select id from public.cities where name_he = 'חיפה'), id_verified_at = null, is_trusted = false, rating_avg = 4.7, rating_count = 9 where id = '00000000-0000-4000-8000-000000000026';
update public.profiles set first_name = 'ענבל', city_id = (select id from public.cities where name_he = 'חיפה'), id_verified_at = now(), is_trusted = false, rating_avg = 4.9, rating_count = 14 where id = '00000000-0000-4000-8000-000000000027';
update public.profiles set first_name = 'אמיר', city_id = (select id from public.cities where name_he = 'טבריה'), id_verified_at = null, is_trusted = false, rating_avg = 4.6, rating_count = 8 where id = '00000000-0000-4000-8000-000000000028';
update public.profiles set first_name = 'רוני', city_id = (select id from public.cities where name_he = 'באר שבע'), id_verified_at = now(), is_trusted = false, rating_avg = 4.8, rating_count = 11 where id = '00000000-0000-4000-8000-000000000029';
update public.profiles set first_name = 'ספיר', city_id = (select id from public.cities where name_he = 'באר שבע'), id_verified_at = null, is_trusted = false, rating_avg = 4.9, rating_count = 6 where id = '00000000-0000-4000-8000-000000000030';
update public.profiles set first_name = 'דור', city_id = (select id from public.cities where name_he = 'אילת'), id_verified_at = now(), is_trusted = true, rating_avg = 4.9, rating_count = 33 where id = '00000000-0000-4000-8000-000000000031';
update public.profiles set first_name = 'עדי', city_id = (select id from public.cities where name_he = 'ראשון לציון'), id_verified_at = null, is_trusted = false, rating_avg = 4.8, rating_count = 10 where id = '00000000-0000-4000-8000-000000000032';
update public.profiles set first_name = 'יובל', city_id = (select id from public.cities where name_he = 'מודיעין'), id_verified_at = null, is_trusted = false, rating_avg = 4.7, rating_count = 5 where id = '00000000-0000-4000-8000-000000000033';
update public.profiles set first_name = 'אלה', city_id = (select id from public.cities where name_he = 'כרמיאל'), id_verified_at = null, is_trusted = false, rating_avg = 4.8, rating_count = 4 where id = '00000000-0000-4000-8000-000000000034';
update public.profiles set first_name = 'בועז', city_id = (select id from public.cities where name_he = 'רחובות'), id_verified_at = now(), is_trusted = false, rating_avg = 4.7, rating_count = 7 where id = '00000000-0000-4000-8000-000000000035';

insert into public.items (owner_id, category_id, title, price_agorot, price_unit, city_id, lat, lon,
                          status, approved_at, is_featured, views, rating_avg, rating_count, created_at)
values
  ('00000000-0000-4000-8000-000000000001', 'camping', 'אוהל משפחתי ל-6 אנשים', 9000, 'day', (select id from public.cities where name_he = 'פתח תקווה'), 32.08650, 34.90450, 'active', now(), true, 1240, 4.8, 31, now() - interval '35 days'),
  ('00000000-0000-4000-8000-000000000002', 'camping', 'חבילת קמפינג זוגית: אוהל, 2 שקי שינה ופויקה', 22000, 'weekend', (select id from public.cities where name_he = 'כפר סבא'), 32.18550, 34.92750, 'active', now(), false, 860, 4.7, 14, now() - interval '34 days'),
  ('00000000-0000-4000-8000-000000000003', 'camping', 'שק שינה לחורף עד מינוס 5°', 4000, 'day', (select id from public.cities where name_he = 'רעננה'), 32.17100, 34.88050, 'active', now(), false, 310, 4.6, 9, now() - interval '33 days'),
  ('00000000-0000-4000-8000-000000000004', 'ski', 'ערכת סקי: מגפיים מידה 42, מקלות וקסדה', 25000, 'week', (select id from public.cities where name_he = 'חולון'), 32.01000, 34.78350, 'active', now(), false, 540, 4.8, 6, now() - interval '32 days'),
  ('00000000-0000-4000-8000-000000000005', 'ski', 'חליפת סקי ומעיל, מידה M', 18000, 'week', (select id from public.cities where name_he = 'תל אביב'), 32.09400, 34.77650, 'active', now(), false, 420, 4.9, 11, now() - interval '31 days'),
  ('00000000-0000-4000-8000-000000000006', 'electronics', 'פלייסטיישן 5 עם 2 שלטים', 7000, 'day', (select id from public.cities where name_he = 'רמת גן'), 32.05950, 34.84800, 'active', now(), true, 1580, 4.9, 27, now() - interval '30 days'),
  ('00000000-0000-4000-8000-000000000007', 'electronics', 'מקרן ביתי Full HD עם מסך נגלל', 6000, 'day', (select id from public.cities where name_he = 'גבעתיים'), 32.07350, 34.83100, 'active', now(), false, 690, 4.7, 12, now() - interval '29 days'),
  ('00000000-0000-4000-8000-000000000008', 'photo', 'מצלמת Sony A7 III עם עדשה', 18000, 'day', (select id from public.cities where name_he = 'תל אביב'), 32.09750, 34.79400, 'active', now(), true, 1320, 5, 19, now() - interval '28 days'),
  ('00000000-0000-4000-8000-000000000009', 'photo', 'רחפן DJI Mini 3 עם 3 סוללות', 15000, 'day', (select id from public.cities where name_he = 'הרצליה'), 32.15800, 34.84700, 'active', now(), false, 980, 4.8, 8, now() - interval '27 days'),
  ('00000000-0000-4000-8000-000000000010', 'photo', 'GoPro Hero 11 עם ערכת אביזרים', 6000, 'day', (select id from public.cities where name_he = 'נתניה'), 32.32700, 34.86000, 'active', now(), false, 730, 4.9, 15, now() - interval '26 days'),
  ('00000000-0000-4000-8000-000000000001', 'tools', 'מקדחה רוטטת וסט מקדחים', 4500, 'day', (select id from public.cities where name_he = 'פתח תקווה'), 32.07250, 34.87300, 'active', now(), true, 1100, 4.9, 40, now() - interval '25 days'),
  ('00000000-0000-4000-8000-000000000011', 'tools', 'מכונת שטיפה בלחץ', 8000, 'day', (select id from public.cities where name_he = 'חולון'), 32.00650, 34.80450, 'active', now(), false, 450, 4.6, 7, now() - interval '24 days'),
  ('00000000-0000-4000-8000-000000000012', 'tools', 'סולם אלומיניום 3 מטר', 3500, 'day', (select id from public.cities where name_he = 'רעננה'), 32.19550, 34.88750, 'active', now(), false, 260, 4.8, 5, now() - interval '23 days'),
  ('00000000-0000-4000-8000-000000000013', 'sport', 'אופני הרים 29 אינץ׳', 9000, 'day', (select id from public.cities where name_he = 'כפר סבא'), 32.16100, 34.92050, 'active', now(), false, 640, 4.7, 13, now() - interval '22 days'),
  ('00000000-0000-4000-8000-000000000014', 'sport', 'סאפ מתנפח עם משוט ומשאבה', 12000, 'day', (select id from public.cities where name_he = 'הרצליה'), 32.16500, 34.84350, 'active', now(), true, 1450, 4.9, 22, now() - interval '21 days'),
  ('00000000-0000-4000-8000-000000000015', 'kids', 'עגלת טיולון קלה למטוס', 5000, 'day', (select id from public.cities where name_he = 'רמת גן'), 32.08400, 34.81650, 'active', now(), false, 380, 4.8, 16, now() - interval '20 days'),
  ('00000000-0000-4000-8000-000000000016', 'kids', 'כיסא בטיחות לרכב, 0–4 שנים', 4000, 'day', (select id from public.cities where name_he = 'תל אביב'), 32.06950, 34.80800, 'active', now(), false, 290, 5, 9, now() - interval '19 days'),
  ('00000000-0000-4000-8000-000000000017', 'party', 'רמקול JBL PartyBox עם מיקרופון', 11000, 'day', (select id from public.cities where name_he = 'תל אביב'), 32.08350, 34.80100, 'active', now(), true, 1010, 4.9, 25, now() - interval '18 days'),
  ('00000000-0000-4000-8000-000000000018', 'party', 'מכונת פופקורן לאירועים', 9000, 'event', (select id from public.cities where name_he = 'פתח תקווה'), 32.10750, 34.89400, 'active', now(), false, 230, 4.5, 4, now() - interval '17 days'),
  ('00000000-0000-4000-8000-000000000019', 'travel', 'מזוודה קשיחה גדולה 28 אינץ׳', 3500, 'day', (select id from public.cities where name_he = 'גבעתיים'), 32.06300, 34.81700, 'active', now(), false, 340, 4.7, 10, now() - interval '16 days'),
  ('00000000-0000-4000-8000-000000000020', 'travel', 'ארגז גג לרכב 420 ליטר', 14000, 'week', (select id from public.cities where name_he = 'נתניה'), 32.32700, 34.86000, 'active', now(), false, 210, 4.6, 6, now() - interval '15 days'),
  ('00000000-0000-4000-8000-000000000021', 'music', 'גיטרה אקוסטית Yamaha עם נרתיק', 5000, 'day', (select id from public.cities where name_he = 'רמת גן'), 32.05250, 34.81300, 'active', now(), false, 270, 4.9, 7, now() - interval '14 days'),
  ('00000000-0000-4000-8000-000000000022', 'clothing', 'שמלת ערב סאטן, מידה 38', 45000, 'event', (select id from public.cities where name_he = 'רמת גן'), 32.06650, 34.84450, 'active', now(), false, 600, 4.9, 23, now() - interval '13 days'),
  ('00000000-0000-4000-8000-000000000023', 'clothing', 'חליפה כחולה לגבר, מידה 50', 25000, 'event', (select id from public.cities where name_he = 'הרצליה'), 32.17550, 34.85750, 'active', now(), false, 180, 4.8, 5, now() - interval '12 days'),
  ('00000000-0000-4000-8000-000000000024', 'camping', 'ערכת קמפינג משפחתית: אוהל, כיריים ופנס', 18000, 'weekend', (select id from public.cities where name_he = 'ירושלים'), 31.75600, 35.22050, 'active', now(), false, 770, 4.8, 18, now() - interval '11 days'),
  ('00000000-0000-4000-8000-000000000025', 'photo', 'מצלמת Canon R6 לאירועים', 16000, 'day', (select id from public.cities where name_he = 'ירושלים'), 31.77000, 35.21350, 'active', now(), false, 640, 4.9, 12, now() - interval '10 days'),
  ('00000000-0000-4000-8000-000000000026', 'tools', 'מסור חשמלי עגול', 5000, 'day', (select id from public.cities where name_he = 'חיפה'), 32.80400, 34.98650, 'active', now(), false, 300, 4.7, 9, now() - interval '9 days'),
  ('00000000-0000-4000-8000-000000000027', 'sport', 'קיאק זוגי עם משוטים', 15000, 'day', (select id from public.cities where name_he = 'חיפה'), 32.77950, 35.01800, 'active', now(), true, 920, 4.9, 14, now() - interval '8 days'),
  ('00000000-0000-4000-8000-000000000028', 'camping', 'שולחן וכיסאות קמפינג לקבוצה', 6000, 'day', (select id from public.cities where name_he = 'טבריה'), 32.79350, 35.55100, 'active', now(), false, 410, 4.6, 8, now() - interval '7 days'),
  ('00000000-0000-4000-8000-000000000029', 'party', 'מערכת הגברה ומיקרופונים', 20000, 'event', (select id from public.cities where name_he = 'באר שבע'), 31.26750, 34.80400, 'active', now(), false, 520, 4.8, 11, now() - interval '6 days'),
  ('00000000-0000-4000-8000-000000000030', 'kids', 'לול מתקפל לתינוק', 3000, 'day', (select id from public.cities where name_he = 'באר שבע'), 31.24300, 34.79700, 'active', now(), false, 190, 4.9, 6, now() - interval '5 days'),
  ('00000000-0000-4000-8000-000000000031', 'sport', 'ציוד שנורקל: מסכה, שנורקל וסנפירים', 4000, 'day', (select id from public.cities where name_he = 'אילת'), 29.56700, 34.95000, 'active', now(), true, 1390, 4.9, 33, now() - interval '4 days'),
  ('00000000-0000-4000-8000-000000000032', 'electronics', 'נינטנדו סוויץ׳ עם 3 משחקים', 5000, 'day', (select id from public.cities where name_he = 'ראשון לציון'), 31.95250, 34.79300, 'active', now(), false, 610, 4.8, 10, now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000033', 'travel', 'מנשא אופניים לרכב', 7000, 'week', (select id from public.cities where name_he = 'מודיעין'), 31.89650, 35.03450, 'active', now(), false, 240, 4.7, 5, now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000034', 'music', 'קלידים חשמליים 61 קלידים', 6000, 'day', (select id from public.cities where name_he = 'כרמיאל'), 32.93050, 35.31750, 'active', now(), false, 170, 4.8, 4, now() - interval '1 days'),
  ('00000000-0000-4000-8000-000000000035', 'tools', 'גנרטור שקט 2.2 קילוואט', 12000, 'day', (select id from public.cities where name_he = 'רחובות'), 31.87600, 34.82050, 'active', now(), false, 350, 4.7, 7, now() - interval '0 days');

insert into public.item_private (item_id, pickup_address)
select id, 'כתובת לדוגמה, ' || (select name_he from public.cities c where c.id = items.city_id) from public.items;

-- some items are already taken on some dates, so date search has something to filter
insert into public.availability_blocks (item_id, during)
select i.id, daterange(current_date + 2, current_date + 10, '[)')
from public.items i where i.title in ('ערכת סקי: מגפיים מידה 42, מקלות וקסדה', 'מצלמת Sony A7 III עם עדשה', 'מכונת שטיפה בלחץ', 'עגלת טיולון קלה למטוס', 'מזוודה קשיחה גדולה 28 אינץ׳', 'חליפה כחולה לגבר, מידה 50', 'קיאק זוגי עם משוטים', 'ציוד שנורקל: מסכה, שנורקל וסנפירים', 'גנרטור שקט 2.2 קילוואט');
insert into public.availability_blocks (item_id, during)
select i.id, daterange(current_date + 12, current_date + 19, '[)')
from public.items i where i.title in ('אוהל משפחתי ל-6 אנשים', 'מקרן ביתי Full HD עם מסך נגלל', 'סולם אלומיניום 3 מטר', 'מכונת פופקורן לאירועים', 'ערכת קמפינג משפחתית: אוהל, כיריים ופנס', 'לול מתקפל לתינוק');
