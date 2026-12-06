-- Rate limits shared by every server instance. Sign-in, password reset, booking requests and
-- the like count their tries here (before, each serverless instance counted in its own memory,
-- so the limits were easy to get around). Only the site's server (service role) can call it.
create table public.rate_limits (
  key   text primary key,
  n     int not null,
  until timestamptz not null
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;

-- true = this try is over the limit. A fixed window per key: the first try opens it, it closes
-- p_window_seconds later, and the next try opens a new one.
create or replace function public.rate_hit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  insert into public.rate_limits as r (key, n, until)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    n     = case when r.until < now() then 1 else r.n + 1 end,
    until = case when r.until < now() then now() + make_interval(secs => p_window_seconds) else r.until end
  returning n into v_n;
  -- every now and then drop windows that closed a day ago
  if random() < 0.02 then delete from public.rate_limits where until < now() - interval '1 day'; end if;
  return v_n > p_max;
end $$;

revoke execute on function public.rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int, int) to service_role;
