// scripts/draft-window-emails.mjs — draft one personal email per show-calendar window that needs action, with Claude
// Code on the Mac mini (the subscription login, no tools, no MCP), so Isaac starts the day editing, not writing (PR 6).
// For each show in a planning or debrief window with no open deal, no calendar task and no draft yet for that edition,
// it picks the best contact at the company (event and marketing titles first; none → the draft greets {{first_name}}),
// asks Claude with the rules in lib/server/windowdraft.cjs and saves an outreach_drafts row (signal show_window).
// Nothing is sent: Today → "Show windows open" → Review email opens it in the composer. Records job_state 'window_drafts'.
// Usage: node scripts/draft-window-emails.mjs [--dry] [--limit=10]   Scheduled by scripts/install-mini-jobs.sh (6:45).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
const { SYSTEM, buildPrompt, parseDraft, pickContact } = createRequire(import.meta.url)('../lib/server/windowdraft.cjs');
const { buildCalendar } = await import('../src/lib/showCalendar.js');
const { today } = await import('../src/lib/time.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const env = {};
for (const f of ['.env.local', '.env']) { const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const SB = (process.env.SUPABASE_URL || env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const DRY = process.argv.includes('--dry');
const LIMIT = Number((process.argv.find(a => a.startsWith('--limit=')) || '--limit=10').split('=')[1]);
const CLAUDE = process.env.CLAUDE_BIN || path.join(os.homedir(), '.local/bin/claude');
const MODEL = process.env.DRAFT_MODEL || 'sonnet';
const LOG = path.join(os.homedir(), 'Library/Logs/ff-tank-window-drafts.log');
const log = msg => { const line = `${new Date().toISOString()} ${msg}`; console.log(line); try { fs.appendFileSync(LOG, line + '\n'); } catch { /* ignore */ } };

async function get(p) { const r = await fetch(`${SB}/rest/v1/${p}`, { headers: H }); if (!r.ok) throw new Error(`GET ${p.split('?')[0]} ${r.status}`); return r.json(); }
async function getAll(p) { const out = []; for (let off = 0; ; off += 1000) { const page = await get(`${p}&limit=1000&offset=${off}`); out.push(...page); if (page.length < 1000) return out; } }

// One Claude Code call: no tools, no MCP, no saved session, our system prompt, the subscription login.
function askClaude(prompt) {
  const childEnv = { ...process.env }; delete childEnv.ANTHROPIC_API_KEY; delete childEnv.ANTHROPIC_AUTH_TOKEN;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-draft-'));
  return new Promise((resolve, reject) => {
    const p = execFile(CLAUDE, ['-p', '--model', MODEL, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--output-format', 'json', '--system-prompt', SYSTEM], { cwd, env: childEnv, timeout: 240000, maxBuffer: 8 << 20 }, (err, stdout, stderr) => {
      fs.rmSync(cwd, { recursive: true, force: true });
      if (err) return reject(new Error(`claude: ${err.message.split('\n')[0]} ${String(stderr).slice(0, 200)}`));
      let d; try { d = JSON.parse(stdout); } catch { return reject(new Error(`claude: unreadable output ${String(stdout).slice(0, 200)}`)); }
      if (d.is_error) return reject(new Error(`claude: ${String(d.result || d.subtype || 'error').slice(0, 200)}`));
      resolve(d.result || '');
    });
    p.stdin.end(prompt);
  });
}
async function state(patch) {
  if (DRY) return;
  await fetch(`${SB}/rest/v1/job_state?on_conflict=job`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify({ job: 'window_drafts', updated_at: new Date().toISOString(), ...patch }) }).catch(() => {});
}

const started = new Date().toISOString();
try {
  if (!SB || !KEY) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing (.env / .env.local)');
  const [events, deals, tasks, drafts] = await Promise.all([
    getAll('flagship_events?select=*,companies(id,name,owner)&order=id.asc'),
    getAll('deals?stage=in.(prospect,contacted,qualified,proposal,negotiation)&flagship_event_id=not.is.null&select=id,stage,flagship_event_id&order=id.asc'),
    getAll('tasks?kind=eq.crm&completed_at=is.null&notes=like.*Show%20calendar:*&select=id,notes,completed_at&order=id.asc'),
    getAll('outreach_drafts?flagship_event_id=not.is.null&select=flagship_event_id,window_edition&order=id.asc'),
  ]);
  const drafted = new Set(drafts.map(d => `${d.flagship_event_id}|${d.window_edition}`));
  const due = buildCalendar({ events, deals, tasks, today: today() }).filter(r => r.needsAction && !drafted.has(`${r.id}|${r.window.edition}`)).slice(0, LIMIT);
  if (!due.length) { log('no window needs a draft'); await state({ last_run_at: started, last_success_at: new Date().toISOString(), last_error: null, last_result: { drafted: 0 } }); process.exit(0); }
  const out = { candidates: due.length, drafted: 0, failed: 0 }; let firstError = null;
  for (const row of due) {
    const contacts = await get(`contacts?company_id=eq.${row.company_id}&select=id,name,title,email,marketing_status,lead_status,merged_into_id&limit=200`);
    const contact = pickContact(contacts);
    let draft = null;
    for (let attempt = 0; attempt < 2 && !draft; attempt++) {
      try { draft = parseDraft(await askClaude(buildPrompt(row, contact))); }
      catch (e) { if (attempt) { firstError = firstError || e.message; log(`${row.companies?.name} / ${row.name}: ${e.message}`); } }
    }
    if (!draft) { out.failed++; continue; }
    const rec = { company: row.companies?.name || null, company_id: row.company_id, contact_id: contact?.id || null, contact_name: contact?.name || null, contact_title: contact?.title || null, contact_email: contact?.email || null,
      subject: draft.subject, body: draft.body, rationale: draft.rationale, signal: 'show_window', status: 'draft', flagship_event_id: row.id, window_edition: row.window.edition, generated_by: `claude-code/${MODEL}` };
    if (DRY) { log(`[dry] ${rec.company} → ${rec.contact_name || '(no contact)'}: ${rec.subject}\n${rec.body}\n`); out.drafted++; continue; }
    const r = await fetch(`${SB}/rest/v1/outreach_drafts`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(rec) });
    if (r.ok) { out.drafted++; log(`drafted ${rec.company} / ${row.name} → ${rec.contact_name || 'no contact yet'}`); }
    else { out.failed++; firstError = firstError || `save ${r.status}`; log(`save failed ${r.status}: ${(await r.text()).slice(0, 160)}`); }
  }
  await state({ last_run_at: started, ...(out.failed && !out.drafted ? { last_error: firstError } : { last_success_at: new Date().toISOString(), last_error: firstError }), last_result: out });
  log(JSON.stringify(out));
} catch (e) {
  log(`error: ${e.message}`); await state({ last_run_at: started, last_error: e.message }); process.exit(1);
}
