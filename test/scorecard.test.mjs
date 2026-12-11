// test/scorecard.test.mjs — the weekly scorecard (src/lib/scorecard.js): Monday-based weeks, personal email only,
// proposals counted once per deal, targets met or not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, tally, TARGETS } from '../src/lib/scorecard.js';

test('the week starts on Monday, whatever day it is', () => {
  assert.deepEqual(weekOf('2026-12-05'), { start: '2026-11-30', end: '2026-12-07' }, 'Saturday');
  assert.deepEqual(weekOf('2026-12-06'), { start: '2026-11-30', end: '2026-12-07' }, 'Sunday belongs to the week before');
  assert.deepEqual(weekOf('2026-12-07'), { start: '2026-12-07', end: '2026-12-14' }, 'Monday');
  assert.deepEqual(weekOf('2027-01-01'), { start: '2026-12-28', end: '2027-01-04' }, 'across the year');
});

test('only one-to-one sent email counts; a deal moved to proposal twice counts once; targets come from the plan', () => {
  const emails = [{ status: 'sent' }, { status: 'sent' }, { status: 'failed' }, { status: 'sent', sequence_step_id: 's1' }, { status: 'sent', campaign_id: 'c1' }];
  const stages = [{ deal_id: 'd1', to_stage: 'proposal' }, { deal_id: 'd1', to_stage: 'proposal' }, { deal_id: 'd2', to_stage: 'proposal' }];
  const { counts, rows } = tally({ emails, meetings: [{}, {}, {}], deals: [{}], stages, offers: [], inquiries: [{}, {}], answered: 1 });
  assert.equal(counts.emails, 2); assert.equal(counts.proposals, 2); assert.equal(counts.meetings, 3);
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  assert.equal(by.meetings.met, true); assert.equal(by.emails.met, false); assert.equal(by.emails.target, TARGETS.emails);
  assert.equal(by.inquiries.target, null); assert.equal(by.inquiries.detail, '1 answered');
});
