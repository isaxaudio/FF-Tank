// test/show-calendar.test.mjs — the takeaway plan's outreach windows (src/lib/showCalendar.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { editionsOf, windowOf, buildCalendar, suggestedTask } from '../src/lib/showCalendar.js';

const TODAY = '2026-12-02';

test('a known next date anchors the yearly series; a past one rolls forward', () => {
  assert.deepEqual(editionsOf({ next_date: '2027-03-04' }, TODAY), { last: '2026-03-04', next: '2027-03-04', after: '2028-03-04', estimated: false });
  assert.deepEqual(editionsOf({ next_date: '2025-09-18' }, TODAY), { last: '2026-09-18', next: '2027-09-18', after: '2028-09-18', estimated: false });
  assert.equal(editionsOf({ next_date: '2029-07-01' }, TODAY).next, '2027-07-01', 'a date years out still yields the next edition');
});

test('a typical month alone stands in with the 15th; nothing at all has no editions', () => {
  assert.deepEqual(editionsOf({ typical_month: 7 }, TODAY), { last: '2026-07-15', next: '2027-07-15', after: '2028-07-15', estimated: true });
  assert.equal(editionsOf({ typical_month: 12 }, TODAY).next, '2026-12-15', 'later this month is still this year');
  assert.equal(editionsOf({}, TODAY), null);
  assert.equal(windowOf({}, TODAY).state, 'unknown');
});

test('the 8 weeks before a show are a hold, even if a planning window would also apply', () => {
  const w = windowOf({ next_date: '2027-01-15' }, TODAY);
  assert.equal(w.state, 'hold');
  assert.equal(w.edition, '2027-01-15');
});

test('1–6 weeks after the last edition is the debrief window', () => {
  assert.equal(windowOf({ next_date: '2027-11-10' }, TODAY).state, 'debrief', '22 days after 2026-11-10');
  assert.equal(windowOf({ next_date: '2027-11-28' }, TODAY).state, 'planning', '4 days after is too soon for a debrief; the next edition is in planning');
  assert.equal(windowOf({ next_date: '2027-10-20' }, TODAY).state, 'planning', '43 days after is past the debrief');
});

test('planning is 6–16 months out, and a show three months away is pitched for the edition after it', () => {
  const rootstech = windowOf({ next_date: '2027-03-04' }, TODAY);
  assert.equal(rootstech.state, 'planning');
  assert.equal(rootstech.edition, '2028-03-04', 'March 2027 is decided; the pitch is for 2028');
  const usana = windowOf({ typical_month: 8 }, TODAY);
  assert.equal(usana.state, 'planning');
  assert.equal(usana.edition, '2027-08-15');
  const near = windowOf({ typical_month: 5 }, TODAY);
  assert.equal(near.state, 'later', 'May 2027 is 164 days away: too late to plan, too early to hold; May 2028 is 530');
  assert.ok(near.opens > TODAY);
});

test('an event with an open deal or a calendar task is being worked; won and skipped events never need action', () => {
  const ev = (id, extra = {}) => ({ id, company_id: `c-${id}`, name: `Show ${id}`, next_date: '2027-03-04', status: 'watch', companies: { name: `Co ${id}` }, ...extra });
  const rows = buildCalendar({
    today: TODAY,
    events: [ev('a'), ev('b'), ev('c'), ev('d', { status: 'won' }), ev('e', { next_date: '2027-01-10' })],
    deals: [{ id: 'd1', stage: 'qualified', flagship_event_id: 'b' }, { id: 'd2', stage: 'lost', flagship_event_id: 'a' }],
    tasks: [{ id: 't1', notes: 'Show calendar: c\nPlanning…', completed_at: null }],
  });
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  assert.equal(by.a.needsAction, true, 'a lost deal does not count as working it');
  assert.equal(by.b.needsAction, false); assert.equal(by.b.deal.id, 'd1');
  assert.equal(by.c.needsAction, false); assert.equal(by.c.task.id, 't1');
  assert.equal(by.d.needsAction, false);
  assert.equal(by.e.window.state, 'hold');
  assert.equal(rows[0].id, 'a', 'needs action sorts first');
});

test('the suggested task names the company, the show and the offer, and carries the event mark', () => {
  const row = buildCalendar({ today: TODAY, events: [{ id: 'x1', company_id: 'c1', name: 'RootsTech', next_date: '2027-03-04', status: 'watch', angle: 'Salt Palace closes', companies: { name: 'FamilySearch' } }] })[0];
  const t = suggestedTask(row, TODAY);
  assert.match(t.title, /FamilySearch.*benchmark bid.*RootsTech 2028/);
  assert.equal(t.due_date, TODAY); assert.equal(t.company_id, 'c1');
  assert.match(t.notes, /^Show calendar: x1\n/); assert.match(t.notes, /Angle: Salt Palace closes/);
});
