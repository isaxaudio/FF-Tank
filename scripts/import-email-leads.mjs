// scripts/import-email-leads.mjs — inquiries that arrived by email at hello@ (not through the website form) into
// FF Tank as deals, so a lead that only ever lived in an inbox has an owner, a stage and a next step.
// Dry run by default; `--apply` writes. Run from the repo root (reads .env.local / .env):
//   node scripts/import-email-leads.mjs --leads <email-leads.json> [--apply] [--sync-status]
//   node scripts/import-email-leads.mjs --undo --apply     (removes what this importer created and nothing else)
//
// The leads file is a reviewed list, one entry per Gmail thread: { leads: [{ thread_id, received, from_name,
// from_email, organization, subject, summary, event_date, location, budget, kind, replied, replied_by,
// first_reply_at, outcome_note, confidence, stage?, lost_reason?, owner?, keep?, skip? }] }. It holds contact details, so it lives
// in .claude/imports/ (gitignored), never in the repo.
//
// One thread becomes: a company and a contact (same matching as the website importer), a deal (source "email",
// sourced_by "Email to hello@", source_detail "gmail:<thread id>"), its first deal_stage_history row and an inbound
// note activity (source "gmail-inbox", external_id = the thread id). A rerun creates only what is missing.
//
// The thread sets the stage:
//   nobody at Fat Fish replied → prospect, with the next action "Reply to email inquiry" due the day it arrived, so
//                                it shows as overdue on Today. One whose event date has passed (or, with no date,
//                                that is over 60 days old) is closed as lost, "Outcome not recorded"
//   someone replied            → contacted
//   `stage` / `lost_reason` in the file win, for threads that show how it ended
// On a rerun a deal's stage follows the file only while nobody has changed the stage in FF Tank (`--sync-status`), so
// a prospect becomes contacted once the sweep (scripts/sweep-leads.mjs) sees a reply go out.
// Skipped: entries marked `skip`, low-confidence entries nobody has confirmed (`keep: true` confirms one), staff
// addresses, and a sender whose website-form deal was created within three weeks of the email (same lead, already
// tracked). Marketing consent is never granted by an inquiry: new contacts are marketing_status "unknown".
import fs from 'node:fs';
import path from 'node:path';
import { rest, enc, party, STAFF, SKIP_DOMAINS, LEAD_STATUS } from './import-web-leads.mjs';

const arg = n => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };
const flag = n => process.argv.includes(`--${n}`);
const APPLY = flag('apply'), UNDO = flag('undo'), SYNC = flag('sync-status');
const ACTOR = 'gmail-import';
const SOURCE = 'email';
const DETAIL = 'Email to hello@';
const STAGES = new Set(['prospect', 'contacted', 'qualified', 'proposal', 'negotiation', 'booked', 'lost']);
const OWNERS = new Set(Object.values(STAFF));

export function planEmail(lead, today = new Date().toISOString().slice(0, 10)) {
  const email = String(lead.from_email || '').trim().toLowerCase();
  if (lead.skip) return { skip: typeof lead.skip === 'string' ? lead.skip : 'marked skip' };
  if (!lead.thread_id) return { skip: 'no thread id' };
  if (!/@/.test(email)) return { skip: 'no email' };
  if (SKIP_DOMAINS.has(email.split('@')[1])) return { skip: 'staff or test address' };
  if (lead.confidence === 'low' && !lead.keep) return { skip: 'low confidence, not confirmed' };
  const received = String(lead.received || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(received)) return { skip: 'no received date' };
  if (lead.stage && !STAGES.has(lead.stage)) return { skip: `unknown stage ${lead.stage}` };
  let stage = lead.replied ? 'contacted' : 'prospect'; let lost_reason = null; let note = null;
  if (stage === 'prospect' && !lead.stage) {
    const age = Math.round((Date.parse(today) - Date.parse(received)) / 864e5);
    if (lead.event_date ? lead.event_date < today : age > 60) { stage = 'lost'; lost_reason = 'Outcome not recorded'; note = lead.event_date ? 'No reply is visible in the hello@ thread and the event date has passed.' : 'No reply is visible in the hello@ thread and the email is over 60 days old.'; }
  }
  if (lead.stage) { stage = lead.stage; lost_reason = stage === 'lost' ? (lead.lost_reason || 'Outcome not recorded') : null; }
  return { stage, lost_reason, note, email, received };
}
// "RE: Fwd: Quote request" → "Quote request"; a deal is named for who is asking and what the subject says.
export function dealName(lead) {
  const who = String(lead.organization || lead.from_name || lead.from_email || '').trim();
  const subject = String(lead.subject || '').replace(/^(\s*(re|fwd?|fw)\s*:\s*)+/i, '').trim();
  const generic = !subject || /^(inquiry|hello|hi|question|quote|request|contact|info(rmation)?)$/i.test(subject);
  return (generic ? `${who} email inquiry` : `${who}: ${subject}`).slice(0, 180);
}

async function undo() {
  const deals = await rest('GET', `deals?source_detail=like.gmail:*&created_by=eq.${ACTOR}&select=id`);
  const contacts = await rest('GET', `contacts?source=eq.${SOURCE}&source_detail=eq.${enc(DETAIL)}&select=id`);
  const companies = await rest('GET', `companies?source=eq.${SOURCE}&source_detail=eq.${enc(DETAIL)}&select=id`);
  console.log(`${APPLY ? 'Removing' : 'Would remove'}: ${deals.length} deals and their activities, up to ${contacts.length} contacts and ${companies.length} companies this importer created (only those with nothing else attached).`);
  if (!APPLY) return;
  for (const d of deals) { await rest('DELETE', `activities?deal_id=eq.${d.id}`, null, 'return=minimal'); await rest('DELETE', `deal_stage_history?deal_id=eq.${d.id}`, null, 'return=minimal'); await rest('DELETE', `deals?id=eq.${d.id}`, null, 'return=minimal'); }
  let c = 0, k = 0;
  for (const x of contacts) { const used = await rest('GET', `activities?contact_id=eq.${x.id}&select=id&limit=1`); const d = await rest('GET', `deals?primary_contact_id=eq.${x.id}&select=id&limit=1`); if (!used.length && !d.length) { await rest('DELETE', `contacts?id=eq.${x.id}`, null, 'return=minimal'); c++; } }
  for (const x of companies) { const d = await rest('GET', `deals?company_id=eq.${x.id}&select=id&limit=1`); const p = await rest('GET', `contacts?company_id=eq.${x.id}&select=id&limit=1`); if (!d.length && !p.length) { await rest('DELETE', `companies?id=eq.${x.id}`, null, 'return=minimal'); k++; } }
  console.log(`Removed ${deals.length} deals, ${c} contacts, ${k} companies.`);
}

async function main() {
  if (UNDO) return undo();
  const file = arg('leads'); if (!file) { console.error('Give --leads <email-leads.json>.'); process.exit(1); }
  const leads = JSON.parse(fs.readFileSync(file, 'utf8')).leads || [];
  leads.sort((a, b) => String(a.received).localeCompare(String(b.received)));

  const report = { read: leads.length, skipped: {}, created: 0, existing: 0, stage_synced: 0, stage_differs: [], by_stage: {}, companies_created: 0, contacts_created: 0, open_unanswered: [] };
  const skip = why => { report.skipped[why] = (report.skipped[why] || 0) + 1; };
  for (const lead of leads) {
    const p = planEmail(lead);
    if (p.skip) { skip(p.skip); continue; }
    const existing = (await rest('GET', `deals?source_detail=eq.${enc(`gmail:${lead.thread_id}`)}&select=id,stage,name&limit=1`))[0];
    if (existing) {
      report.existing++; report.by_stage[p.stage] = (report.by_stage[p.stage] || 0) + 1;
      if (existing.stage !== p.stage) {
        const touched = (await rest('GET', `deal_stage_history?deal_id=eq.${existing.id}&changed_by=neq.${ACTOR}&select=id&limit=1`)).length > 0;
        if (SYNC && !touched) {
          if (APPLY) {
            const closed = p.stage === 'booked' || p.stage === 'lost';
            await rest('PATCH', `deals?id=eq.${existing.id}`, { stage: p.stage, lost_reason: p.lost_reason, closed_at: closed ? new Date().toISOString() : null, updated_at: new Date().toISOString(), ...(lead.first_reply_at ? { last_touch_at: lead.first_reply_at } : {}), ...(p.stage !== 'prospect' ? { next_action: null, next_action_due: null } : {}) }, 'return=minimal');
            await rest('POST', 'deal_stage_history', { deal_id: existing.id, from_stage: existing.stage, to_stage: p.stage, changed_by: ACTOR, note: p.note || (lead.replied ? `Reply seen in the hello@ thread${lead.replied_by ? ` from ${lead.replied_by}` : ''}` : 'Updated from the reviewed leads file') }, 'return=minimal');
          }
          report.stage_synced++;
        } else report.stage_differs.push(`${existing.name}: FF Tank ${existing.stage}, thread says ${p.stage}${touched ? ' [changed by a person in FF Tank, left alone]' : ''}`);
      }
      if (p.stage === 'prospect') report.open_unanswered.push(`${p.received}  ${lead.organization || lead.from_name || 'unnamed'}${lead.event_date ? `  (event ${lead.event_date})` : ''}`);
      continue;
    }
    // The same person often fills the form and emails too; the form's deal already tracks that lead.
    const known = (await rest('GET', `contacts?email=eq.${enc(p.email)}&merged_into_id=is.null&select=id&limit=1`))[0];
    if (known) {
      const theirs = await rest('GET', `deals?primary_contact_id=eq.${known.id}&source_detail=not.like.gmail:*&select=id,created_at`);
      if (theirs.some(d => Math.abs(Date.parse(d.created_at) - Date.parse(lead.received)) < 21 * 864e5)) { skip('already tracked from the website form'); continue; }
    }
    report.by_stage[p.stage] = (report.by_stage[p.stage] || 0) + 1;
    const who = lead.organization || lead.from_name || 'unnamed';
    if (p.stage === 'prospect') report.open_unanswered.push(`${p.received}  ${who}${lead.event_date ? `  (event ${lead.event_date})` : ''}`);
    report.created++;
    if (!APPLY) continue;

    const owner = [lead.owner, lead.replied_by].map(x => String(x || '').toLowerCase()).find(x => OWNERS.has(x)) || null;   // `owner` in the file wins over whoever replied first
    const { co, ct } = await party({ company: lead.organization || null, email: p.email, name: lead.from_name || null, phone: null, owner, source: SOURCE, source_detail: DETAIL, lead_status: LEAD_STATUS[p.stage] || 'connected' }, report);
    const closed = p.stage === 'booked' || p.stage === 'lost';
    const lastTouch = lead.first_reply_at || lead.received;
    const notes = [lead.summary, lead.budget ? `Budget: ${lead.budget}` : null, lead.outcome_note || null, p.note, lead.replied ? `First reply ${String(lead.first_reply_at || '').slice(0, 10)}${lead.replied_by ? ` by ${lead.replied_by}` : ''}.` : 'No reply visible in the hello@ thread at import.'].filter(Boolean).join('\n\n');
    const deal = (await rest('POST', 'deals', {
      company_id: co.id, primary_contact_id: ct.id, name: dealName(lead), stage: p.stage, owner: owner || co.owner || null, expected_event_date: lead.event_date || null, city: lead.location || null,
      source: SOURCE, source_detail: `gmail:${lead.thread_id}`, sourced_by_kind: lead.kind === 'agency_partner' ? 'partner' : 'other', sourced_by: lead.kind === 'agency_partner' ? (lead.organization || DETAIL) : DETAIL,
      deal_type: lead.kind === 'existing_client' || co.lifecycle_stage === 'customer' ? 'repeat' : 'new', notes, lost_reason: p.lost_reason, created_by: ACTOR, created_at: lead.received, closed_at: closed ? lastTouch : null, last_touch_at: lastTouch,
      next_action: p.stage === 'prospect' ? 'Reply to email inquiry' : null, next_action_due: p.stage === 'prospect' ? p.received : null,
    }))[0];
    await rest('POST', 'deal_stage_history', { deal_id: deal.id, from_stage: null, to_stage: p.stage, changed_by: ACTOR, note: `Imported from the hello@ inbox: ${lead.replied ? 'replied' : 'no reply yet'}` }, 'return=minimal');
    const lines = [lead.from_name && `From: ${lead.from_name}`, `Email: ${p.email}`, lead.organization && `Company: ${lead.organization}`, lead.event_date && `Date: ${lead.event_date}`, lead.location && `Location: ${lead.location}`, lead.summary && `\n${lead.summary}`].filter(Boolean);
    await rest('POST', 'activities', { type: 'note', source: 'gmail-inbox', external_id: String(lead.thread_id), direction: 'in', occurred_at: lead.received, contact_id: ct.id, company_id: co.id, deal_id: deal.id, subject: `Email to hello@: ${String(lead.subject || '').slice(0, 140)}`, body: lines.join('\n'), actor: ACTOR, metadata: { kind: 'inquiry', channel: 'email', gmail_thread: String(lead.thread_id), lead_kind: lead.kind || null, replied: !!lead.replied } }, 'return=minimal');
  }

  console.log(`\n${APPLY ? 'APPLIED' : 'DRY RUN (nothing written; add --apply)'}`);
  console.log(`Email leads read: ${report.read}`);
  console.log(`Deals ${APPLY ? 'created' : 'to create'}: ${report.created}; already in FF Tank: ${report.existing}${APPLY ? `; companies created: ${report.companies_created}; contacts created: ${report.contacts_created}` : ''}`);
  console.log('By stage:', report.by_stage);
  console.log('Skipped:', report.skipped);
  if (report.stage_synced) console.log(`Stages ${APPLY ? 'updated' : 'to update'} from the threads: ${report.stage_synced}`);
  if (report.stage_differs.length) console.log(`Stage differs (not changed${SYNC ? '' : '; add --sync-status'}):\n  ` + report.stage_differs.join('\n  '));
  console.log(`\nNo reply visible yet (${report.open_unanswered.length}):\n  ` + (report.open_unanswered.join('\n  ') || 'none'));
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch(e => { console.error(e.message); process.exit(1); });
