-- "טופל" in the admin's "דורש טיפול": an admin marks a case as handled and it stops
-- counting. One row per case key, e.g. 'mail:123' (a failed email), 'cancel:45'
-- (an owner cancellation), 'waiting:67' (a request waiting for an answer).
-- Server only, like admin_log.
create table public.admin_handled (
  key text primary key check (char_length(key) between 3 and 80),
  admin_id uuid references public.profiles (id) on delete set null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.admin_handled enable row level security;
revoke all on public.admin_handled from anon, authenticated;
