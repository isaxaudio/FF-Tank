-- 018_form_submission_activity: website form submissions are an activity type (PR 6, lib/server/webform.cjs).
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check check (type = any (array['note','call','meeting','email_draft','email_sent','email_reply','email_auto_reply','email_bounce','slack_handoff','signal','feedback','stage_change','task_created','task_done','flex_booking','company_created','contact_created','promoted','merged','sequence_enrolled','sequence_exited','form_submission']));
