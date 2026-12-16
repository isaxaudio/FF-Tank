// Headless check of PR 6 (website forms, window emails, deal credit, scorecard) against the local preview
// (`npx vite preview --port 4174 --host 127.0.0.1`) and the local API (`npx vercel dev --listen 3001`); PREVIEW_BASE /
// API_BASE override. A website inquiry posted to the webflow-form service with the derived key lands as a contact,
// a company and a reply-today task (a wrong key is refused, a replay is a no-op); a show with an AI draft shows
// "Review email", the composer opens pre-filled, and setting the draft aside removes it; the deal form offers
// "Sourced by"; Today shows this week's scorecard. Nothing is emailed. Everything is tagged "ZZ PR6" and removed.
// Usage, from the project root: node scripts/verify-pr6.mjs (needs migrations 016-017, ~/ff-tank-login.txt, .env/.env.local).
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import puppeteer from 'puppeteer-core';

for (const f of ['.env.local', '.env']) { const p = path.join(process.cwd(), f); if (!fs.existsSync(p)) continue; for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''); const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
async function req(method, p, body) { const r = await fetch(`${base}/rest/v1/${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${method} ${p} ${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null; }
const get = p => req('GET', p), post = (p, b) => req('POST', p, b), del = p => req('DELETE', p);
const API = process.env.API_BASE || 'http://127.0.0.1:3001';
const PREVIEW = process.env.PREVIEW_BASE || 'http://127.0.0.1:4174';
const login = Object.fromEntries(fs.readFileSync(path.join(os.homedir(), 'ff-tank-login.txt'), 'utf8').split('\n').map(l => l.split(/:\s*/)).filter(a => a.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
const OUT = path.join(process.cwd(), 'backups', 'verify-pr6-shots'); fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (name, ok, detail = '') => { results.push([!!ok, name, detail]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TAG = 'ZZ PR6'; const EMAIL = 'dana@zz-pr6.example.invalid'.replace('.example.invalid', '-events.test');
const shift = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const T = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const anon = process.env.SUPABASE_ANON_KEY;
const JWT = (await (await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: login.email, password: login.password }) })).json()).access_token;
const urlRes = await fetch(`${API}/api/index?service=webflow-form-url`, { method: 'POST', headers: { Authorization: `Bearer ${JWT}` } }).then(r => r.json());
const formKey = () => new URL(urlRes.url).searchParams.get('key');
const hook = (body, k = formKey()) => fetch(`${API}/api/index?service=webflow-form&key=${k}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const sub = { triggerType: 'form_submission', payload: { name: 'Contact Form', id: 'zz-pr6-sub-1', submittedAt: new Date().toISOString(), publishedPath: '/contact', data: { 'First Name': 'Dana', 'Last Name': `${TAG}`, Email: EMAIL, Company: `${TAG} Events Co`, Message: 'Sales kickoff, 800 people, Feb 2027' } } };

// ---- 1. website form → CRM, through the real API
check('a wrong key is refused', (await hook(sub, 'wrong')).status === 401);
const first = await hook(sub);
check('an inquiry is recorded', first.status === 200 && first.body.kind === 'inquiry' && !!first.body.task_id, JSON.stringify(first.body));
const replay = await hook(sub);
check('a replayed delivery is a no-op', replay.body.duplicate === true);
const [contact] = await get(`contacts?email=eq.${EMAIL}&select=id,name,company_id,source`);
const [task] = await get(`tasks?contact_id=eq.${contact?.id}&select=title,due_date,priority`);
check('contact, company and a reply-today task exist', contact?.source === 'website' && !!contact.company_id && /^Reply to website inquiry/.test(task?.title || '') && task.due_date === T, task?.title);

// ---- 2. fixtures for the window email
const [co] = await post('companies', { name: `${TAG} Convention Co`, kind: 'prospect', lifecycle_stage: 'prospect', tier: 'target_a', incumbent: 'Cornerstone', source: 'zz-pr6' });
const [ev] = await post('flagship_events', { company_id: co.id, name: `${TAG} Convention`, next_date: shift(T, 300), status: 'watch', source: 'zz-pr6' });
await post('outreach_drafts', { company: co.name, company_id: co.id, subject: `${TAG} subject line`, body: 'Hi {{first_name}},\n\nDraft body for the check.\n\nIsaac', status: 'draft', signal: 'show_window', flagship_event_id: ev.id, window_edition: shift(T, 300), generated_by: 'verify-pr6' });

const consoleErrors = [];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox', '--window-size=1440,900'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { if (m.type() === 'error' && !/status of (409|416)/.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
const waitFor = async (fn, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(150); } return false; };
const click = sel => page.evaluate(s => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);
const goto = async p => { await page.goto(`${PREVIEW}${p}`, { waitUntil: 'networkidle0' }); await sleep(400); };
try {
  await goto('/');
  if (await page.$('input[type=email]')) { await page.type('input[type=email]', login.email); await page.type('input[type=password]', login.password); await page.click('button[type=submit]'); await page.waitForSelector('.ff-sidebar', { timeout: 15000 }); }
  await goto('/deals/calendar');
  check('the show with a draft offers "Review email"', await waitFor(() => page.$(`[data-window-email="${ev.id}"]`).then(Boolean)));
  await click(`[data-window-email="${ev.id}"]`);
  check('the composer opens with the draft\'s subject and body', await waitFor(async () => (await page.evaluate(() => [...document.querySelectorAll('[data-email-composer] input, [data-email-composer] textarea')].map(e => e.value).join('|'))).includes(`${TAG} subject line`)));
  check('the composer calls out the {{first_name}} left to fill', /first_name/.test(await page.evaluate(() => document.querySelector('[data-email-composer]')?.innerText || '')));
  await page.screenshot({ path: `${OUT}/composer.png` });
  await page.keyboard.press('Escape'); await sleep(300);
  await click(`[data-window-email-dismiss="${ev.id}"]`);
  check('setting the draft aside removes "Review email"', await waitFor(async () => !(await page.$(`[data-window-email="${ev.id}"]`))));
  const [d] = await get(`outreach_drafts?flagship_event_id=eq.${ev.id}&select=dismissed_at,status`);
  check('the draft is kept, marked set aside, never sent', !!d?.dismissed_at && d.status === 'draft');

  await goto('/deals'); await click('[data-new-deal]');
  check('the deal form offers "Sourced by"', await waitFor(() => page.$('[data-new-deal-form] [data-sourced-kind]').then(Boolean)));
  await page.evaluate(() => localStorage.setItem('ff:today:scope', 'mine'));
  await goto('/today');
  check('Today shows this week\'s scorecard with its targets', await waitFor(() => page.$('[data-score="emails"]').then(Boolean), 15000) && /\/ 25/.test(await page.evaluate(() => document.querySelector('[data-score="emails"]').innerText)));
  await page.evaluate(() => document.querySelector('[data-score]')?.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${OUT}/today.png` });
  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
} catch (e) { check('run finished without an exception', false, e.message); }
finally {
  await browser.close();
  const coIds = [co.id, contact?.company_id].filter(Boolean);
  for (const id of coIds) { await del(`tasks?company_id=eq.${id}`).catch(() => {}); await del(`activities?company_id=eq.${id}`).catch(() => {}); }
  if (contact) { await del(`tasks?contact_id=eq.${contact.id}`).catch(() => {}); await del(`activities?contact_id=eq.${contact.id}`).catch(() => {}); await del(`contacts?id=eq.${contact.id}`).catch(() => {}); }
  await del(`outreach_drafts?company_id=eq.${co.id}`).catch(() => {});
  await del(`flagship_events?company_id=eq.${co.id}`).catch(() => {});
  for (const id of coIds) await del(`companies?id=eq.${id}`).catch(e => console.log('cleanup: ' + e.message));
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} passed. Screenshots in ${OUT}`);
  process.exit(failed ? 1 : 0);
}
