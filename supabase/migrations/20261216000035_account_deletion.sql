-- Migration 35: deleting an account (Omri, 16.12).
-- A user can delete their own account. Nothing is lost: the profile, bookings and reviews stay
-- as they were, the listings leave the site, and the email, phone and ID number are freed so the
-- person can open a new account. Staff see past users, can bring one back, and can erase their
-- personal details on request. A suspended user who deletes stays blocked (nothing is freed).
-- Server only: app/api/account/delete and the admin call these with the service role.

alter table public.profiles add column deleted_at timestamptz;

-- What has to be put back on a restore. Server only (no policies).
create table public.deleted_accounts (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  deleted_at timestamptz not null default now(),
  email      text,
  phone      text,
  blocked    boolean not null default false,   -- was suspended: email and ID stay taken
  items      jsonb not null default '[]',      -- [{id, status}] of the listings taken down
  doc_single boolean,                          -- identity_documents had to be unique
  erased_at  timestamptz
);
alter table public.deleted_accounts enable row level security;
revoke all on public.deleted_accounts from anon, authenticated;

create or replace function public.delete_account(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profiles;
  v_u auth.users;
  v_blocked boolean;
  v_items jsonb;
  v_single boolean;
  r record;
begin
  select * into v_p from public.profiles where id = p_user for update;
  select * into v_u from auth.users where id = p_user for update;
  if v_p.id is null or v_u.id is null then raise exception 'החשבון לא נמצא'; end if;
  if v_p.deleted_at is not null then raise exception 'החשבון כבר נמחק'; end if;
  if v_p.is_admin then raise exception 'חשבון מנהל אי אפשר למחוק. קודם מסירים את הרשאת הניהול.'; end if;
  -- an open disagreement over a return: as long as the chat between the sides is open (migration 33)
  if exists (select 1 from public.handover_reports h join public.bookings b on b.id = h.booking_id
             where (b.owner_id = p_user or b.renter_id = p_user)
             and h.answer = 'disputed' and h.answered_at > now() - interval '7 days') then
    raise exception 'יש מחלוקת פתוחה על החזרת פריט. אפשר למחוק את החשבון 7 ימים אחרי שנפתחה.';
  end if;
  if exists (select 1 from public.bookings b where (b.owner_id = p_user or b.renter_id = p_user)
             and b.status in ('approved', 'paid', 'picked_up')) then
    raise exception 'יש לך השכרה פתוחה. אפשר למחוק את החשבון אחרי שהיא מסתיימת או מתבטלת.';
  end if;
  if exists (select 1 from public.payments p join public.bookings b on b.id = p.booking_id
             where b.renter_id = p_user and p.kind = 'refund' and p.status = 'pending') then
    raise exception 'יש החזר כספי שעוד לא הושלם. אפשר למחוק את החשבון אחרי שהוא מגיע אליך.';
  end if;

  -- waiting requests end now, and the other side hears about it
  for r in select b.id, b.owner_id, b.renter_id, i.title from public.bookings b join public.items i on i.id = b.item_id
           where (b.owner_id = p_user or b.renter_id = p_user) and b.status = 'requested' loop
    update public.bookings set
      status = case when r.renter_id = p_user then 'cancelled_by_renter' else 'declined' end::public.booking_status,
      responded_at = coalesce(responded_at, now())
    where id = r.id;
    perform public.notify_user(case when r.renter_id = p_user then r.owner_id else r.renter_id end,
      'booking_update', r.title, 'הבקשה בוטלה כי החשבון של הצד השני נסגר.', '/bookings/' || r.id);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status)), '[]') into v_items
    from public.items where owner_id = p_user and status <> 'removed';
  update public.items set status = 'removed' where owner_id = p_user and status <> 'removed';

  v_blocked := coalesce(v_p.suspended_until > now(), false);
  if not v_blocked then
    select not allow_duplicate into v_single from public.identity_documents where user_id = p_user;
    update public.identity_documents set allow_duplicate = true where user_id = p_user;
  end if;

  insert into public.deleted_accounts (user_id, email, phone, blocked, items, doc_single)
  select p_user, v_u.email, coalesce(nullif(v_u.phone, ''), pp.phone), v_blocked, v_items, v_single
    from public.profile_private pp where pp.user_id = p_user;

  update public.profiles set deleted_at = now() where id = p_user;
  update public.profile_private set marketing_opt_in_at = null where user_id = p_user;

  if not v_blocked then
    -- the address and phone are free for a new account
    update auth.users set email = 'deleted+' || replace(p_user::text, '-', '') || '@deleted.test', phone = null where id = p_user;
    update auth.identities set identity_data = identity_data ||
        jsonb_build_object('email', 'deleted+' || replace(p_user::text, '-', '') || '@deleted.test')
      where user_id = p_user and provider = 'email';
    delete from auth.identities where user_id = p_user and provider <> 'email';
  end if;
  update auth.users set banned_until = now() + interval '100 years' where id = p_user;
  delete from auth.sessions where user_id = p_user;
end $$;

create or replace function public.restore_account(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_d public.deleted_accounts;
  r record;
begin
  select * into v_d from public.deleted_accounts where user_id = p_user for update;
  if not found then raise exception 'זה לא חשבון שנמחק'; end if;
  if v_d.erased_at is not null then raise exception 'הפרטים של החשבון הזה נמחקו, ואי אפשר להחזיר אותו'; end if;

  if not v_d.blocked then
    if exists (select 1 from auth.users where lower(email) = lower(v_d.email) and id <> p_user) then
      raise exception 'כבר נפתח חשבון חדש עם אותו מייל, ולכן אי אפשר להחזיר את הישן';
    end if;
    if v_d.doc_single and exists (
      select 1 from public.identity_documents mine join public.identity_documents other
        on other.document_key = mine.document_key and other.user_id <> mine.user_id and not other.allow_duplicate
      where mine.user_id = p_user) then
      raise exception 'כבר אומת חשבון אחר עם אותה ת״ז, ולכן אי אפשר להחזיר את הישן';
    end if;
    if v_d.doc_single then
      update public.identity_documents set allow_duplicate = false where user_id = p_user;
    end if;
    update auth.users set email = v_d.email,
      phone = case when exists (select 1 from auth.users o where o.phone = v_d.phone and o.id <> p_user) then null else v_d.phone end
      where id = p_user;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_d.email)
      where user_id = p_user and provider = 'email';
    update auth.users set banned_until = null where id = p_user;
  end if;

  for r in select (e ->> 'id')::bigint as id, (e ->> 'status')::public.item_status as status
           from jsonb_array_elements(v_d.items) e loop
    update public.items set status = r.status where id = r.id and status = 'removed';
  end loop;
  update public.profiles set deleted_at = null where id = p_user;
  delete from public.deleted_accounts where user_id = p_user;
end $$;

-- Erase the personal details of a deleted account, on the person's request. Bookings, payments,
-- reviews and messages stay (they belong to the other side too). Returns the profile photo's
-- path so the server can delete the file. A blocked account keeps its email and ID number.
create or replace function public.erase_account(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_d public.deleted_accounts;
  v_avatar text;
begin
  select * into v_d from public.deleted_accounts where user_id = p_user for update;
  if not found then raise exception 'זה לא חשבון שנמחק'; end if;
  select avatar_path into v_avatar from public.profiles where id = p_user;

  update public.profiles set first_name = 'משתמש', avatar_path = null, city_id = null, id_verified_at = null where id = p_user;
  update public.profile_private set last_name = null, phone = null, phone_verified_at = null where user_id = p_user;
  delete from public.item_private where item_id in (select id from public.items where owner_id = p_user);
  delete from public.identity_verifications where user_id = p_user;
  delete from public.identity_review_queue where user_id = p_user;
  if not v_d.blocked then delete from public.identity_documents where user_id = p_user; end if;
  update auth.users set raw_user_meta_data = '{}'::jsonb where id = p_user;
  update public.deleted_accounts set erased_at = now(), phone = null,
    email = case when blocked then email end where user_id = p_user;
  return v_avatar;
end $$;

revoke execute on function public.delete_account(uuid) from public, anon, authenticated;
revoke execute on function public.restore_account(uuid) from public, anon, authenticated;
revoke execute on function public.erase_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;
grant execute on function public.restore_account(uuid) to service_role;
grant execute on function public.erase_account(uuid) to service_role;
