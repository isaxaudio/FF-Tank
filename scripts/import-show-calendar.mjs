// scripts/import-show-calendar.mjs — load the researched competitor client list into the show calendar (PR 5).
// Input: the CSV from the sales strategy research (company, status, tier, flagship_event, event_month, venue,
// est_budget_tier, decision_titles, angle, outreach_start_month, overlap_with_fatfish, sources). Tier A, B and the
// existing-client overlaps are imported; C and dead accounts are left out.
// For each row: the company is matched by normalized name (else created as a prospect, tier target_a/target_b,
// source cornerstone-list, incumbent Cornerstone); one flagship_events row is added unless that company already
// has one from this source. Existing companies only get blank fields filled (incumbent, tier, why_fit).
// Every created id and every filled field go to backups/show-calendar-<timestamp>.json; `--undo <file>` reverses it.
// Dry run by default. Usage: node scripts/import-show-calendar.mjs [path.csv] [--apply] | --undo backups/show-calendar-….json
import fs from 'node:fs'; import path from 'node:path';
for (const f of ['.env.local', '.env']) { const p = path.join(process.cwd(), f); if (!fs.existsSync(p)) continue; for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const base = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''); const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) { console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing'); process.exit(1); }
const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
async function rest(method, p, body, prefer = 'return=representation') {
  const r = await fetch(`${base}/rest/v1/${p}`, { method, headers: { ...H, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Error(`${method} ${p.split('?')[0]} ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
async function getAll(p) { const out = []; for (let off = 0; ; off += 1000) { const page = await rest('GET', `${p}&limit=1000&offset=${off}`); out.push(...page); if (page.length < 1000) return out; } }

const SOURCE = 'cornerstone-list';
const args = process.argv.slice(2); const apply = args.includes('--apply'); const undoAt = args.indexOf('--undo');

if (undoAt > -1) {
  const saved = JSON.parse(fs.readFileSync(args[undoAt + 1], 'utf8'));
  for (const id of saved.events) await rest('DELETE', `flagship_events?id=eq.${id}`, null, 'return=minimal');
  for (const [id, prev] of Object.entries(saved.filled)) await rest('PATCH', `companies?id=eq.${id}`, prev, 'return=minimal');
  for (const id of saved.companies) await rest('DELETE', `companies?id=eq.${id}`, null, 'return=minimal');
  console.log(`Undone: ${saved.events.length} shows deleted, ${Object.keys(saved.filled).length} companies restored, ${saved.companies.length} companies deleted.`);
  process.exit(0);
}

// ---- CSV -------------------------------------------------------------------------------------------------------
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows; return body.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])));
}
const csvPath = args.find(a => a.endsWith('.csv')) || path.join(process.env.HOME, 'Projects/fatfish-sales-strategy/research/03-cornerstone-accounts.csv');
const input = parseCsv(fs.readFileSync(csvPath, 'utf8'));

// ---- field rules -----------------------------------------------------------------------------------------------
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const today = new Date().toISOString().slice(0, 10);
const firstMonth = s => { const m = String(s).toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/); return m ? MON[m[1]] : null; };
// The earliest specific future date written in the text ("Mar 4-6, 2027", "Aug 12-15 2026"), else null.
function nextDate(s) {
  const out = [];
  for (const m of String(s).matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:\s*[-–]\s*\d{1,2})?,?\s+(20\d\d)\b/gi)) {
    const d = `${m[3]}-${String(MON[m[1].toLowerCase()]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; if (d >= today) out.push(d);
  }
  return out.sort()[0] || null;
}
const budget = s => { const t = String(s).replace(/\s/g, '').toLowerCase(); return t.startsWith('$1m') ? '1m_plus' : t.startsWith('$250k') ? '250k_1m' : /^\$(50|100)/.test(t) ? '50k_250k' : t.startsWith('<$50') ? 'under_50k' : null; };
const norm = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/\b(the|inc|llc|corp|corporation|company|co|international|group)\b/g, '').replace(/[^a-z0-9]/g, '');
// Display names for the sheet's all-caps entries; everything else keeps its spelling.
const DISPLAY = { ROOTSTECH: 'RootsTech', 'SILICON SLOPES': 'Silicon Slopes', 'YOUNG LIVING': 'Young Living', USANA: 'USANA', '4LIFE': '4Life', DOMO: 'Domo', 'HEALTH CATALYST': 'Health Catalyst', FANX: 'FanX', 'WESTERN HUNTING': 'Western Hunting & Conservation Expo', INSTRUCTURE: 'Instructure', 'STAMPIN UP': "Stampin' Up", XYNGULAR: 'Xyngular', CMN: "Children's Miracle Network Hospitals", VIVINT: 'Vivint', 'MILLER GROUP': 'Larry H. Miller Company', UNICITY: 'Unicity', CHG: 'CHG Healthcare', ADOBE: 'Adobe', MODERE: 'Modere', "IHC Primary Children's": "Intermountain Primary Children's", 'Three': 'THREE International' };
// 'Utah 100' is MountainWest Capital Network's awards; its row repeats MWCN's.
const SKIP = new Set(['Utah 100']);
const wanted = input.filter(r => !SKIP.has(r.company) && (r.tier === 'A' || r.tier === 'B' || /^existing client/i.test(r.tier)));

const companies = await getAll('companies?select=id,name,lifecycle_stage,tier,incumbent,why_fit,merged_into_id&merged_into_id=is.null&order=id.asc');
const byNorm = new Map(); for (const c of companies) { const k = norm(c.name); if (k && !byNorm.has(k)) byNorm.set(k, c); }
const existingEvents = await getAll(`flagship_events?select=id,company_id,source&source=eq.${SOURCE}&order=id.asc`);
const hasEvent = new Set(existingEvents.map(e => e.company_id));
const match = name => byNorm.get(norm(name)) || byNorm.get(norm(DISPLAY[name] || '')) || null;

const log = { at: new Date().toISOString(), csv: csvPath, companies: [], events: [], filled: {} };
const plan = [];
for (const r of wanted) {
  const overlap = /^existing client/i.test(r.tier);
  const tier = r.tier === 'A' ? 'target_a' : r.tier === 'B' ? 'target_b' : null;
  const name = DISPLAY[r.company] || r.company;
  const co = match(r.company);
  const nd = nextDate(r.event_month);
  const fill = {}; if (co) { if (!co.incumbent && !overlap) fill.incumbent = 'Cornerstone'; if (!co.tier && tier) fill.tier = tier; if (!co.why_fit && r.angle) fill.why_fit = r.angle; }
  const event = {
    name: (r.flagship_event.split(/;|\(/)[0] || r.flagship_event).trim().slice(0, 140) || `${name} event`, typical_month: nd ? Number(nd.slice(5, 7)) : firstMonth(r.event_month), next_date: nd,
    venue: r.venue ? r.venue.split(/;|\(/)[0].trim().slice(0, 140) : null, est_budget_tier: budget(r.est_budget_tier), incumbent: overlap ? 'Contested: Cornerstone' : 'Cornerstone',
    decision_titles: r.decision_titles || null, angle: r.angle || null, status: 'watch', source: SOURCE, source_detail: 'Competitor (Cornerstone) Client List, researched 2026-12-02',
    notes: [`Status: ${r.status}`, `When: ${r.event_month}`, r.outreach_start_month && `Start outreach: ${r.outreach_start_month}`, r.est_budget_tier && `Budget (est.): ${r.est_budget_tier}`, r.sources && `Sources: ${r.sources}`].filter(Boolean).join('\n'),
  };
  plan.push({ r, name, co, fill, event, skip: co && hasEvent.has(co.id) });
}

for (const p of plan) console.log(`${p.skip ? 'skip  ' : p.co ? 'match ' : 'create'} ${p.r.tier.padEnd(8).slice(0, 8)} ${p.name.padEnd(38).slice(0, 38)} → ${p.co ? p.co.name : '(new company)'}${Object.keys(p.fill).length ? ` fill ${Object.keys(p.fill).join(',')}` : ''} | ${p.event.name.slice(0, 40)} | month ${p.event.typical_month ?? '—'} next ${p.event.next_date ?? '—'} | ${p.event.est_budget_tier ?? '—'}`);
const todo = plan.filter(p => !p.skip);
console.log(`\n${todo.length} shows to add (${todo.filter(p => !p.co).length} new companies, ${todo.filter(p => p.co).length} matched), ${plan.length - todo.length} already imported.`);
if (!apply) { console.log('Dry run. Re-run with --apply to write.'); process.exit(0); }

fs.mkdirSync('backups', { recursive: true });
const file = `backups/show-calendar-${log.at.replace(/[:.]/g, '-')}.json`;
const save = () => fs.writeFileSync(file, JSON.stringify(log, null, 2));
for (const p of todo) {
  let co = p.co;
  if (!co) {
    co = (await rest('POST', 'companies', { name: p.name, kind: 'prospect', lifecycle_stage: 'prospect', tier: /^existing/i.test(p.r.tier) ? null : p.r.tier === 'A' ? 'target_a' : 'target_b', source: SOURCE, source_detail: p.event.source_detail, incumbent: 'Cornerstone', why_fit: p.r.angle || null }))[0];
    log.companies.push(co.id); save();
  } else if (Object.keys(p.fill).length) {
    log.filled[co.id] = Object.fromEntries(Object.keys(p.fill).map(k => [k, co[k] ?? null])); save();
    await rest('PATCH', `companies?id=eq.${co.id}`, { ...p.fill, updated_at: new Date().toISOString() }, 'return=minimal');
  }
  const ev = (await rest('POST', 'flagship_events', { ...p.event, company_id: co.id, created_by: 'import-show-calendar' }))[0];
  log.events.push(ev.id); save();
}
console.log(`Applied. ${log.events.length} shows, ${log.companies.length} companies created, ${Object.keys(log.filled).length} filled. Undo: node scripts/import-show-calendar.mjs --undo ${file}`);
