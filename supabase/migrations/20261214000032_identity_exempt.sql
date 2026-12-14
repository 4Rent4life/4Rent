-- Migration 32: staff can let a user rent and rent out without identity verification
-- (Omri, 2026-12-14). The exemption is quiet: nothing on the site shows it, and the user
-- simply never meets the verification step. Set and removed in the admin area
-- (components/admin/Users.tsx -> lib/admin-server.ts, service role); clients cannot read it.

create table if not exists public.identity_exempt (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now()
);
alter table public.identity_exempt enable row level security;
revoke all on public.identity_exempt from anon, authenticated;

-- Verified = Didit approved (or staff approved a duplicate) OR exempt by staff.
create or replace function public.is_identity_verified(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.identity_verifications where user_id = uid and status = 'approved')
      or exists (select 1 from public.identity_exempt where user_id = uid);
$$;
revoke all on function public.is_identity_verified(uuid) from public, anon, authenticated;
