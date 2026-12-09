-- A user's city (profiles.city_id) is saved from their listings: sign-up does not
-- ask for a city, so the first time someone publishes a listing (or moves it to
-- another city) and has no city yet, the listing's city becomes theirs.
-- Existing users get the city of their latest listing now.
-- (The city of a listing is already public, so nothing private is exposed.)

create or replace function public.profile_city_from_item()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set city_id = new.city_id
  where id = new.owner_id and city_id is null;
  return null;
end $$;

create trigger items_profile_city after insert or update of city_id on public.items
  for each row execute function public.profile_city_from_item();

revoke execute on function public.profile_city_from_item() from public, anon, authenticated;

-- backfill: latest listing's city for everyone who has none yet
update public.profiles p set city_id = (
  select i.city_id from public.items i where i.owner_id = p.id order by i.created_at desc limit 1)
where p.city_id is null and exists (select 1 from public.items i where i.owner_id = p.id);
