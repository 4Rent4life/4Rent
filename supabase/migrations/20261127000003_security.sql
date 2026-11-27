-- 4Rent security: Row Level Security on every table, column-level write
-- grants, function execute rights, and the item-photos storage bucket.
-- Rule of thumb: clients read through RLS, and write only the columns granted
-- here; anything sensitive (bookings, payments, status) goes through functions.

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.regions enable row level security;
alter table public.cities enable row level security;
alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.items enable row level security;
alter table public.item_private enable row level security;
alter table public.item_photos enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_messages enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notification_log enable row level security;

-- ---------------------------------------------------------------------------
-- Table and column privileges (Supabase grants everything by default; narrow it)
-- ---------------------------------------------------------------------------
revoke insert, update, delete on all tables in schema public from anon;
revoke insert, update, delete on all tables in schema public from authenticated;

grant update (first_name, city_id, avatar_path) on public.profiles to authenticated;
grant update (marketing_opt_in_at) on public.profile_private to authenticated;
grant insert (owner_id, category_id, title, description, price_agorot, price_unit, city_id, lat, lon, handover_rules, status),
      update (category_id, title, description, price_agorot, price_unit, city_id, lat, lon, handover_rules, status)
  on public.items to authenticated;
grant insert, update (pickup_address, pickup_notes) on public.item_private to authenticated;
grant insert, update (sort), delete on public.item_photos to authenticated;
grant insert, delete on public.availability_blocks to authenticated;
grant insert (booking_id, sender_id, body) on public.booking_messages to authenticated;
grant insert (booking_id, reviewer_id, rating, body) on public.reviews to authenticated;
grant insert, delete on public.favorites to authenticated;
grant insert (reporter_id, item_id, reported_user_id, booking_id, reason, details) on public.reports to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert, update (channels) on public.notification_prefs to authenticated;

-- staff tools (admins) use the service role on the server, not these grants
revoke all on public.notification_log from anon, authenticated;
revoke select on public.payments from anon;

grant select on public.bookings_busy to anon, authenticated;

-- items.owner_id defaults to the signed-in user
alter table public.items alter column owner_id set default auth.uid();
alter table public.booking_messages alter column sender_id set default auth.uid();
alter table public.reviews alter column reviewer_id set default auth.uid();
alter table public.reports alter column reporter_id set default auth.uid();
alter table public.favorites alter column user_id set default auth.uid();

-- ---------------------------------------------------------------------------
-- Function execute rights
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_system() to anon, authenticated;
grant execute on function public.israel_today() to anon, authenticated;
grant execute on function public.compute_fees(integer) to anon, authenticated;
grant execute on function public.price_units(public.price_unit, integer) to anon, authenticated;
grant execute on function public.distance_km(double precision, double precision, double precision, double precision) to anon, authenticated;
grant execute on function public.search_items(text, text, text, integer, date, date, double precision, double precision, text, integer, integer) to anon, authenticated;
grant execute on function public.increment_item_views(bigint) to anon, authenticated;
grant execute on function public.create_booking(bigint, date, date, text) to authenticated;
grant execute on function public.booking_transition(bigint, public.booking_status) to authenticated;
grant execute on function public.get_booking_contact(bigint) to authenticated;
-- expire_overdue_bookings and notify_user: server (service role) only
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------
-- Reference data: public read
create policy "regions are public" on public.regions for select using (true);
create policy "cities are public" on public.cities for select using (true);
create policy "categories are public" on public.categories for select using (true);

-- Public profile fields are visible to all; edit your own
create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Private data: only yourself (counterparties use get_booking_contact)
create policy "read own private data" on public.profile_private for select to authenticated
  using (user_id = auth.uid());
create policy "edit own private data" on public.profile_private for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Items: active ones are public; owners see and edit all their own; admins see all
create policy "active items are public" on public.items for select
  using (status = 'active' or owner_id = auth.uid() or public.is_admin());
create policy "create own items" on public.items for insert to authenticated
  with check (owner_id = auth.uid());
create policy "edit own items" on public.items for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owner reads pickup address" on public.item_private for select to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));
create policy "owner writes pickup address" on public.item_private for insert to authenticated
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));
create policy "owner edits pickup address" on public.item_private for update to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));

create policy "photos of visible items" on public.item_photos for select
  using (exists (select 1 from public.items i where i.id = item_id));   -- items RLS applies inside
create policy "owner manages photos" on public.item_photos for all to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()))
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));

create policy "blocked dates are public" on public.availability_blocks for select using (true);
create policy "owner manages blocked dates" on public.availability_blocks for all to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()))
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));

-- Bookings: the two sides (and admins) can read; writes only via functions
create policy "parties read bookings" on public.bookings for select to authenticated
  using (renter_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

create policy "parties read messages" on public.booking_messages for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and auth.uid() in (b.renter_id, b.owner_id)));
create policy "parties send messages" on public.booking_messages for insert to authenticated
  with check (sender_id = auth.uid());   -- prepare_message() checks the booking

create policy "parties read payments" on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and (auth.uid() in (b.renter_id, b.owner_id) or public.is_admin())));

-- Reviews: public; write your own (prepare_review() checks the booking)
create policy "reviews are public" on public.reviews for select using (true);
create policy "write own review" on public.reviews for insert to authenticated
  with check (reviewer_id = auth.uid());

create policy "own favorites" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "file a report" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy "read own reports" on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own notification prefs" on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- notification_log: no policies = no client access (service role only)

-- ---------------------------------------------------------------------------
-- Storage: item photos. Public read; owners write under "<their uuid>/...".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-photos', 'item-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "item photos are public" on storage.objects for select
  using (bucket_id = 'item-photos');
create policy "upload own item photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "update own item photos" on storage.objects for update to authenticated
  using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own item photos" on storage.objects for delete to authenticated
  using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
