-- The rest of the price is paid directly between the two sides (4Rent never holds
-- it). After the handover each side can mark it on the site: the renter "העברתי",
-- the owner "קיבלתי". The owner's mark is the one that settles it; both are kept
-- as a record if there is a disagreement later.

alter table public.bookings
  add column owner_payment_sent_at timestamptz,       -- renter: "I paid the owner"
  add column owner_payment_received_at timestamptz;   -- owner: "I received it"

create or replace function public.mark_owner_payment(p_booking_id bigint)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings;
  v_title text;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_uid is null or v_uid not in (v_b.owner_id, v_b.renter_id) then
    raise exception 'אין הרשאה להזמנה הזו' using errcode = 'insufficient_privilege';
  end if;
  if v_b.status not in ('picked_up', 'completed') then
    raise exception 'מסמנים את התשלום אחרי ששני הצדדים אישרו את מצב הפריט' using errcode = 'check_violation';
  end if;

  update public.bookings set
    owner_payment_sent_at = case when v_uid = renter_id then coalesce(owner_payment_sent_at, now()) else owner_payment_sent_at end,
    owner_payment_received_at = case when v_uid = owner_id then coalesce(owner_payment_received_at, now()) else owner_payment_received_at end
  where id = p_booking_id
  returning * into v_b;

  select title into v_title from public.items where id = v_b.item_id;
  if v_uid = v_b.renter_id then
    perform public.notify_user(v_b.owner_id, 'booking_update', v_title,
      'השוכר סימן שהעביר לך את התשלום. אם קיבלת, אפשר לאשר בעמוד ההזמנה.', '/bookings/' || p_booking_id || '/pickup');
  else
    perform public.notify_user(v_b.renter_id, 'booking_update', v_title,
      'בעל הפריט אישר שקיבל את התשלום. הכול מוסדר.', '/bookings/' || p_booking_id || '/pickup');
  end if;
  return v_b;
end $$;

revoke execute on function public.mark_owner_payment(bigint) from public, anon;
grant execute on function public.mark_owner_payment(bigint) to authenticated, service_role;
