-- Forbidden-word screening now applies to staff accounts too (before, anyone with is_admin was
-- skipped, so a staff test listing went live). Only the server (no signed-in user) is skipped.
-- A held listing can be approved ("אישור ופרסום") or rejected ("דחייה") in /admin/items.
create or replace function public.screen_item()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active')
     and public.has_forbidden_word(new.title || ' ' || coalesce(new.description, '')) then
    new.status := 'pending_review';
    new.approved_at := null;
    insert into public.notifications (user_id, event, title, body, link)
    select p.id, 'listing_update', 'פריט ממתין לבדיקה', new.title, '/admin/items'
    from public.profiles p where p.is_admin;
  end if;
  return new;
end $$;
