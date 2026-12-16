// test/lead-sweep.test.mjs — the pure rules of scripts/sweep-leads.mjs (no network, no credentials, no Claude).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLead, mergeSweep, composeGrades } from '../scripts/sweep-leads.mjs';

const raw = (over = {}) => ({ thread_id: '19abc0de12f', received: '2026-12-15T17:30:00Z', from_name: 'Pat Lee', from_email: 'Pat@Acme.com', organization: 'Acme Corp', subject: 'Booth build', summary: 'Needs a booth.',
  event_date: '2027-01-06', location: 'Las Vegas', budget: '', kind: 'new_inquiry', replied: false, replied_by: '', first_reply_at: null, outcome_note: '', confidence: 'high', ...over });
const TODAY = '2026-12-16';

test('a reported lead keeps only the fields the importer reads', () => {
  const l = cleanLead(raw({ stage: 'booked', owner: 'isaac@fatfishmedia.com', keep: true, skip: false, lost_reason: 'x' }));
  assert.equal(l.from_email, 'pat@acme.com'); assert.equal(l.received, '2026-12-15T17:30:00.000Z');
  for (const k of ['stage', 'owner', 'keep', 'skip', 'lost_reason']) assert.equal(k in l, false);
});

test('a lead that cannot be trusted is dropped', () => {
  assert.equal(cleanLead(raw({ thread_id: '../../etc' })), null);
  assert.equal(cleanLead(raw({ from_email: 'not an address' })), null);
  assert.equal(cleanLead(raw({ from_email: 'richard@fatfishmedia.com' })), null);
  assert.equal(cleanLead(raw({ received: 'yesterday-ish' })), null);
  assert.equal(cleanLead(null), null);
});

test('odd values fall back to the cautious choice', () => {
  const l = cleanLead(raw({ kind: 'vip', confidence: 'certain', event_date: 'January 6', summary: 'a'.repeat(900) }));
  assert.equal(l.kind, 'new_inquiry'); assert.equal(l.confidence, 'low'); assert.equal(l.event_date, null); assert.equal(l.summary.length, 400);
});

test('a reply only counts when a Fat Fish or Clear Lamp address sent it', () => {
  assert.equal(cleanLead(raw({ replied: true, replied_by: 'someone@gmail.com', first_reply_at: '2026-12-15T20:00:00Z' })).replied, false);
  const l = cleanLead(raw({ replied: true, replied_by: 'Ben@ClearLampAV.com', first_reply_at: '2026-12-15T20:00:00Z' }));
  assert.equal(l.replied, true); assert.equal(l.replied_by, 'ben@clearlampav.com'); assert.equal(l.first_reply_at, '2026-12-15T20:00:00.000Z');
});

test('a sweep adds new threads and leaves known leads as a person left them', () => {
  const known = [{ ...cleanLead(raw()), stage: 'qualified', owner: 'ben@fatfishmedia.com' }];
  const m = mergeSweep(known, {}, { leads: [raw({ summary: 'rewritten' }), raw({ thread_id: '19abc0de999', from_email: 'kim@other.org' })], reply_checks: [] }, [], TODAY);
  assert.equal(m.leads.length, 2); assert.equal(m.added.length, 1);
  assert.equal(m.leads[0].summary, 'Needs a booth.'); assert.equal(m.leads[0].stage, 'qualified');
  assert.equal(m.leads[1].found_on, TODAY);
});

test('a reply check marks a waiting email lead replied and gives a form lead a contacted override', () => {
  const known = [cleanLead(raw())];
  const asked = [{ ref: 'gmail:19abc0de12f', thread_id: '19abc0de12f' }, { ref: 'monday:555', email: 'liz@example.com', since: '2026-12-10' }];
  const checks = [
    { ref: 'gmail:19abc0de12f', replied: true, replied_by: 'richard@fatfishmedia.com', first_reply_at: '2026-12-16T15:00:00Z' },
    { ref: 'monday:555', replied: true, replied_by: 'bubba@fatfishmedia.com', first_reply_at: '2026-12-11T15:00:00Z' },
  ];
  const m = mergeSweep(known, {}, { leads: [], reply_checks: checks }, asked, TODAY);
  assert.equal(m.leads[0].replied, true); assert.equal(m.leads[0].replied_by, 'richard@fatfishmedia.com');
  assert.deepEqual(m.overrides['555'], { stage: 'contacted', note: 'Verified by email: bubba@fatfishmedia.com replied 2026-12-11.', auto: true });
  assert.deepEqual(m.replied, ['gmail:19abc0de12f', 'monday:555']);
  assert.equal(known[0].replied, false);                    // the input is not changed
});

test('a reply check is ignored when it was not asked for, has no staff sender or no date', () => {
  const asked = [{ ref: 'monday:555', email: 'liz@example.com', since: '2026-12-10' }];
  const bad = [
    { ref: 'monday:777', replied: true, replied_by: 'bubba@fatfishmedia.com', first_reply_at: '2026-12-11T15:00:00Z' },
    { ref: 'monday:555', replied: true, replied_by: 'liz@example.com', first_reply_at: '2026-12-11T15:00:00Z' },
    { ref: 'monday:555', replied: true, replied_by: 'bubba@fatfishmedia.com', first_reply_at: null },
    { ref: 'monday:555', replied: false },
  ];
  assert.deepEqual(mergeSweep([], {}, { leads: [], reply_checks: bad }, asked, TODAY).overrides, {});
});

test('a sweep override stands only while Monday has no status and nobody wrote one by hand', () => {
  const items = [{ id: 1, column_values: { status2: null } }, { id: 2, column_values: { status2: 'Confirmed Show' } }, { id: 3, column_values: [{ id: 'status2', text: null }] }, { id: 4, column_values: { status2: { text: '' } } }];
  const auto = { 1: { stage: 'contacted', note: 'a', auto: true }, 2: { stage: 'contacted', note: 'b', auto: true }, 3: { stage: 'contacted', note: 'c', auto: true }, 4: { stage: 'contacted', note: 'd', auto: true }, 9: { stage: 'contacted', note: 'gone', auto: true } };
  const manual = { graded_on: '2026-12-16', grades: { 1: { type: 'genuine' } }, overrides: { 3: { stage: 'lost', lost_reason: 'Outside budget' } } };
  const g = composeGrades(manual, auto, items);
  assert.deepEqual(g.overrides, { 1: { stage: 'contacted', note: 'a' }, 3: { stage: 'lost', lost_reason: 'Outside budget' }, 4: { stage: 'contacted', note: 'd' } });
  assert.deepEqual(g.grades, manual.grades); assert.equal(g.graded_on, '2026-12-16');
  assert.deepEqual(composeGrades({}, {}, items), { grades: {}, overrides: {} });
});
