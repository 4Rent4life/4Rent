-- In a listing's title and description a phone number, a long number or an email is deleted
-- (migration 27 replaced it with a "[...הוסתר]" note). The chat still uses mask_contacts().
create or replace function public.strip_contacts(p_text text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(coalesce(p_text, ''), '(\+?972|0)[\s.-]*5\d([\s.-]*\d){7}', '', 'g'),
               '\d([\s.-]*\d){8,}', '', 'g'),
             '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '', 'g'),
           '[ \t]{2,}', ' ', 'g'));
$$;

create or replace function public.mask_item_text()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.title := public.strip_contacts(new.title);
  new.description := case when new.description is null then null else public.strip_contacts(new.description) end;
  return new;
end $$;

-- listings already saved with the old notes
update public.items set title = btrim(regexp_replace(title, '\[(מספר טלפון|מספר|מייל) הוסתר\]', '', 'g'))
  where title ~ '\[(מספר טלפון|מספר|מייל) הוסתר\]';
update public.items set description = btrim(regexp_replace(description, '\[(מספר טלפון|מספר|מייל) הוסתר\]', '', 'g'))
  where description ~ '\[(מספר טלפון|מספר|מייל) הוסתר\]';

revoke execute on function public.strip_contacts(text) from public, anon, authenticated;
