-- 016_show_calendar: the takeaway plan (PR 5). Additive and reversible.
--
-- companies.incumbent: who produces this account's events today (Cornerstone, WEBB, Encore, in-house, …). Free text;
--   the screens suggest the common values.
-- flagship_events: the recurring shows a target account runs, with when and where they happen. The show calendar
--   derives the outreach windows from them (planning: 6-16 months before the next edition; debrief: 1-6 weeks
--   after the last; hold: the 8 weeks before a show). Nothing is scheduled or sent from a row; a person creates
--   the task or the deal.
-- deals.entry_offer / offer_delivered_at: the low-risk first step that opened the deal (venue AV terms review,
--   last-year show audit, benchmark bid, wedge event, first-show guarantee) and when it was delivered.
-- deals.flagship_event_id: the show a deal is for, so the calendar knows the window is being worked.

alter table public.companies add column if not exists incumbent text;

create table if not exists public.flagship_events (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  name             text not null,
  typical_month    smallint,
  next_date        date,
  venue            text,
  city             text,
  attendance       integer,
  est_budget_tier  text,
  incumbent        text,
  decision_titles  text,
  angle            text,
  status           text not null default 'watch',
  notes            text,
  source           text,
  source_detail    text,
  created_by       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint flagship_events_month_check check (typical_month is null or typical_month between 1 and 12),
  constraint flagship_events_budget_check check (est_budget_tier is null or est_budget_tier in ('under_50k','50k_250k','250k_1m','1m_plus')),
  constraint flagship_events_status_check check (status in ('watch','pursuing','won','skip'))
);
create index if not exists flagship_events_company_idx on public.flagship_events (company_id);
create index if not exists flagship_events_month_idx on public.flagship_events (typical_month);
alter table public.flagship_events enable row level security;
drop policy if exists "authenticated_full_access" on public.flagship_events;
create policy "authenticated_full_access" on public.flagship_events for all to authenticated using (true) with check (true);

alter table public.deals
  add column if not exists entry_offer        text,
  add column if not exists offer_delivered_at date,
  add column if not exists flagship_event_id  uuid;
alter table public.deals drop constraint if exists deals_entry_offer_check;
alter table public.deals add constraint deals_entry_offer_check check (entry_offer is null or entry_offer in ('terms_review','show_audit','benchmark_bid','wedge_event','first_show'));
alter table public.deals drop constraint if exists deals_flagship_event_fkey;
alter table public.deals add constraint deals_flagship_event_fkey foreign key (flagship_event_id) references public.flagship_events(id) on delete set null;
create index if not exists deals_flagship_event_idx on public.deals (flagship_event_id) where flagship_event_id is not null;
