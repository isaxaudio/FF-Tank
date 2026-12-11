// test/windowdraft.test.cjs — the rules for AI-drafted show-window emails (lib/server/windowdraft.cjs): who the email
// goes to, what the prompt carries, and which answers are refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const { pickContact, buildPrompt, parseDraft, OFFER } = require('../lib/server/windowdraft.cjs');

test('the event owner is picked first; unsubscribed, merged and email-less people never are', () => {
  const people = [
    { id: 'a', name: 'Al', title: 'CFO', email: 'al@x.co' },
    { id: 'b', name: 'Bo', title: 'Director of Events', email: 'bo@x.co', marketing_status: 'unsubscribed' },
    { id: 'c', name: 'Cy', title: 'Senior Event Manager', email: 'cy@x.co' },
    { id: 'd', name: 'Di', title: 'VP Marketing', email: null },
    { id: 'e', name: 'Ed', title: 'Events Lead', email: 'ed@x.co', merged_into_id: 'c' },
  ];
  assert.equal(pickContact(people).id, 'c');
  assert.equal(pickContact([{ id: 'z', title: 'Engineer', email: 'z@x.co' }]).id, 'z', 'anyone with an email beats nobody');
  assert.equal(pickContact([]), null);
});

test('the prompt carries the show, the window\'s offer and the facts Claude may use, and nothing about other clients by name', () => {
  const row = { name: 'RootsTech', venue: 'Salt Palace', city: 'Salt Lake City', angle: 'Venue must change for 2028', companies: { name: 'FamilySearch' }, window: { state: 'planning', edition: '2028-03-04', estimated: false, reason: 'Planning for the 2028-03 edition' } };
  const p = JSON.parse(buildPrompt(row, null));
  assert.equal(p.to, null); assert.equal(p.show.edition, '2028-03-04'); assert.equal(p.offer, OFFER.planning);
  assert.equal(JSON.parse(buildPrompt({ ...row, window: { ...row.window, state: 'debrief' } }, { name: 'Ann', title: 'Event Director' })).offer, OFFER.debrief);
  assert.doesNotMatch(JSON.stringify(p.proof), /WGU|Western Governors|Magellan|Shamrock/);
});

test('answers without JSON, without a body, or far too short or long are refused', () => {
  const body = Array.from({ length: 90 }, (_, i) => `w${i}`).join(' ');
  assert.deepEqual(parseDraft('```json\n' + JSON.stringify({ subject: 'rootstech 2028', body, rationale: 'venue change' }) + '\n```'), { subject: 'rootstech 2028', body, rationale: 'venue change' });
  assert.throws(() => parseDraft('Sure! Here is an email.'), /no JSON/);
  assert.throws(() => parseDraft(JSON.stringify({ subject: 'x', body: '' })), /missing/);
  assert.throws(() => parseDraft(JSON.stringify({ subject: 'x', body: 'too short' })), /words/);
});
