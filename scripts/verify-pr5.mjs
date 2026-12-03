// Headless check of PR 5 (the show calendar) against the local preview (`npx vite preview --port 4174 --host 127.0.0.1`,
// with `npx vercel dev --listen 3001` for Today's feed; PREVIEW_BASE overrides). A throwaway target company with two
// shows (one in its planning window, one on hold) is created through the service key; in a real browser: the show
// calendar lists both with their windows, "Needs action" holds only the planning one, creating its task moves it out,
// a deal started from the row carries the entry offer and the show, the company page lists the shows and the
// incumbent, and Today shows the open window. Everything created is tagged "ZZ PR5" and removed at the end.
// Usage, from the project root: node scripts/verify-pr5.mjs (needs migration 016, ~/ff-tank-login.txt, .env).
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import puppeteer from 'puppeteer-core';

for (const f of ['.env.local', '.env']) { const p = path.join(process.cwd(), f); if (!fs.existsSync(p)) continue; for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } }
const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''); const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
async function req(method, p, body) { const r = await fetch(`${base}/rest/v1/${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${method} ${p} ${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null; }
const get = p => req('GET', p), post = (p, b) => req('POST', p, b), del = p => req('DELETE', p);
const PREVIEW = process.env.PREVIEW_BASE || 'http://127.0.0.1:4174';
const login = Object.fromEntries(fs.readFileSync(path.join(os.homedir(), 'ff-tank-login.txt'), 'utf8').split('\n').map(l => l.split(/:\s*/)).filter(a => a.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
const OUT = path.join(process.cwd(), 'backups', 'verify-pr5-shots'); fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (name, ok, detail = '') => { results.push([!!ok, name, detail]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TAG = 'ZZ PR5';
const shift = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const T = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });

// ---- fixtures
const co = (await post('companies', { name: `${TAG} Convention Co`, kind: 'prospect', lifecycle_stage: 'prospect', tier: 'target_a', incumbent: 'Cornerstone', source: 'zz-pr5' }))[0];
const [planned] = await post('flagship_events', { company_id: co.id, name: `${TAG} Annual Convention`, next_date: shift(T, 300), venue: 'Mountain America Expo Center', city: 'Sandy', incumbent: 'Cornerstone', est_budget_tier: '250k_1m', angle: 'Venue change after the Salt Palace closes', status: 'watch', source: 'zz-pr5' });
const [held] = await post('flagship_events', { company_id: co.id, name: `${TAG} Leadership Retreat`, next_date: shift(T, 20), status: 'watch', source: 'zz-pr5' });

const consoleErrors = [];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox', '--window-size=1440,900'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
page.on('console', m => { if (m.type() === 'error' && !/status of (409|416)/.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
const shot = name => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
const text = async sel => (await page.evaluate(s => (s ? document.querySelector(s)?.innerText : document.body.innerText) || '', sel || null));
const waitFor = async (fn, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(150); } return false; };
const click = sel => page.evaluate(s => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);
const goto = async p => { await page.goto(`${PREVIEW}${p}`, { waitUntil: 'networkidle0' }); await sleep(400); };
let dealId = null;

try {
  await goto('/');
  if (await page.$('input[type=email]')) { await page.type('input[type=email]', login.email); await page.type('input[type=password]', login.password); await page.click('button[type=submit]'); await page.waitForSelector('.ff-sidebar', { timeout: 15000 }); }

  await goto('/deals/calendar');
  check('/deals/calendar opens the show calendar tab', await waitFor(() => page.$('[data-show-calendar]').then(Boolean)) && (await page.$eval('[data-deals-view="calendar"]', el => el.getAttribute('aria-selected'))) === 'true');
  check('the planning-window show needs action', await waitFor(() => page.$(`[data-show-row="${planned.id}"]`).then(Boolean)) && (await text(`[data-show-row="${planned.id}"]`)).includes('needs action'));
  check('the show 20 days out is not in "Needs action"', !(await page.$(`[data-show-row="${held.id}"]`)));
  await click('[data-calendar-filter="all"]'); await sleep(300);
  check('"All shows" lists the held show as Hold', (await page.$eval(`[data-show-row="${held.id}"] [data-window]`, el => el.getAttribute('data-window')).catch(() => null)) === 'hold');
  check('the row shows incumbent, budget and angle', await (async () => { const t = await text(`[data-show-row="${planned.id}"]`); return t.includes('Cornerstone') && t.includes('$250K–1M') && t.includes('Salt Palace'); })());
  await click('[data-calendar-filter="action"]'); await sleep(200);
  await page.evaluate(id => document.querySelector(`[data-show-row="${id}"]`)?.scrollIntoView({ block: 'center' }), planned.id);
  await shot('calendar');

  await click(`[data-window-task="${planned.id}"]`);
  check('creating the task takes the show out of "Needs action"', await waitFor(async () => !(await page.$(`[data-show-row="${planned.id}"]`))));
  const tasks = await get(`tasks?company_id=eq.${co.id}&select=id,title,notes,due_date,completed_at`);
  check('the task names the show and the offer, is due today and carries the event mark', tasks.length === 1 && /benchmark bid/.test(tasks[0].title) && tasks[0].due_date === T && tasks[0].notes.startsWith(`Show calendar: ${planned.id}`), tasks[0]?.title);
  await del(`tasks?company_id=eq.${co.id}`);

  await goto('/deals/calendar');
  await waitFor(() => page.$(`[data-window-deal="${planned.id}"]`).then(Boolean));
  await click(`[data-window-deal="${planned.id}"]`);
  check('the deal form opens with the entry offer preset to benchmark bid', await waitFor(async () => (await page.$eval('[data-new-deal-form] [data-entry-offer]', el => el.value).catch(() => '')) === 'benchmark_bid'));
  await page.evaluate(() => document.querySelector('[data-new-deal-form] button[type=submit]').click());
  check('creating the deal opens it', await waitFor(async () => /^\/deals\/[0-9a-f-]{36}$/.test(await page.evaluate(() => location.pathname))));
  const [deal] = await get(`deals?company_id=eq.${co.id}&select=id,name,entry_offer,flagship_event_id,expected_event_date,venue`);
  dealId = deal?.id;
  check('the deal carries the show, the offer, the edition date and the venue', deal && deal.flagship_event_id === planned.id && deal.entry_offer === 'benchmark_bid' && deal.expected_event_date === shift(T, 300) && deal.venue === 'Mountain America Expo Center', JSON.stringify(deal));
  check('the deal page shows the entry offer', await waitFor(async () => (await text()).includes('Benchmark bid')));
  const [ev] = await get(`flagship_events?id=eq.${planned.id}&select=status`);
  check('starting the deal marks the show as pursuing', ev.status === 'pursuing');

  await goto(`/companies/${co.id}`);
  check('the company page lists both shows with their windows', await waitFor(async () => (await page.$$('[data-company-show]')).length === 2) && (await text()).includes('Planning window') && (await text()).includes('Hold'));
  check('the company page shows the incumbent', (await text()).includes('Incumbent') && (await text()).includes('Cornerstone'));
  await shot('company');

  await del(`activities?company_id=eq.${co.id}`); await del(`deals?id=eq.${dealId}`); dealId = null;
  await req('PATCH', `flagship_events?id=eq.${planned.id}`, { status: 'watch' });
  await page.evaluate(() => localStorage.setItem('ff:today:scope', 'everyone'));
  await goto('/today');
  await waitFor(() => page.$('[data-feed-window]').then(Boolean), 15000);
  check('Today lists open windows with a Task button; past the first 8 it links to the calendar', !!(await page.$(`[data-feed-window="${planned.id}"] [data-window-task]`)) || !!(await page.$('[data-windows-more]')));
  check('Today keeps both columns on screen', (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
  await page.evaluate(id => document.querySelector(`[data-feed-window="${id}"]`)?.scrollIntoView({ block: 'center' }), planned.id);
  await shot('today');

  await page.setViewport({ width: 390, height: 844, isMobile: true });
  await goto('/deals/calendar');
  await waitFor(() => page.$('[data-show-calendar]').then(Boolean));
  check('phone: the calendar does not overflow sideways', (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
  await shot('calendar-phone');
  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
} catch (e) {
  check('run finished without an exception', false, e.message);
} finally {
  await browser.close();
  await del(`activities?company_id=eq.${co.id}`).catch(() => {});
  await del(`tasks?company_id=eq.${co.id}`).catch(() => {});
  if (dealId) await del(`deals?id=eq.${dealId}`).catch(() => {});
  await del(`flagship_events?company_id=eq.${co.id}`).catch(() => {});
  await del(`companies?id=eq.${co.id}`).catch(e => console.log('cleanup: ' + e.message));
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} passed. Screenshots in ${OUT}`);
  process.exit(failed ? 1 : 0);
}
