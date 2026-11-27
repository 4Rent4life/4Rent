-- 4Rent core schema: reference data, users, items, availability, bookings,
-- payments, reviews, messages, favorites, reports, notifications.
-- Money is stored in agorot (integer). All timestamps are timestamptz.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.price_unit as enum ('day', 'weekend', 'week', 'event');
create type public.item_status as enum ('draft', 'pending_review', 'active', 'paused', 'rejected', 'removed');
create type public.booking_status as enum (
  'requested',           -- renter asked, waiting for owner
  'approved',            -- owner confirmed availability, waiting for deposit
  'declined',            -- owner said no
  'expired',             -- no answer in 24h, or approved but not paid in time
  'paid',                -- deposit paid, contact details revealed
  'cancelled_by_renter',
  'cancelled_by_owner',
  'picked_up',
  'completed'
);
create type public.payment_kind as enum ('charge', 'refund');
create type public.payment_status as enum ('pending', 'succeeded', 'failed');
create type public.channel as enum ('sms', 'whatsapp', 'email');
create type public.notification_event as enum (
  'booking_request', 'booking_update', 'reminder', 'review_request', 'listing_update', 'marketing'
);
create type public.report_status as enum ('open', 'in_review', 'resolved', 'dismissed');

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.regions (
  id text primary key,
  name_he text not null,
  sort smallint not null default 0
);

create table public.cities (
  id serial primary key,
  name_he text not null unique,
  region_id text not null references public.regions (id),
  lat double precision not null check (lat between 29 and 34),
  lon double precision not null check (lon between 34 and 36)
);
create index cities_region_idx on public.cities (region_id);

create table public.categories (
  id text primary key,
  name_he text not null,
  icon text not null,
  sort smallint not null default 0,
  is_pilot boolean not null default false,
  search_words text not null default ''
);

-- ---------------------------------------------------------------------------
-- Users. Public profile and private data are split so RLS can expose one
-- without the other.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text check (char_length(first_name) between 1 and 40),
  city_id integer references public.cities (id),
  avatar_path text,
  id_verified_at timestamptz,            -- set by staff after ID check
  is_trusted boolean not null default false,   -- "משכיר אמין" tag
  rating_avg numeric(2, 1),
  rating_count integer not null default 0,
  reliability_strikes smallint not null default 0,
  suspended_until timestamptz,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text,                            -- E.164, mirrors auth.users.phone once verified
  phone_verified_at timestamptz,
  email text,
  email_verified_at timestamptz,
  marketing_opt_in_at timestamptz,       -- explicit opt-in (Communications Law §30A); null = no
  credit_agorot integer not null default 0 check (credit_agorot >= 0),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
create table public.items (
  id bigint generated always as identity primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  category_id text not null references public.categories (id),
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  price_agorot integer not null check (price_agorot >= 2000),     -- minimum ₪20
  price_unit public.price_unit not null,
  city_id integer not null references public.cities (id),
  -- approximate public location (a few hundred metres off); exact address is private
  lat double precision not null check (lat between 29 and 34),
  lon double precision not null check (lon between 34 and 36),
  handover_rules text not null default '' check (char_length(handover_rules) <= 1000),
  status public.item_status not null default 'draft',
  approved_at timestamptz,               -- first approval by staff
  is_featured boolean not null default false,  -- "ההמלצות שלנו", set by staff
  views integer not null default 0,
  rating_avg numeric(2, 1),
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_search_idx on public.items (status, category_id, city_id);
create index items_owner_idx on public.items (owner_id);
create index items_created_idx on public.items (created_at desc);

create table public.item_private (
  item_id bigint primary key references public.items (id) on delete cascade,
  pickup_address text not null default '',
  pickup_notes text not null default ''
);

create table public.item_photos (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  storage_path text not null,            -- "<owner uuid>/<item id>/<file>" in bucket item-photos
  sort smallint not null default 0
);
create index item_photos_item_idx on public.item_photos (item_id, sort);

-- Dates the owner blocked in the availability calendar. [start, end) daterange.
create table public.availability_blocks (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  during daterange not null check (not isempty(during)),
  created_at timestamptz not null default now()
);
create index availability_blocks_idx on public.availability_blocks using gist (item_id, during);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create table public.bookings (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id),
  renter_id uuid not null references public.profiles (id),
  owner_id uuid not null references public.profiles (id),
  during daterange not null check (not isempty(during)),    -- [first day, last day + 1)
  status public.booking_status not null default 'requested',
  units integer not null check (units > 0),                  -- days / weeks / 1
  price_agorot integer not null check (price_agorot > 0),    -- full rental price
  renter_fee_agorot integer not null,
  owner_fee_agorot integer not null,
  vat_included_agorot integer not null,                      -- VAT inside the deposit (we absorb it)
  deposit_agorot integer not null,                           -- paid on site = both fees, VAT included
  pay_owner_agorot integer not null,                         -- paid to owner at pickup
  request_message text not null default '' check (char_length(request_message) <= 1000),
  expires_at timestamptz,                                    -- deadline for the current step
  reminders_sent smallint not null default 0,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  picked_up_at timestamptz,
  completed_at timestamptz,
  check (renter_id <> owner_id),
  -- one item cannot have two live bookings on overlapping dates
  constraint bookings_no_overlap exclude using gist (item_id with =, during with &&)
    where (status in ('approved', 'paid', 'picked_up'))
);
create index bookings_renter_idx on public.bookings (renter_id, created_at desc);
create index bookings_owner_idx on public.bookings (owner_id, created_at desc);
create index bookings_expiry_idx on public.bookings (status, expires_at);

-- Messages between the two sides of a booking (before payment phones stay hidden).
create table public.booking_messages (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index booking_messages_idx on public.booking_messages (booking_id, created_at);

-- ---------------------------------------------------------------------------
-- Payments (written only by the server / payment webhook with the service role)
-- ---------------------------------------------------------------------------
create table public.payments (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings (id),
  kind public.payment_kind not null,
  status public.payment_status not null default 'pending',
  amount_agorot integer not null check (amount_agorot > 0),
  provider text not null,
  provider_ref text,                      -- transaction id at the provider
  invoice_url text,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)         -- webhook idempotency
);
create index payments_booking_idx on public.payments (booking_id);

-- ---------------------------------------------------------------------------
-- Reviews (both sides review each other after completion)
-- ---------------------------------------------------------------------------
create table public.reviews (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings (id),
  reviewer_id uuid not null references public.profiles (id),
  reviewee_id uuid not null references public.profiles (id),
  item_id bigint not null references public.items (id),
  reviewer_is_renter boolean not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  unique (booking_id, reviewer_id)
);
create index reviews_reviewee_idx on public.reviews (reviewee_id);
create index reviews_item_idx on public.reviews (item_id);

-- ---------------------------------------------------------------------------
-- Favorites, reports
-- ---------------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id bigint not null references public.items (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles (id),
  item_id bigint references public.items (id),
  reported_user_id uuid references public.profiles (id),
  booking_id bigint references public.bookings (id),
  reason text not null check (char_length(reason) between 2 and 80),
  details text not null default '' check (char_length(details) <= 2000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  check (item_id is not null or reported_user_id is not null or booking_id is not null)
);

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
-- In-site notifications (the bell). Always on.
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  event public.notification_event not null,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Which external channels a user wants for each event type, in order of preference.
create table public.notification_prefs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event public.notification_event not null,
  channels public.channel[] not null default '{}',
  primary key (user_id, event)
);

-- Every outbound message (server only). dedupe_key prevents double sends.
create table public.notification_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  event public.notification_event not null,
  channel public.channel not null,
  status text not null check (status in ('queued', 'sent', 'failed', 'fallback')),
  dedupe_key text not null unique,
  provider_ref text,
  error text,
  created_at timestamptz not null default now()
);
