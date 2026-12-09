-- Booking flow: request → owner approves → chat (built 2026-11-29).
--
-- 1. Read status per side (owner_read_at / renter_read_at) for ✓✓ in the chat
--    and unread counts; mark_booking_read() sets it.
-- 2. The chat opens once the owner approves (approved / paid / picked_up).
--    The renter's request message is shown as the first bubble. Before payment
--    phones and emails are masked (unchanged from migration 2).
-- 3. Until online payment is built, an approved booking does not expire (the
--    renter cannot pay yet). Requests still expire after 24 hours.
-- 4. my_bookings(): everything the "ההזמנות שלי" and booking pages show, in one call.
-- 5. Realtime for messages, bookings and notifications (live chat, live badges).
-- 6. Scheduled jobs (Supabase only): expire overdue requests every 5 minutes, and
--    ask the site to send reminder / expiry emails (needs vault secrets, see docs).

-- ---------------------------------------------------------------------------
-- 1. Read status
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column owner_read_at timestamptz,
  add column renter_read_at timestamptz;

create or replace function public.mark_booking_read(p_booking_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  update public.bookings set
    owner_read_at = case when owner_id = v_uid then now() else owner_read_at end,
    renter_read_at = case when renter_id = v_uid then now() else renter_read_at end
  where id = p_booking_id and v_uid in (owner_id, renter_id);
  update public.notifications set read_at = now()
  where user_id = v_uid and read_at is null and link = '/bookings/' || p_booking_id;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Chat opens after approval
-- ---------------------------------------------------------------------------
create or replace function public.prepare_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = new.booking_id;
  if not found or new.sender_id not in (v_b.renter_id, v_b.owner_id) then
    raise exception 'אין הרשאה לשלוח הודעה בהזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status not in ('approved', 'paid', 'picked_up') then
    raise exception 'הצ''אט נפתח אחרי שבעל הפריט מאשר את הבקשה' using errcode = 'check_violation';
  end if;
  new.body := trim(new.body);
  if v_b.status = 'approved' then
    new.body := public.mask_contacts(new.body);
  end if;
  new.created_at := now();
  return new;
end $$;

-- the sender has obviously read everything up to their own message
create or replace function public.message_marks_sender_read()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set
    owner_read_at = case when owner_id = new.sender_id then new.created_at else owner_read_at end,
    renter_read_at = case when renter_id = new.sender_id then new.created_at else renter_read_at end
  where id = new.booking_id;
  return null;
end $$;

create trigger booking_messages_sender_read after insert on public.booking_messages
  for each row execute function public.message_marks_sender_read();

-- ---------------------------------------------------------------------------
-- 3. Approved bookings wait (no online payment yet)
-- ---------------------------------------------------------------------------
create or replace function public.booking_approval_no_deadline()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved' and old.status = 'requested' then
    new.expires_at := null;            -- put back "+24 hours to pay" when payments go live
  end if;
  return new;
end $$;

create trigger bookings_approval_no_deadline before update of status on public.bookings
  for each row execute function public.booking_approval_no_deadline();

-- ---------------------------------------------------------------------------
-- 4. One call for the bookings pages
-- ---------------------------------------------------------------------------
create or replace function public.my_bookings(p_booking_id bigint default null)
returns table (
  id bigint, role text, status public.booking_status,
  first_day date, last_day date, units integer, price_unit public.price_unit,
  price_agorot integer, deposit_agorot integer, pay_owner_agorot integer, owner_fee_agorot integer,
  request_message text, created_at timestamptz, responded_at timestamptz, expires_at timestamptz,
  cancelled_at timestamptz, paid_at timestamptz, picked_up_at timestamptz, completed_at timestamptz,
  item_id bigint, item_title text, item_cover_path text, item_city text,
  other_id uuid, other_first_name text, other_avatar_path text, other_read_at timestamptz,
  last_message text, last_message_at timestamptz, last_message_mine boolean, unread integer)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid)
  select b.id,
         case when b.owner_id = me.uid then 'owner' else 'renter' end,
         b.status, lower(b.during), upper(b.during) - 1, b.units, i.price_unit,
         b.price_agorot, b.deposit_agorot, b.pay_owner_agorot, b.owner_fee_agorot,
         b.request_message, b.created_at, b.responded_at, b.expires_at,
         b.cancelled_at, b.paid_at, b.picked_up_at, b.completed_at,
         i.id, i.title,
         (select ph.storage_path from public.item_photos ph
          where ph.item_id = i.id and ph.media_type = 'image' order by ph.sort, ph.id limit 1),
         ci.name_he,
         o.id, o.first_name, o.avatar_path,
         case when b.owner_id = me.uid then b.renter_read_at else b.owner_read_at end,
         lm.body, lm.created_at, lm.sender_id = me.uid,
         (select count(*)::integer from public.booking_messages m
          where m.booking_id = b.id and m.sender_id <> me.uid
            and m.created_at > coalesce(case when b.owner_id = me.uid then b.owner_read_at else b.renter_read_at end, '-infinity'))
         + case when b.owner_id = me.uid and b.status = 'requested' and b.owner_read_at is null then 1 else 0 end
  from public.bookings b
  cross join me
  join public.items i on i.id = b.item_id
  join public.cities ci on ci.id = i.city_id
  join public.profiles o on o.id = case when b.owner_id = me.uid then b.renter_id else b.owner_id end
  left join lateral (select m.body, m.created_at, m.sender_id from public.booking_messages m
                     where m.booking_id = b.id order by m.created_at desc, m.id desc limit 1) lm on true
  where me.uid is not null and me.uid in (b.owner_id, b.renter_id)
    and (p_booking_id is null or b.id = p_booking_id)
  order by coalesce(lm.created_at, b.created_at) desc;
$$;

-- ---------------------------------------------------------------------------
-- 5. Realtime (postgres_changes respects RLS: each side gets only their rows)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.booking_messages, public.bookings, public.notifications;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Scheduled jobs (only where pg_cron / pg_net exist, i.e. on Supabase)
-- ---------------------------------------------------------------------------
-- Emails (reminders, "request expired") are sent by the site: every 5 minutes the
-- database calls <site_url>/api/cron/bookings with the secret "cron_key". Both
-- values live in Supabase Vault (names: site_url, cron_key); until they exist the
-- call is skipped and only the expiry itself runs.
create or replace function public.run_booking_jobs()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_key text;
begin
  perform public.expire_overdue_bookings();
  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'site_url';
    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'cron_key';
  exception when others then return;   -- no vault here
  end;
  if v_url is null or v_key is null then return; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using rtrim(v_url, '/') || '/api/cron/bookings',
          jsonb_build_object('content-type', 'application/json', 'x-cron-key', v_key),
          '{}'::jsonb;
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
    perform cron.schedule('4rent-bookings', '*/5 * * * *', 'select public.run_booking_jobs()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Execute rights
-- ---------------------------------------------------------------------------
revoke execute on function public.mark_booking_read(bigint) from public, anon;
revoke execute on function public.my_bookings(bigint) from public, anon;
revoke execute on function public.message_marks_sender_read() from public, anon, authenticated;
revoke execute on function public.booking_approval_no_deadline() from public, anon, authenticated;
revoke execute on function public.run_booking_jobs() from public, anon, authenticated;
revoke execute on function public.prepare_message() from public, anon, authenticated;
grant execute on function public.mark_booking_read(bigint) to authenticated, service_role;
grant execute on function public.my_bookings(bigint) to authenticated, service_role;
grant execute on function public.run_booking_jobs() to service_role;
