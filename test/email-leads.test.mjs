// test/email-leads.test.mjs — the pure rules of scripts/import-email-leads.mjs (no network, no credentials).
import test from 'node:test';
import assert from 'node:assert/strict';
import { planEmail, dealName } from '../scripts/import-email-leads.mjs';

const lead = (over = {}) => ({ thread_id: '19abc', received: '2026-12-08T17:30:00Z', from_name: 'Pat Lee', from_email: 'Pat@Acme.com', organization: 'Acme Corp', subject: 'RE: Fwd: Booth build for CES',
  summary: 'Needs a booth built.', event_date: '2027-01-06', location: 'Las Vegas', budget: '', kind: 'new_inquiry', replied: false, replied_by: '', first_reply_at: null, outcome_note: '', confidence: 'high', ...over });
const TODAY = '2026-12-16';

test('an unanswered email is a prospect while it can still be won', () => {
  assert.deepEqual(planEmail(lead(), TODAY), { stage: 'prospect', lost_reason: null, note: null, email: 'pat@acme.com', received: '2026-12-08' });
});

test('an unanswered email with a past event, or an old one with no date, closes as outcome not recorded', () => {
  const past = planEmail(lead({ event_date: '2026-12-10' }), TODAY);
  assert.equal(past.stage, 'lost'); assert.equal(past.lost_reason, 'Outcome not recorded');
  assert.equal(planEmail(lead({ event_date: null, received: '2026-09-20T10:00:00Z' }), TODAY).stage, 'lost');
  assert.equal(planEmail(lead({ event_date: null }), TODAY).stage, 'prospect');
});

test('a reply makes it contacted, and a stage in the file wins', () => {
  assert.equal(planEmail(lead({ replied: true }), TODAY).stage, 'contacted');
  const lost = planEmail(lead({ replied: true, stage: 'lost', lost_reason: 'Chose another shop' }), TODAY);
  assert.equal(lost.stage, 'lost'); assert.equal(lost.lost_reason, 'Chose another shop');
  assert.equal(planEmail(lead({ event_date: '2026-12-10', stage: 'qualified' }), TODAY).stage, 'qualified');
  assert.equal(planEmail(lead({ stage: 'won' }), TODAY).skip, 'unknown stage won');
});

test('marked, staff, unconfirmed low-confidence and incomplete entries are skipped', () => {
  assert.equal(planEmail(lead({ skip: 'vendor pitch' }), TODAY).skip, 'vendor pitch');
  assert.equal(planEmail(lead({ from_email: 'someone@fatfishmedia.com' }), TODAY).skip, 'staff or test address');
  assert.equal(planEmail(lead({ confidence: 'low' }), TODAY).skip, 'low confidence, not confirmed');
  assert.equal(planEmail(lead({ confidence: 'low', keep: true }), TODAY).stage, 'prospect');
  assert.equal(planEmail(lead({ from_email: '' }), TODAY).skip, 'no email');
  assert.equal(planEmail(lead({ thread_id: '' }), TODAY).skip, 'no thread id');
});

test('a deal is named for who is asking and what the subject says', () => {
  assert.equal(dealName(lead()), 'Acme Corp: Booth build for CES');
  assert.equal(dealName(lead({ subject: 'Inquiry' })), 'Acme Corp email inquiry');
  assert.equal(dealName(lead({ organization: '', subject: '' })), 'Pat Lee email inquiry');
});
