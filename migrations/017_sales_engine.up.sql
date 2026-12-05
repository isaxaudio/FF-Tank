-- 017_sales_engine: AI-drafted window emails and deal credit (PR 6). Additive and reversible.
--
-- outreach_drafts: a draft can now be for a show-calendar window. flagship_event_id + window_edition say which show
--   and which edition it pitches (one open draft per pair), contact_id who it is to (null: nobody named yet), rationale
--   why it was written that way, generated_by what wrote it, dismissed_at when a person set it aside.
-- deals.sourced_by / sourced_by_kind: who brought the deal in (a producer, a partner agency or planner, a client
--   referral, the website, founder outbound), so finder's fees and referral fees can be paid from the record.

alter table public.outreach_drafts
  add column if not exists flagship_event_id uuid,
  add column if not exists window_edition    date,
  add column if not exists contact_id        uuid,
  add column if not exists rationale         text,
  add column if not exists generated_by      text,
  add column if not exists dismissed_at      timestamptz;
alter table public.outreach_drafts drop constraint if exists outreach_drafts_flagship_event_fkey;
alter table public.outreach_drafts add constraint outreach_drafts_flagship_event_fkey foreign key (flagship_event_id) references public.flagship_events(id) on delete cascade;
alter table public.outreach_drafts drop constraint if exists outreach_drafts_contact_fkey;
alter table public.outreach_drafts add constraint outreach_drafts_contact_fkey foreign key (contact_id) references public.contacts(id) on delete set null;
create unique index if not exists outreach_drafts_window_uniq on public.outreach_drafts (flagship_event_id, window_edition) where flagship_event_id is not null and status = 'draft' and dismissed_at is null;

alter table public.deals
  add column if not exists sourced_by      text,
  add column if not exists sourced_by_kind text;
alter table public.deals drop constraint if exists deals_sourced_by_kind_check;
alter table public.deals add constraint deals_sourced_by_kind_check check (sourced_by_kind is null or sourced_by_kind in ('producer','partner','client_referral','website','outbound','other'));
