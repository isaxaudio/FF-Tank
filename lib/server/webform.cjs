// lib/server/webform.cjs — website form submissions (Webflow) into the CRM (PR 6).
// Webflow posts every form submission on fatfishmedia.com to `service=webflow-form&key=…` (a public service; the key
// is an HMAC of CRON_SECRET, so no extra secret is stored). Each form is classified by its name:
//   inquiry  (anything not listed below) → contact (created or blanks filled), company (matched by name, then by a
//            work-email domain, else created when a name was given), a form_submission activity and a task due
//            today: "Reply to website inquiry". Speed to reply wins inbound leads.
//   rsvp     (name has "RSVP", not freelancer) → contact + activity only: a relationship touch, no task.
//   ignore   freelancer RSVPs, template forms, test submissions.
// The activity's (source, external_id) = ('webflow', submission id) makes a replayed delivery a no-op.
// Marketing consent is never granted by a form; marketing_status stays as it was ('unknown' for new contacts).
const crypto = require('crypto');

function sb() {
  const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''); const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw Object.assign(new Error('Supabase is not configured'), { status: 500 });
  return { base, h: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } };
}
async function rest(method, path, body, prefer = 'return=representation') {
  const { base, h } = sb();
  const r = await fetch(`${base}/rest/v1/${path}`, { method, headers: { ...h, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw Object.assign(new Error(`${method} ${path.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`), { status: r.status });
  return t ? JSON.parse(t) : null;
}
const enc = encodeURIComponent;

// The key Webflow's webhook URL carries. Derived from CRON_SECRET so rotating that secret rotates this one.
function formKey(secret = process.env.CRON_SECRET) { return secret ? crypto.createHmac('sha256', secret).update('webflow-form').digest('hex').slice(0, 40) : null; }
function keyOk(given) {
  const want = formKey(); if (!want || typeof given !== 'string' || given.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(want));
}

function classifyForm(name = '') {
  const n = String(name).toLowerCase();
  if (/freelancer|multi-step form preview|test/.test(n)) return 'ignore';
  if (/rsvp/.test(n)) return 'rsvp';
  return 'inquiry';
}

const FREE_MAIL = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'me.com', 'comcast.net', 'proton.me', 'protonmail.com']);
// Field names vary by form ("Email 3", "First Name 2", "Company-Name", "Field"); match on the words, not the label.
function mapFields(data = {}) {
  const out = { email: null, first: null, last: null, name: null, company: null, phone: null, title: null, extra: [] };
  // A bare "Field" is the name only on forms that have no first/last name fields (the client RSVP's name box).
  const hasNameParts = Object.keys(data || {}).some(k => /first|last|surname/i.test(k));
  for (const [rawKey, rawVal] of Object.entries(data || {})) {
    const v = rawVal == null ? '' : String(rawVal).trim(); if (!v) continue;
    const k = String(rawKey).toLowerCase().replace(/[-_]/g, ' ').replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
    if (!out.email && /e ?mail/.test(k) && /@/.test(v)) out.email = v.toLowerCase();
    else if (!out.first && /^first( name)?$/.test(k)) out.first = v;
    else if (!out.last && /^(last|sur)( ?name)?$/.test(k)) out.last = v;
    else if (!out.company && /(company|organi[sz]ation|business)/.test(k)) out.company = v;
    else if (!out.phone && /(phone|mobile|cell)/.test(k)) out.phone = v;
    else if (!out.title && /(title|role|position)/.test(k)) out.title = v;
    else if (!out.name && (/^(full )?name/.test(k) || (k === 'field' && !hasNameParts && !/@/.test(v) && v.length <= 60))) out.name = v;
    else out.extra.push([String(rawKey), v]);
  }
  if (!out.name) out.name = [out.first, out.last].filter(Boolean).join(' ') || null;
  return out;
}
const isTest = (f, formName) => /example\.(com|test|invalid)$/.test(f.email || '') || /test please delete/i.test(`${f.name || ''} ${formName}`);
const workDomain = email => { const d = String(email || '').split('@')[1]; return d && !FREE_MAIL.has(d) ? d : null; };

// One Webflow delivery (or a row from the forms API, for a backfill) into the CRM.
async function ingest(body, { owner = null } = {}) {
  const p = body?.payload || body || {};
  const formName = p.name || p.displayName || 'Website form';
  const data = p.data || p.formResponse || {};
  const submissionId = p.id || null;
  const at = p.submittedAt || p.dateSubmitted || new Date().toISOString();
  const kind = classifyForm(formName);
  if (kind === 'ignore') return { ok: true, skipped: 'ignored form', kind };
  const f = mapFields(data);
  if (!f.email) return { ok: true, skipped: 'no email', kind };
  if (isTest(f, formName)) return { ok: true, skipped: 'test submission', kind };
  if (submissionId) {
    const seen = await rest('GET', `activities?source=eq.webflow&external_id=eq.${enc(submissionId)}&select=id&limit=1`);
    if (seen.length) return { ok: true, duplicate: true, kind };
  }

  // Company: by name, then by work-email domain, else create one when a name was given.
  let company = null;
  if (f.company) company = (await rest('GET', `companies?name=ilike.${enc(f.company.replace(/[%*,()]/g, ''))}&merged_into_id=is.null&select=id,name,owner&limit=1`))[0] || null;
  const domain = workDomain(f.email);
  if (!company && domain) company = (await rest('GET', `companies?domain=eq.${enc(domain)}&merged_into_id=is.null&select=id,name,owner&limit=1`))[0] || null;
  if (!company && f.company) company = (await rest('POST', 'companies', { name: f.company, domain, kind: 'prospect', lifecycle_stage: 'prospect', source: 'website', source_detail: formName }))[0];

  // Contact: one per email; an existing one only gets blanks filled.
  const now = new Date().toISOString();
  let contact = (await rest('GET', `contacts?email=eq.${enc(f.email)}&merged_into_id=is.null&select=id,name,title,phone,company_id,owner&limit=1`))[0] || null;
  if (contact) {
    const fill = {};
    if (!contact.name && f.name) fill.name = f.name; if (!contact.phone && f.phone) fill.phone = f.phone; if (!contact.title && f.title) fill.title = f.title;
    if (!contact.company_id && company) fill.company_id = company.id;
    if (Object.keys(fill).length) await rest('PATCH', `contacts?id=eq.${contact.id}`, { ...fill, updated_at: now }, 'return=minimal');
  } else {
    contact = (await rest('POST', 'contacts', { name: f.name, email: f.email, phone: f.phone, title: f.title, company_id: company?.id || null, source: 'website', source_detail: formName,
      lifecycle_stage: 'prospect', lead_status: 'new', marketing_status: 'unknown', owner: kind === 'inquiry' ? (company?.owner || owner) : null }))[0];
  }
  const taskOwner = contact.owner || company?.owner || owner || null;

  const lines = [f.name && `Name: ${f.name}`, `Email: ${f.email}`, f.phone && `Phone: ${f.phone}`, f.company && `Company: ${f.company}`, f.title && `Title: ${f.title}`, ...f.extra.map(([k, v]) => `${k}: ${v}`), p.publishedPath && `Page: ${p.publishedPath}`].filter(Boolean);
  const activity = (await rest('POST', 'activities', { type: 'form_submission', source: 'webflow', external_id: submissionId, direction: 'in', occurred_at: at, contact_id: contact.id, company_id: company?.id || contact.company_id || null,
    subject: `Website: ${formName}`, body: lines.join('\n'), actor: 'webflow', metadata: { form: formName, kind, page: p.publishedPath || null } }))[0];

  let task = null;
  if (kind === 'inquiry') {
    const who = [f.name || f.email, f.company].filter(Boolean).join(', ');
    task = (await rest('POST', 'tasks', { kind: 'crm', title: `Reply to website inquiry: ${who}`, due_date: String(at).slice(0, 10), priority: 'high', status: 'pending', agent: 'webflow', owner: taskOwner, contact_id: contact.id, company_id: company?.id || contact.company_id || null, notes: lines.join('\n'), created_at: now }))[0];
  }
  await rest('PATCH', `contacts?id=eq.${contact.id}`, { last_touch_at: at }, 'return=minimal');
  return { ok: true, kind, contact_id: contact.id, company_id: company?.id || null, activity_id: activity?.id || null, task_id: task?.id || null };
}

module.exports = { formKey, keyOk, classifyForm, mapFields, ingest };
