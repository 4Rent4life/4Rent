-- After a disagreement over the return documentation, the chat stays open for 7 days after the
-- disagreement (Omri, 16.12), so the two sides can sort it out between them. 4Rent still does not
-- decide between them. Same rules as before otherwise; the window matches DISPUTE_CHAT_DAYS in lib/booking.ts.
create or replace function public.prepare_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = new.booking_id;
  if not found or new.sender_id not in (v_b.renter_id, v_b.owner_id) then
    raise exception 'אין הרשאה לשלוח הודעה בהזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status not in ('approved', 'paid', 'picked_up')
     and not (v_b.status = 'completed' and exists (
       select 1 from public.handover_reports r
       where r.booking_id = v_b.id and r.answer = 'disputed' and r.answered_at > now() - interval '7 days')) then
    raise exception 'הצ''אט נפתח אחרי שבעל הפריט מאשר את הבקשה' using errcode = 'check_violation';
  end if;
  new.body := trim(new.body);
  if v_b.status = 'approved' then
    new.body := public.mask_contacts(new.body);
  end if;
  new.created_at := now();
  return new;
end $$;

revoke execute on function public.prepare_message() from public, anon, authenticated;
