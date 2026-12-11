-- 018_form_submission_activity down: form submissions become notes, then the type is removed from the list.
update public.activities set type = 'note' where type = 'form_submission';
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check check (type = any (array['note','call','meeting','email_draft','email_sent','email_reply','email_auto_reply','email_bounce','slack_handoff','signal','feedback','stage_change','task_created','task_done','flex_booking','company_created','contact_created','promoted','merged','sequence_enrolled','sequence_exited']));
