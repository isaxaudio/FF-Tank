// scripts/import-web-leads.mjs — website form leads from the Monday board "FF CL Leads (Web/Warm)" (5639277998)
// into FF Tank as deals, so every inbound lead has an owner, a stage and a next step in one place.
// Dry run by default; `--apply` writes. Run from the repo root (reads .env.local / .env):
//   node scripts/import-web-leads.mjs --items <monday-items.json> [--grades <grades.json>] [--since 2025-09-27] [--apply] [--sync-status]
//   node scripts/import-web-leads.mjs --apply            (fetches the board itself when MONDAY_API_TOKEN is set)
//   node scripts/import-web-leads.mjs --undo --apply     (removes what this importer created and nothing else)
//
// One Monday item becomes: a company (matched by name, then by work-email domain, else created), a contact (one per
// email; an existing one only gets blanks filled), a deal (source "website", sourced_by_kind "website",
// source_detail "monday:<item id>"), its first deal_stage_history row and a form_submission activity
// (source "monday", external_id = the item id). A rerun creates only what is missing.
//
// The team's Monday status sets the stage:
//   (blank) → prospect, with the next action "Reply to website inquiry" due the day it arrived, so an unanswered
//             lead shows as overdue on Today until someone takes it. A blank lead whose event date has passed (or,
//             with no event date, that is over 60 days old) is closed as lost with the reason "Outcome not recorded"
//             so Today only carries leads that can still be won
//   Email Sent, No Response → contacted     In Progress → qualified     Confirmed Show → booked
//   Lost, Gone Dark, Wasn't Worth it, Event Cancelled → lost (the status is kept as the lost reason)
//   Spam → not imported
// On a rerun a deal's stage follows Monday only while nobody has changed the stage in FF Tank (`--sync-status`).
// Skipped: Spam, bulk "(copy)" rows (older leads duplicated on 2026-06-18; Monday reset their date, so the day they
// arrived is unknown), staff and test addresses, rows with no email, and blank-status rows the grades file marks as
// spam, scam, test, duplicate or job seeker. An ungraded blank-status row that reads like a vendor pitch (cleaning
// bids, Wikipedia pages, contact lists, SEO offers) is skipped too; everything else comes in for a person to judge.
// Schedule: scripts/sweep-leads.mjs runs this three times a day with a fresh copy of the board (through Claude Code's
// Monday connector, or Monday's API when MONDAY_API_TOKEN, a personal API token from Monday → Developers, is in
// .env.local on the Mac mini). Marketing consent is never granted by a form: new contacts are marketing_status
// "unknown".
import fs from 'node:fs';
import path from 'node:path';

for (const f of ['.env.local', '.env']) {
  const p = path.join(process.cwd(), f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };
const flag = n => process.argv.includes(`--${n}`);
const APPLY = flag('apply'), UNDO = flag('undo'), SYNC = flag('sync-status');
const SINCE = arg('since') || '2025-09-27';
export const BOARD = 5639277998;
const ACTOR = 'monday-import';
const SOURCE = 'website';

export const STAFF = {                                             // Monday people → FF Tank owner (sign-in email)
  'chase cook': 'chase@fatfishmedia.com', 'bubba palmer': 'bubba@fatfishmedia.com', 'taylor miles': 'taylor@fatfishmedia.com',
  'isaac gonzalez': 'isaac@fatfishmedia.com', 'richard payson': 'richard@fatfishmedia.com', 'cynthia wainscott': 'cynthia@fatfishmedia.com',
  'benjamin bielefeld': 'ben@fatfishmedia.com', 'ben bielefeld': 'ben@fatfishmedia.com', 'pete bordass': 'pete@fatfishmedia.com',
};
export const SKIP_DOMAINS = new Set(['fatfishmedia.com', 'clearlampav.com', 'test.com', 'example.com']);
const FREE_MAIL = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'live.com', 'msn.com', 'comcast.net', 'proton.me', 'protonmail.com']);
const NOT_LEADS = new Set(['spam', 'scam_suspect', 'test_or_junk', 'duplicate', 'job_seeker']);
const STAGE = { '': 'prospect', 'Email Sent': 'contacted', 'No Response': 'contacted', 'In Progress': 'qualified', 'Confirmed Show': 'booked', 'Lost': 'lost', 'Gone Dark': 'lost', "Wasn't Worth it": 'lost', 'Event Cancelled': 'lost' };
export const LEAD_STATUS = { prospect: 'new', contacted: 'attempted', qualified: 'connected', booked: 'connected', lost: 'attempted' };
// Pitches that reach the form untouched by reCAPTCHA. Only used on rows nobody has given a status, and only for
// wording a real inquiry would not use; anything else waits for a person.
export const SOLICITATION = /complimentary cleaning|cleaning (bid|quote)|janitorial|wikipedia|page on one of the most revered|(sourced|verified|newly sourced) [\d,]+ .*contacts|b2b (data|lead)|contact (list|database)|attendee list|seo (services|audit)|improve your website and leads|boost your ranking|suggestions for your website|animated (explainer )?videos? that/i;
const BRAND = { FF: 'Fat Fish contact form', CL: 'Clear Lamp contact form' };

// ---- Supabase (PostgREST with the service key) -------------------------------------------------------------------
const base = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''); const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const enc = encodeURIComponent;
export async function rest(method, p, body, prefer = 'return=representation') {
  if (!base || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed (.env.local or .env)');
  const r = await fetch(`${base}/rest/v1/${p}`, { method, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Error(`${method} ${p.split('?')[0]} ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

// ---- Monday items: from a file, or from the API when a token is set ---------------------------------------------
export const COLS = ['dropdown', 'people8', 'status2', 'date', 'timeline', 'text99', 'dropdown5', 'long_text', 'location0', 'text1', 'text3', 'email', 'phone_number'];
export async function fetchBoard(token) {
  const items = []; let cursor = null;
  const fields = `id name created_at updated_at group { title } column_values(ids: ${JSON.stringify(COLS)}) { id text }`;
  do {
    const query = cursor ? `query { next_items_page(limit: 200, cursor: "${cursor}") { cursor items { ${fields} } } }` : `query { boards(ids: [${BOARD}]) { items_page(limit: 200) { cursor items { ${fields} } } } }`;
    const r = await fetch('https://api.monday.com/v2', { method: 'POST', headers: { Authorization: token, 'Content-Type': 'application/json', 'API-Version': '2024-10' }, body: JSON.stringify({ query }) });
    const j = await r.json(); if (j.errors) throw new Error(`monday: ${JSON.stringify(j.errors).slice(0, 200)}`);
    const page = cursor ? j.data.next_items_page : j.data.boards[0].items_page;
    items.push(...page.items); cursor = page.cursor;
  } while (cursor);
  return items;
}
// Both shapes (the API's column_values array, an export's column_values object) become one flat row.
export function normalize(it) {
  const cv = Array.isArray(it.column_values) ? Object.fromEntries(it.column_values.map(c => [c.id, c.text])) : (it.column_values || {});
  const v = k => { const x = cv[k]; return x == null ? '' : String(x).trim(); };
  const [from, to] = v('timeline').split(' - ').map(s => s.trim());
  const email = (v('email').split(/[\s,]+/).find(x => /@/.test(x)) || '').toLowerCase();
  return {
    id: String(it.id), name: String(it.name || '').trim(), created_at: it.created_at, updated_at: it.updated_at || it.created_at, group: it.group?.title || '',
    brand: v('dropdown'), people: v('people8').split(',').map(s => s.trim()).filter(Boolean), status: v('status2'),
    submitted: v('date') || String(it.created_at).slice(0, 10), event_from: /^\d{4}-\d{2}-\d{2}$/.test(from || '') ? from : null, event_to: /^\d{4}-\d{2}-\d{2}$/.test(to || '') ? to : null,
    event_name: v('text99'), event_type: v('dropdown5'), description: v('long_text'), location: v('location0'), quote: v('text1'), client_name: v('text3'), email, phone: v('phone_number'),
    copy: /\(copy\)/i.test(it.name || ''),
  };
}
const norm = s => String(s || '').toLowerCase().replace(/\(copy\)/g, '').replace(/[^a-z0-9]/g, '');
const cleanName = s => String(s || '').replace(/\s*\(copy\)/gi, '').trim();
const noCompany = n => !n || /^incoming form answer$/i.test(n) || /@/.test(n) || /^(company|mine|n\/?a|none|self|personal|-)$/i.test(n);
const workDomain = email => { const d = String(email || '').split('@')[1]; return d && !FREE_MAIL.has(d) ? d : null; };
// "Delta Center, South Temple, Salt Lake City, UT, USA" → venue "Delta Center", city "Salt Lake City, UT"
export function place(loc) {
  const p = String(loc || '').split(',').map(s => s.trim()).filter(Boolean);
  if (p.length >= 4) return { venue: /^\d/.test(p[0]) ? null : p[0], city: `${p[p.length - 3]}, ${p[p.length - 2].replace(/\s*\d{5}.*/, '')}` };
  if (p.length === 3) return { venue: null, city: `${p[0]}, ${p[1].replace(/\s*\d{5}.*/, '')}` };
  return { venue: null, city: p.slice(0, 2).join(', ') || null };
}
export function plan(row, grade, override, today = new Date().toISOString().slice(0, 10)) {
  if (row.status === 'Spam') return { skip: 'spam' };
  if (row.copy) return { skip: 'bulk copy of an older lead' };
  if (!row.email) return { skip: 'no email' };
  if (SKIP_DOMAINS.has(row.email.split('@')[1])) return { skip: 'staff or test address' };
  if (!row.status && grade && NOT_LEADS.has(grade.type)) return { skip: `graded ${grade.type}` };
  if (!row.status && !grade && SOLICITATION.test(row.description)) return { skip: 'looks like a solicitation' };
  if (!row.status && /^old\/spam$/i.test(row.group) && !(grade && grade.type === 'genuine')) return { skip: 'left in the spam group' };
  if (!row.status && !row.description && !row.event_name && noCompany(cleanName(row.name))) return { skip: 'empty entry' };
  let stage = STAGE[row.status]; if (!stage) return { skip: `unknown status ${row.status}` };
  let lost_reason = stage === 'lost' ? row.status : null; let note = null;
  if (stage === 'prospect' && !override) {
    const age = Math.round((Date.parse(today) - Date.parse(row.submitted)) / 864e5);
    if (row.event_from ? row.event_from < today : age > 60) { stage = 'lost'; lost_reason = 'Outcome not recorded'; note = row.event_from ? 'No status was ever set in Monday and the event date has passed.' : 'No status was ever set in Monday and the lead is over 60 days old.'; }
  }
  if (override) { stage = override.stage || stage; lost_reason = override.lost_reason || (stage === 'lost' ? lost_reason : null); note = override.note || null; }
  return { stage, lost_reason, note };
}

// ---- company and contact for a lead (shared with scripts/import-email-leads.mjs) ---------------------------------
// Company: by name, then by work-email domain, else created. Contact: one per email; an existing one only gets
// blanks filled.
export async function party({ company, email, name, phone, owner, source, source_detail, lead_status }, report) {
  const domain = workDomain(email); let co = null;
  if (company) co = (await rest('GET', `companies?name=ilike.${enc(company.replace(/[%*,()]/g, ' ').trim())}&merged_into_id=is.null&select=id,name,owner,lifecycle_stage&limit=1`))[0] || null;
  if (!co && domain) co = (await rest('GET', `companies?domain=eq.${enc(domain)}&merged_into_id=is.null&select=id,name,owner,lifecycle_stage&limit=1`))[0] || null;
  if (!co) { co = (await rest('POST', 'companies', { name: company || name || email, domain, kind: 'prospect', lifecycle_stage: 'prospect', source, source_detail, owner }))[0]; report.companies_created++; }
  let ct = (await rest('GET', `contacts?email=eq.${enc(email)}&merged_into_id=is.null&select=id,name,phone,company_id,owner&limit=1`))[0] || null;
  if (ct) {
    const fill = {}; if (!ct.name && name) fill.name = name; if (!ct.phone && phone) fill.phone = phone; if (!ct.company_id) fill.company_id = co.id;
    if (Object.keys(fill).length) await rest('PATCH', `contacts?id=eq.${ct.id}`, { ...fill, updated_at: new Date().toISOString() }, 'return=minimal');
  } else {
    ct = (await rest('POST', 'contacts', { name: name || null, email, phone: phone || null, company_id: co.id, source, source_detail, lifecycle_stage: 'prospect', lead_status, marketing_status: 'unknown', owner }))[0]; report.contacts_created++;
  }
  return { co, ct };
}

// ---- undo ---------------------------------------------------------------------------------------------------------
async function undo() {
  const deals = await rest('GET', `deals?source_detail=like.monday:*&created_by=eq.${ACTOR}&select=id,name`);
  const contacts = await rest('GET', `contacts?source=eq.${SOURCE}&source_detail=like.*contact form*&select=id`);
  const companies = await rest('GET', `companies?source=eq.${SOURCE}&source_detail=like.*contact form*&select=id`);
  const acts = await rest('GET', `activities?source=eq.monday&type=eq.form_submission&select=id`);
  console.log(`${APPLY ? 'Removing' : 'Would remove'}: ${deals.length} deals, ${acts.length} form activities, up to ${contacts.length} contacts and ${companies.length} companies this importer created (only those with nothing else attached).`);
  if (!APPLY) return;
  for (const d of deals) { await rest('DELETE', `activities?deal_id=eq.${d.id}`, null, 'return=minimal'); await rest('DELETE', `deal_stage_history?deal_id=eq.${d.id}`, null, 'return=minimal'); await rest('DELETE', `deals?id=eq.${d.id}`, null, 'return=minimal'); }
  await rest('DELETE', `activities?source=eq.monday&type=eq.form_submission`, null, 'return=minimal');
  let c = 0, k = 0;
  for (const x of contacts) { const used = await rest('GET', `activities?contact_id=eq.${x.id}&select=id&limit=1`); const d = await rest('GET', `deals?primary_contact_id=eq.${x.id}&select=id&limit=1`); if (!used.length && !d.length) { await rest('DELETE', `contacts?id=eq.${x.id}`, null, 'return=minimal'); c++; } }
  for (const x of companies) { const d = await rest('GET', `deals?company_id=eq.${x.id}&select=id&limit=1`); const p = await rest('GET', `contacts?company_id=eq.${x.id}&select=id&limit=1`); if (!d.length && !p.length) { await rest('DELETE', `companies?id=eq.${x.id}`, null, 'return=minimal'); k++; } }
  console.log(`Removed ${deals.length} deals, ${c} contacts, ${k} companies.`);
}

// ---- main ---------------------------------------------------------------------------------------------------------
async function main() {
  if (UNDO) return undo();
  const itemsFile = arg('items'); const token = process.env.MONDAY_API_TOKEN;
  let raw;
  if (itemsFile) { const j = JSON.parse(fs.readFileSync(itemsFile, 'utf8')); raw = j.items || j; }
  else if (token) raw = await fetchBoard(token);
  else { console.error('Give --items <file>, or set MONDAY_API_TOKEN to read the board directly.'); process.exit(1); }
  const gradesFile = arg('grades'); const G = gradesFile ? JSON.parse(fs.readFileSync(gradesFile, 'utf8')) : { grades: {}, overrides: {} };

  const rows = raw.map(normalize).filter(r => r.submitted >= SINCE);
  rows.sort((a, b) => a.submitted.localeCompare(b.submitted));

  const report = { read: raw.length, in_range: rows.length, skipped: {}, created: 0, existing: 0, stage_synced: 0, stage_differs: [], by_stage: {}, companies_created: 0, contacts_created: 0, open_unanswered: [] };
  for (const row of rows) {
    const grade = G.grades?.[row.id]; const p = plan(row, grade, G.overrides?.[row.id]);
    if (p.skip) { report.skipped[p.skip] = (report.skipped[p.skip] || 0) + 1; continue; }
    report.by_stage[p.stage] = (report.by_stage[p.stage] || 0) + 1;
    const owner = row.people.map(n => STAFF[n.toLowerCase()]).find(Boolean) || null;
    const company = noCompany(cleanName(row.name)) ? null : cleanName(row.name);
    const dealName = row.event_name && row.event_name !== '-' ? (company && !norm(row.event_name).includes(norm(company).slice(0, 8)) ? `${company}: ${row.event_name}` : row.event_name) : `${company || row.client_name || row.email} inquiry`;
    if (p.stage === 'prospect') report.open_unanswered.push(`${row.submitted}  ${company || row.client_name || 'unnamed'}${row.event_from ? `  (event ${row.event_from})` : ''}`);

    const existing = (await rest('GET', `deals?source_detail=eq.${enc(`monday:${row.id}`)}&select=id,stage,name&limit=1`))[0];
    if (existing) {
      report.existing++;
      if (existing.stage !== p.stage) {
        const touched = (await rest('GET', `deal_stage_history?deal_id=eq.${existing.id}&changed_by=neq.${ACTOR}&select=id&limit=1`)).length > 0;
        if (SYNC && !touched) {
          if (APPLY) {
            const closed = p.stage === 'booked' || p.stage === 'lost';
            await rest('PATCH', `deals?id=eq.${existing.id}`, { stage: p.stage, lost_reason: p.lost_reason, closed_at: closed ? row.updated_at : null, updated_at: new Date().toISOString(), ...(p.stage !== 'prospect' ? { next_action: null, next_action_due: null } : {}) }, 'return=minimal');
            await rest('POST', 'deal_stage_history', { deal_id: existing.id, from_stage: existing.stage, to_stage: p.stage, changed_by: ACTOR, note: p.note || `Monday status: ${row.status || 'blank'}` }, 'return=minimal');
          }
          report.stage_synced++;
        } else report.stage_differs.push(`${existing.name}: FF Tank ${existing.stage}, Monday ${row.status || 'blank'} (${p.stage})${touched ? ' [changed by a person in FF Tank, left alone]' : ''}`);
      }
      continue;
    }
    report.created++;
    if (!APPLY) continue;

    const { co, ct } = await party({ company, email: row.email, name: row.client_name, phone: row.phone, owner, source: SOURCE, source_detail: BRAND[row.brand] || 'Website contact form', lead_status: LEAD_STATUS[p.stage] }, report);

    const { venue, city } = place(row.location); const closed = p.stage === 'booked' || p.stage === 'lost';
    const submittedAt = row.created_at;
    const notes = [row.description, grade?.fit && grade.fit !== 'X' ? `Fit grade ${grade.fit} (${grade.segment.replace(/_/g, ' ')}), graded ${G.graded_on || ''}.`.trim() : null, p.note, row.quote ? `Quote ${row.quote}` : null, `Monday status at import: ${row.status || 'blank'}.`].filter(Boolean).join('\n\n');
    const deal = (await rest('POST', 'deals', {
      company_id: co.id, primary_contact_id: ct.id, name: dealName.slice(0, 180), stage: p.stage, owner: owner || co.owner || null, expected_event_date: row.event_from, venue, city,
      event_type: row.event_type ? row.event_type.replace(/^\d+\.\s*/, '').split(',')[0].trim() : null, source: SOURCE, source_detail: `monday:${row.id}`, sourced_by_kind: 'website', sourced_by: BRAND[row.brand] || null,
      deal_type: co.lifecycle_stage === 'customer' ? 'repeat' : 'new', notes, lost_reason: p.lost_reason, created_by: ACTOR, created_at: submittedAt, closed_at: closed ? row.updated_at : null, last_touch_at: row.updated_at,
      next_action: p.stage === 'prospect' ? 'Reply to website inquiry' : null, next_action_due: p.stage === 'prospect' ? row.submitted : null,
    }))[0];
    await rest('POST', 'deal_stage_history', { deal_id: deal.id, from_stage: null, to_stage: p.stage, changed_by: ACTOR, note: `Imported from Monday: ${row.status || 'no status yet'}` }, 'return=minimal');
    const lines = [row.client_name && `Name: ${row.client_name}`, `Email: ${row.email}`, row.phone && `Phone: ${row.phone}`, company && `Company: ${company}`, row.event_name && `Event: ${row.event_name}`, row.event_from && `Dates: ${row.event_from}${row.event_to && row.event_to !== row.event_from ? ` to ${row.event_to}` : ''}`, row.location && `Location: ${row.location}`, row.event_type && `Type: ${row.event_type}`, row.description && `\n${row.description}`].filter(Boolean);
    await rest('POST', 'activities', { type: 'form_submission', source: 'monday', external_id: row.id, direction: 'in', occurred_at: submittedAt, contact_id: ct.id, company_id: co.id, deal_id: deal.id, subject: `Website: ${BRAND[row.brand] || 'contact form'}`, body: lines.join('\n'), actor: ACTOR, metadata: { kind: 'inquiry', form: BRAND[row.brand] || null, brand: row.brand || null, monday_item: row.id, monday_status: row.status || null, fit: grade?.fit || null } }, 'return=minimal');
  }

  console.log(`\n${APPLY ? 'APPLIED' : 'DRY RUN (nothing written; add --apply)'}  since ${SINCE}`);
  console.log(`Monday items read: ${report.read}; in range: ${report.in_range}`);
  console.log(`Deals ${APPLY ? 'created' : 'to create'}: ${report.created}; already in FF Tank: ${report.existing}${APPLY ? `; companies created: ${report.companies_created}; contacts created: ${report.contacts_created}` : ''}`);
  console.log('By stage:', report.by_stage);
  console.log('Skipped:', report.skipped);
  if (report.stage_synced) console.log(`Stages ${APPLY ? 'updated' : 'to update'} from Monday: ${report.stage_synced}`);
  if (report.stage_differs.length) console.log(`Stage differs (not changed${SYNC ? '' : '; add --sync-status'}):\n  ` + report.stage_differs.join('\n  '));
  console.log(`\nNo reply recorded yet (${report.open_unanswered.length}):\n  ` + (report.open_unanswered.join('\n  ') || 'none'));
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch(e => { console.error(e.message); process.exit(1); });
