-- Admin area (/admin, built 2026-12-01). The admin pages talk only to our server
-- (/api/admin), which checks profiles.is_admin on every call and uses the service
-- role. Two new tables, readable and writable by the server only:
--   admin_log   : every admin action and every look at private data (who, what, why, when)
--   admin_notes : internal notes on a user, item or booking (seen only by admins)

create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,                 -- e.g. user.suspend, item.remove, booking.view_chat
  target_type text not null check (target_type in ('user', 'item', 'booking', 'export', 'system')),
  target_id text,
  reason text not null default '' check (char_length(reason) <= 500),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_log_created_idx on public.admin_log (created_at desc);
create index admin_log_target_idx on public.admin_log (target_type, target_id);

create table public.admin_notes (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('user', 'item', 'booking')),
  target_id text not null,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index admin_notes_target_idx on public.admin_notes (target_type, target_id, created_at desc);

-- server only: RLS on with no policies, and no table rights for site roles
alter table public.admin_log enable row level security;
alter table public.admin_notes enable row level security;
revoke all on public.admin_log, public.admin_notes from anon, authenticated;
