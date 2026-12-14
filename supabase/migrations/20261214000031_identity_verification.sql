-- Migration 31: identity verification with Didit (user decisions 2026-12-14).
-- Every user verifies once, the first time they rent: the renter before sending a request,
-- the owner before approving one. A Didit approval with an ID number nobody else has is enough;
-- an ID number that is already registered waits for staff (identity_review_queue). Test users
-- (verification_test_users) may reuse an ID number. The ID number is stored (identity_documents,
-- server only). The edge functions didit-create-session and didit-webhook do the writing.
-- The rule is enforced only once identity_gate.enforce is true (off until launch), because the
-- live site shares this database.
-- Tables 1-3 were first created by hand on 4rent-dev on 2026-12-14, hence "if not exists".

-- 1) Status per user (the user reads only their own row; only the edge functions write)
create table if not exists public.identity_verifications (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  status           text not null default 'unverified'
                   check (status in ('unverified','pending','in_review','approved','declined')),
  didit_session_id text,
  verified_at      timestamptz,
  first_name       text,
  last_name        text,
  last_event_at    timestamptz,
  updated_at       timestamptz not null default now()
);
alter table public.identity_verifications enable row level security;
drop policy if exists "read own verification" on public.identity_verifications;
create policy "read own verification" on public.identity_verifications
  for select using ((select auth.uid()) = user_id);

-- 2) Private document data: the full ID number. RLS on and NO policies,
--    so only the service role (edge functions) can read or write it.
create table if not exists public.identity_documents (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  document_key     text not null,     -- e.g. 'ISR:012345678' (country + normalized number)
  document_number  text not null,     -- full number as returned by Didit
  document_type    text,
  issuing_state    text,
  date_of_birth    date,
  allow_duplicate  boolean not null default false,  -- true only for test users
  created_at       timestamptz not null default now()
);

alter table public.identity_documents enable row level security;
revoke all on public.identity_documents from anon, authenticated;

-- One ID document = one user, except rows marked allow_duplicate (test users).
create unique index if not exists identity_documents_one_user_per_doc
  on public.identity_documents (document_key)
  where allow_duplicate = false;

-- 2b) Duplicate ID numbers waiting for manual approval (server-only, like identity_documents)
create table if not exists public.identity_review_queue (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  document_key     text not null,
  document_number  text not null,
  document_type    text,
  issuing_state    text,
  date_of_birth    date,
  first_name       text,
  last_name        text,
  existing_user_id uuid,            -- the user who already has this ID number
  didit_session_id text,
  created_at       timestamptz not null default now()
);
alter table public.identity_review_queue enable row level security;
revoke all on public.identity_review_queue from anon, authenticated;

-- Manual decisions (run by you in the SQL editor):
--   select * from public.identity_review_queue;            -- who is waiting
--   select public.approve_duplicate_identity('<user uuid>');
--   select public.reject_duplicate_identity('<user uuid>');
create or replace function public.approve_duplicate_identity(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare q public.identity_review_queue;
begin
  select * into q from public.identity_review_queue where user_id = uid;
  if not found then raise exception 'user % is not in the review queue', uid; end if;
  insert into public.identity_documents
    (user_id, document_key, document_number, document_type, issuing_state, date_of_birth, allow_duplicate)
  values
    (q.user_id, q.document_key, q.document_number, q.document_type, q.issuing_state, q.date_of_birth, true)
  on conflict (user_id) do update set
    document_key = excluded.document_key, document_number = excluded.document_number,
    document_type = excluded.document_type, issuing_state = excluded.issuing_state,
    date_of_birth = excluded.date_of_birth, allow_duplicate = true;
  update public.identity_verifications
    set status = 'approved', verified_at = now(), first_name = q.first_name,
        last_name = q.last_name, updated_at = now()
    where user_id = uid;
  delete from public.identity_review_queue where user_id = uid;
end $$;

create or replace function public.reject_duplicate_identity(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.identity_verifications set status = 'declined', updated_at = now() where user_id = uid;
  delete from public.identity_review_queue where user_id = uid;
end $$;

-- Only you (SQL editor / service role) may run these.
revoke all on function public.approve_duplicate_identity(uuid) from public, anon, authenticated;
revoke all on function public.reject_duplicate_identity(uuid) from public, anon, authenticated;

-- 3) Test users that may reuse the same ID document without manual approval (you add them by hand)
create table if not exists public.verification_test_users (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  note     text,
  added_at timestamptz not null default now()
);
alter table public.verification_test_users enable row level security;
revoke all on public.verification_test_users from anon, authenticated;

-- 4) The gate: off until launch. Turn it on in the SQL editor with
--      update public.identity_gate set enforce = true;
create table if not exists public.identity_gate (
  id      int primary key default 1 check (id = 1),
  enforce boolean not null default false
);
insert into public.identity_gate (id) values (1) on conflict do nothing;
alter table public.identity_gate enable row level security;
revoke all on public.identity_gate from anon, authenticated;

create or replace function public.is_identity_verified(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.identity_verifications where user_id = uid and status = 'approved');
$$;
revoke all on function public.is_identity_verified(uuid) from public, anon, authenticated;

-- For the site: must the signed-in user verify before renting, and where do they stand?
create or replace function public.my_identity()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', coalesce((select status from public.identity_verifications where user_id = auth.uid()), 'unverified'),
    'required', coalesce((select enforce from public.identity_gate where id = 1), false)
                and not public.is_identity_verified(auth.uid()));
$$;
revoke all on function public.my_identity() from public, anon;
grant execute on function public.my_identity() to authenticated;

-- 5) Enforced in the database, so the browser cannot skip it. Only user actions are checked
--    (auth.uid() not null); the system (service role, cron, SQL editor) is never stopped.
create or replace function public.require_identity(uid uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if uid is null or not coalesce((select enforce from public.identity_gate where id = 1), false) then return; end if;
  if not public.is_identity_verified(uid) then
    raise exception 'לפני ההשכרה הראשונה צריך לאמת זהות, פעם אחת בלבד. זה לוקח כ-2 דקות.'
      using errcode = 'P0001', hint = 'identity_required';
  end if;
end $$;
revoke all on function public.require_identity(uuid) from public, anon, authenticated;

create or replace function public.bookings_identity_gate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    perform public.require_identity(new.renter_id);
  elsif new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.require_identity(new.owner_id);
  end if;
  return new;
end $$;
revoke all on function public.bookings_identity_gate() from public, anon, authenticated;

drop trigger if exists bookings_identity_gate on public.bookings;
create trigger bookings_identity_gate
  before insert or update of status on public.bookings
  for each row execute function public.bookings_identity_gate();
