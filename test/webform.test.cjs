// test/webform.test.cjs — website form submissions into the CRM (PR 6): the URL key gates the public endpoint; an
// inquiry creates a contact, a company, an activity and a reply-today task; an RSVP is a touch with no task;
// freelancer and test forms are skipped; a replayed delivery changes nothing; an existing contact only gets blanks
// filled. Credential-free: PostgREST is the in-memory FakeRest.
const test = require('node:test');
const assert = require('node:assert/strict');
const { env, stubFetch, makeReq, makeRes } = require('./helpers.cjs');
const { FakeRest, restRoute } = require('./fakerest.cjs');
const webform = require('../lib/server/webform.cjs');

env();
const hub = require('../api/index.js');
const delivery = (name, data, id = 'sub-1', extra = {}) => ({ triggerType: 'form_submission', payload: { name, id, data, submittedAt: '2026-12-05T17:00:00.000Z', publishedPath: '/contact', ...extra } });
const freshDb = (extra = {}) => new FakeRest({ app_settings: [{ key: 'team', value: ['isaac@example.test'] }], companies: [], contacts: [], activities: [], tasks: [], ...extra });
async function post(db, body, key = webform.formKey()) {
  global.fetch = stubFetch([restRoute(db)]);
  const res = makeRes(); await hub(makeReq({ query: { service: 'webflow-form', key }, body }), res); return res;
}

test('field names are matched by meaning, not by label', () => {
  const a = webform.mapFields({ 'First Name 2': 'Howard', 'Last Name 2': 'Thurman', 'Email 3': 'Howard@Acme.com', 'Phone 3': '801', 'Field 4': 'Commencement for 4,000 in May' });
  assert.deepEqual([a.name, a.email, a.phone], ['Howard Thurman', 'howard@acme.com', '801']);
  assert.deepEqual(a.extra, [['Field 4', 'Commencement for 4,000 in May']], 'a bare Field is not the name when first/last exist');
  const b = webform.mapFields({ Field: 'Georgia Reuter', 'Company-Name': 'WGU', email: 'georgia@wgu.edu', 'Party-Size': '2' });
  assert.deepEqual([b.name, b.company, b.email], ['Georgia Reuter', 'WGU', 'georgia@wgu.edu']);
  assert.equal(webform.classifyForm('Contact Form'), 'inquiry');
  assert.equal(webform.classifyForm('Client Christmas Party RSVP 2026'), 'rsvp');
  assert.equal(webform.classifyForm('Freelancer Christmas Party RSVP 2026'), 'ignore');
});

test('a wrong or missing key is refused before anything is read', async () => {
  const db = freshDb();
  assert.equal((await post(db, delivery('Contact Form', { Email: 'a@b.co' }), 'nope')).statusCode, 401);
  assert.equal((await post(db, delivery('Contact Form', { Email: 'a@b.co' }), null)).statusCode, 401);
  assert.equal(db.table('contacts').length, 0);
});

test('an inquiry creates the contact, the company, the activity and a reply-today task owned by the team lead', async () => {
  const db = freshDb();
  const res = await post(db, delivery('Contact Form', { 'First Name': 'Dana', 'Last Name': 'Cole', Email: 'dana@acmeevents.com', Company: 'Acme Events', Message: 'Annual summit, 1,500 people, Sept 2027, budget $150K' }));
  assert.equal(res.statusCode, 200); assert.equal(res.body.kind, 'inquiry');
  const [c] = db.table('contacts'); const [co] = db.table('companies'); const [a] = db.table('activities'); const [t] = db.table('tasks');
  assert.equal(c.email, 'dana@acmeevents.com'); assert.equal(c.name, 'Dana Cole'); assert.equal(c.marketing_status, 'unknown', 'a form never grants marketing consent');
  assert.equal(co.name, 'Acme Events'); assert.equal(co.domain, 'acmeevents.com'); assert.equal(c.company_id, co.id);
  assert.equal(a.type, 'form_submission'); assert.equal(a.direction, 'in', 'activities_direction_check allows in/out only'); assert.match(a.body, /budget \$150K/);
  assert.match(t.title, /^Reply to website inquiry: Dana Cole, Acme Events/); assert.equal(t.due_date, '2026-12-05'); assert.equal(t.owner, 'isaac@example.test'); assert.equal(t.kind, 'crm');
  const again = await post(db, delivery('Contact Form', { 'First Name': 'Dana', Email: 'dana@acmeevents.com' }));
  assert.equal(again.body.duplicate, true, 'a replayed delivery is a no-op');
  assert.equal(db.table('tasks').length, 1); assert.equal(db.table('activities').length, 1);
});

test('an RSVP from a known contact fills blanks only, matches the company by domain, and creates no task', async () => {
  const db = freshDb({ companies: [{ id: 'co1', name: 'Western Governors University', domain: 'wgu.edu', owner: 'chase@example.test', merged_into_id: null }],
    contacts: [{ id: 'k1', name: 'Georgia Reuter', email: 'georgia.reuter@wgu.edu', title: 'Events Director', phone: null, company_id: null, owner: null, merged_into_id: null }] });
  const res = await post(db, delivery('Client Christmas Party RSVP 2026', { Field: 'G. Reuter', 'Company-Name': 'WGU', email: 'georgia.reuter@wgu.edu', phone: '8018672129', 'Party-Size': '2' }, 'sub-2'));
  assert.equal(res.body.kind, 'rsvp'); assert.equal(res.body.task_id, null);
  const [c] = db.table('contacts');
  assert.equal(c.name, 'Georgia Reuter', 'an existing name is kept'); assert.equal(c.phone, '8018672129'); assert.equal(c.company_id, 'co1');
  assert.equal(db.table('companies').length, 1, 'no duplicate company for "WGU"'); assert.equal(db.table('tasks').length, 0);
  assert.equal(db.table('activities')[0].company_id, 'co1');
});

test('freelancer RSVPs, test submissions and forms without an email are skipped', async () => {
  const db = freshDb();
  assert.equal((await post(db, delivery('Freelancer Christmas Party RSVP 2026', { email: 'crew@gmail.com' }, 's3'))).body.skipped, 'ignored form');
  assert.equal((await post(db, delivery('Contact Form', { Name: 'TEST please delete', Email: 'test@example.com' }, 's4'))).body.skipped, 'test submission');
  assert.equal((await post(db, delivery('Contact Form', { Name: 'No Email' }, 's5'))).body.skipped, 'no email');
  assert.equal(db.table('contacts').length + db.table('activities').length + db.table('tasks').length, 0);
});

test('a gmail address does not create or match a company by domain', async () => {
  const db = freshDb({ companies: [{ id: 'g', name: 'Someone', domain: 'gmail.com', merged_into_id: null }] });
  await post(db, delivery('Contact Form', { Name: 'Pat Lee', Email: 'pat@gmail.com', Message: 'Wedding?' }, 's6'));
  assert.equal(db.table('contacts')[0].company_id, null); assert.equal(db.table('companies').length, 1);
});

test('the webhook address with its key is given to a signed-in person only', async () => {
  const { USER_TOKEN } = require('./helpers.cjs');
  global.fetch = stubFetch([]);
  const anon = makeRes(); await hub(makeReq({ query: { service: 'webflow-form-url' } }), anon);
  assert.equal(anon.statusCode, 401);
  const res = makeRes(); await hub(makeReq({ query: { service: 'webflow-form-url' }, token: USER_TOKEN }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.url, `https://ff-tank.test/api/index?service=webflow-form&key=${webform.formKey()}`);
});
