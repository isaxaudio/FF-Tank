-- 017_sales_engine down: drops the window-draft and deal-credit columns. Drafts and deals keep their rows.
alter table public.deals drop constraint if exists deals_sourced_by_kind_check;
alter table public.deals drop column if exists sourced_by_kind, drop column if exists sourced_by;
drop index if exists public.outreach_drafts_window_uniq;
alter table public.outreach_drafts drop constraint if exists outreach_drafts_contact_fkey;
alter table public.outreach_drafts drop constraint if exists outreach_drafts_flagship_event_fkey;
alter table public.outreach_drafts drop column if exists dismissed_at, drop column if exists generated_by, drop column if exists rationale,
  drop column if exists contact_id, drop column if exists window_edition, drop column if exists flagship_event_id;
