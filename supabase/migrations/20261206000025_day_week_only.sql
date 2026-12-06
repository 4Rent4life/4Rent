-- Listings are priced per day or per week only (user decision 2026-12-06): no more "per weekend"
-- or "per event". Day listings can still have an optional full-week price (week_price_agorot).
-- The enum keeps its old values (Postgres cannot drop enum values); a check keeps them unused.

-- Existing listings (only demo ones used them): a weekend becomes half its price per day,
-- an event becomes the same price per day.
update public.items set price_agorot = ceil(price_agorot / 2.0)::integer, price_unit = 'day', week_price_agorot = null
 where price_unit = 'weekend';
update public.items set price_unit = 'day', week_price_agorot = null where price_unit = 'event';

alter table public.items add constraint items_price_unit_day_or_week check (price_unit in ('day', 'week'));
