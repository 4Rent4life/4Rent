-- When an owner approves a request, the other requests still waiting for the same item and
-- overlapping dates are declined at once (before, they stayed "waiting" until they expired and
-- the renter got a misleading "no answer" email). Each of those renters gets a bell note; the
-- site sends the "not available" email (app/api/bookings/[id]/status).
create or replace function public.decline_overlapping_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_title text;
begin
  if new.status <> 'approved' or old.status = 'approved' then return null; end if;
  select title into v_title from public.items where id = new.item_id;
  for r in
    update public.bookings b set status = 'declined', responded_at = now(), expires_at = null
    where b.item_id = new.item_id and b.id <> new.id and b.status = 'requested' and b.during && new.during
    returning b.id, b.renter_id
  loop
    perform public.notify_user(r.renter_id, 'booking_update', v_title,
      'הפריט נתפס בתאריכים האלה: בעל הפריט אישר בקשה אחרת. לא חויבת בכלום, ואפשר לבחור תאריכים אחרים.', '/bookings/' || r.id);
  end loop;
  return null;
end $$;

create trigger bookings_decline_overlapping after update of status on public.bookings
  for each row execute function public.decline_overlapping_requests();

revoke execute on function public.decline_overlapping_requests() from public, anon, authenticated;
