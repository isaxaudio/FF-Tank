-- 016_show_calendar down: drops the takeaway-plan columns and table. Flagship events are lost; deals keep their rows.
drop index if exists public.deals_flagship_event_idx;
alter table public.deals drop constraint if exists deals_flagship_event_fkey;
alter table public.deals drop constraint if exists deals_entry_offer_check;
alter table public.deals drop column if exists flagship_event_id, drop column if exists offer_delivered_at, drop column if exists entry_offer;
drop table if exists public.flagship_events;
alter table public.companies drop column if exists incumbent;
