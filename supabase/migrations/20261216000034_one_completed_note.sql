-- Migration 34: a finished rental rings each side's bell once, not twice (Omri, 16.12).
-- Before, both booking_transition / the 24-hour fallback and this trigger announced it.
create or replace function public.notify_booking_followups()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_title text;
begin
  if new.status = old.status then return null; end if;
  select title into v_title from public.items where id = new.item_id;
  -- a confirmed booking was cancelled: its dates are free again
  if new.status in ('cancelled_by_owner', 'cancelled_by_renter') and old.status in ('approved', 'paid') then
    for r in select f.user_id from public.favorites f
             where f.item_id = new.item_id and f.user_id not in (new.owner_id, new.renter_id) loop
      perform public.notify_user(r.user_id, 'listing_update', 'התפנו תאריכים: ' || v_title,
        'פריט ששמרת פנוי שוב ב-' || to_char(lower(new.during), 'DD.MM') || '–' || to_char(upper(new.during) - 1, 'DD.MM') || '.',
        '/item/' || new.item_id);
    end loop;
  end if;
  -- the rental is over: one notification per side. The other side already gets it from
  -- booking_transition ("ההשכרה הסתיימה..."), so only whoever closed the rental is told here.
  -- When the system closes it (no one signed in), settle_overdue_handovers() tells both.
  if new.status = 'completed' and auth.uid() in (new.renter_id, new.owner_id) then
    perform public.notify_user(auth.uid(), 'review_request', v_title,
      'ההשכרה הסתיימה. הדירוג שלך חשוב לשניכם: לוקח 10 שניות.', '/bookings/' || new.id);
  end if;
  return null;
end $$;
revoke execute on function public.notify_booking_followups() from public, anon, authenticated;
