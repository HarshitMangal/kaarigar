const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-wf-'));
process.env.WEBHOOK_SECRET = 'test-secret';
process.env.COUNSELLOR_PHONE = '919000000009';
process.env.WHATSAPP_SEND = 'true'; // these tests cover the template path; the voice path has its own tests below
const kipps = require('../lib/kipps');
const wf = require('../lib/workflow');
const { scoreForm, scoreLead, escalationReasons } = require('../lib/scoring');
const { server } = require('../server');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
test.beforeEach(() => { kipps.sent.length = 0; });

const writes = () => kipps.sent.filter((c) => c.method !== 'GET');
const templates = () => writes().filter((c) => c.path.includes('send-template')).map((c) => c.body.template_name);
const lastContact = () => writes().filter((c) => c.path.includes('/contacts/')).at(-1).body;
const agent = (p, body, secret = 'test-secret') => fetch(base + p, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kaarigar-Secret': secret }, body: JSON.stringify(body),
});

test('scoring: form gives a first score, qualification gives the band', () => {
  assert.equal(scoreForm({ track: 'fullstack', level: 'new' }).band, 'warm');
  const hot = scoreLead({ track: 'fullstack', budgetFit: 'within', timeline: 'this_week', decisionMaker: 'self', askedForFees: true });
  assert.equal(hot.band, 'hot');
  assert.equal(scoreLead({ budgetFit: 'well_below', timeline: 'later' }).band, 'cold');
  assert.deepEqual(escalationReasons({ wantsDiscount: true }, { band: 'warm' }).map((e) => e.id), ['fee_negotiation']);
});

test('site form: contact saved in Kipps with score, then WhatsApp welcome', async () => {
  const r = await fetch(base + '/api/leads', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Riya', phone: '9876543210', track: 'python', level: 'new', consent: true }),
  });
  assert.equal(r.status, 200);
  await new Promise((done) => setTimeout(done, 50)); // Kipps runs after the reply
  const saved = writes().find((c) => c.path.endsWith('/contacts/contacts/'));
  assert.equal(saved.body.phone_number, '919876543210');
  assert.ok(saved.body.tags.includes('kaarigar'));
  assert.equal(saved.body.custom_fields.stage, 'contacted');
  assert.equal(saved.body.custom_fields.course_interest, 'Python and Data');
  assert.ok(saved.body.custom_fields.next_followup_at);
  assert.deepEqual(templates(), ['kaarigar_welcome']);
});

test('agent functions need the shared secret', async () => {
  assert.equal((await agent('/agent/qualified', { phone_number: '9876543210' }, 'nope')).status, 401);
  assert.equal((await agent('/agent/student-lookup', { phone_number: '9000000001' }, '')).status, 401);
  assert.equal((await agent('/agent/qualified', {})).status, 400);
});

test('qualified: warm gets the syllabus, cold goes to nurture', async () => {
  const warm = await (await agent('/agent/qualified', { phone_number: '9876543210', name: 'Riya', track: 'python', budget_fit: 'within', timeline: 'next_3_months', decision_maker: 'self' })).json();
  assert.equal(warm.stage, 'qualified');
  assert.deepEqual(templates(), ['kaarigar_syllabus']);
  kipps.sent.length = 0;
  const cold = await (await agent('/agent/qualified', { phone_number: '9876543210', budget_fit: 'well_below', timeline: 'later' })).json();
  assert.equal(cold.stage, 'nurture');
  assert.deepEqual(templates(), []);
});

test('qualified: hot or discount goes to a human, ready-to-pay gets a link', async () => {
  const hot = await (await agent('/agent/qualified', { arguments: { phone_number: '9876543210', name: 'Aman', track: 'fullstack', budget_fit: 'within', timeline: 'this_week', decision_maker: 'self', asked_for_fees: true, summary: 'Wants Jan batch' } })).json();
  assert.equal(hot.stage, 'with_counsellor');
  assert.deepEqual(templates(), ['kaarigar_counsellor_alert']);
  assert.ok(lastContact().tags.includes('needs-human'));
  kipps.sent.length = 0;
  const pay = await (await agent('/agent/qualified', { phone_number: '9876543210', track: 'fullstack', budget_fit: 'within', timeline: 'this_week', decision_maker: 'self', ready_to_pay: true })).json();
  assert.equal(pay.stage, 'payment_pending');
  assert.match(pay.payment_url, /ref=919876543210/);
  const neg = await (await agent('/agent/qualified', { phone_number: '9876543210', track: 'dsa', budget_fit: 'slightly_below', timeline: 'this_month', wants_discount: true, ready_to_pay: true })).json();
  assert.equal(neg.stage, 'with_counsellor');
});

test('student lookup answers for an enrolled student only', async () => {
  const s = await (await agent('/agent/student-lookup', { phone_number: '+91 90000 00001' })).json();
  assert.equal(s.status, 'enrolled');
  assert.equal(s.fees.next_amount, 9000);
  assert.equal((await (await agent('/agent/student-lookup', { phone_number: '9812345678' })).json()).known, false);
});

test('payment webhook enrols the lead on the site', async () => {
  const r = await (await agent('/payments/webhook', { phone: '9811111111', track: 'python', amount: 9000 })).json();
  assert.equal(r.stage, 'enrolled');
  assert.equal((await (await agent('/agent/student-lookup', { phone: '9811111111' })).json()).status, 'enrolled');
});

test('follow-up ladder: nudge, nudge, lost; unpaid goes to a human', () => {
  assert.equal(wf.nextFollowupStep('contacted', 0).template, 'followup1');
  assert.equal(wf.nextFollowupStep('contacted', 1).template, 'followup2');
  assert.equal(wf.nextFollowupStep('contacted', 5).stage, 'lost');
  assert.ok(wf.nextFollowupStep('payment_pending', 1).escalate);
  assert.equal(wf.nextFollowupStep('enrolled', 0), null);
});

test('follow-up sweep sends what is due and reschedules', async (t) => {
  const due = new Date(Date.now() - 60_000).toISOString();
  t.mock.method(kipps, 'listContacts', async () => ({ next: null, results: [
    { id: 'a', first_name: 'Riya', phone_number: '919876543210', custom_fields: { stage: 'contacted', followup_count: 0, next_followup_at: due } },
    { id: 'b', first_name: 'Later', phone_number: '919876543211', custom_fields: { stage: 'contacted', followup_count: 0, next_followup_at: new Date(Date.now() + 3600_000).toISOString() } },
    { id: 'c', first_name: 'Pay', phone_number: '919876543212', custom_fields: { stage: 'payment_pending', followup_count: 1, next_followup_at: due } },
  ] }));
  const done = await wf.runFollowups();
  assert.deepEqual(done.map((d) => d.action), ['followup1_sent', 'escalated']);
  const patch = kipps.sent.find((c) => c.method === 'PATCH' && c.path.includes('/a/'));
  assert.equal(patch.body.custom_fields.followup_count, 1);
  assert.ok(new Date(patch.body.custom_fields.next_followup_at) > new Date());
});

test('voice: one phone can ask about any student by roll number, read the catalog and book a consultation', async () => {
  const s = await (await agent('/agent/student-lookup', { roll_no: 'KG-1003', pass: '5586' })).json();
  assert.equal(s.name, 'Imran Qureshi');
  assert.equal(s.fee_overdue, true);
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '1 0 0 4', phone_number: '9000000001', pass: '2 9 4 1' })).json()).name, 'Kavya Nair');
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '1004', phone_number: '9000000001' })).json()).pass_needed, true);
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '1004', pass: '0000' })).json()).wrong_pass, true);
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '1004', phone_number: '9000000004' })).json()).name, 'Kavya Nair');
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '9999' })).json()).known, false);
  const c = await (await agent('/agent/catalog', {})).json();
  assert.ok(c.tracks.length >= 3 && c.tracks[0].total_fee > 0);
  const b = await (await agent('/agent/book-consultation', { phone_number: '9812300000', name: 'Test', slot: 'Sunday 5 PM', topic: 'Which track' })).json();
  assert.equal(b.booked, true);
  assert.equal((await agent('/agent/book-consultation', { phone_number: '9812300000' })).status, 400);
  assert.equal((await (await agent('/agent/request-call', { phone_number: '9812300000' })).json()).called, false);
});

test('memory: every touch is remembered and read back to the voice agent', async () => {
  const first = await (await agent('/agent/student-lookup', { phone_number: '9812311111' })).json();
  assert.equal(first.known, false);
  assert.equal(first.memory.returning, false);
  await agent('/agent/book-consultation', { phone_number: '9812311111', name: 'Meera', slot: 'Saturday 11 AM free class', topic: 'track=python; timeline=this_month; budget=within; decides=self; level=new; fees=yes; discount=no' });
  await agent('/agent/escalate', { phone_number: '9812311111', reason: 'Wants a group plan', summary: 'Three friends want to join together.' });
  const call = await agent('/kipps/call-ended', { data: { customer_number: '+919812311111', duration: 64, summary: 'Asked about Python fees.', transcript: [{ role: 'user', content: 'Fees kitni hai?' }] } });
  assert.equal((await call.json()).saved, true);
  const m = (await (await agent('/agent/student-lookup', { phone_number: '9812311111' })).json()).memory;
  assert.equal(m.returning, true);
  assert.equal(m.name, 'Meera');
  assert.equal(m.known_facts.track, 'python');
  assert.equal(m.known_facts.needs_human, 'Wants a group plan');
  assert.ok(m.history.some((h) => /Asked about Python fees/.test(h)));
  const all = await (await agent('/agent/memory', { phone_number: '9812311111', full: true })).json();
  assert.ok(all.events.some((e) => e.type === 'call' && /Fees kitni hai/.test(e.detail)));
  assert.equal((await agent('/kipps/call-ended', {}, 'wrong')).status, 401);
});

test('on-call memory: a note books nothing and is read back during the same call', async () => {
  const n = await (await agent('/agent/book-consultation', { phone_number: '9812344444', name: 'Ritu', slot: 'note', topic: 'name=Ritu; wants=python for data job; level=new; pending=asked fee' })).json();
  assert.equal(n.noted, true);
  assert.equal(n.booked, undefined);
  assert.ok(n.this_call.some((t) => /wants=python/.test(t)));
  const m = (await (await agent('/agent/student-lookup', { phone_number: '9812344444' })).json()).memory;
  assert.equal(m.name, 'Ritu');
  assert.ok(m.this_call.some((t) => /pending=asked fee/.test(t)));
  assert.equal(m.known_facts.booked_slot, undefined);
  assert.equal(m.already_confirmed, undefined);
});

test('yes is final: after a confirmed slot there is no second booking, no call-back and no follow-up call', async () => {
  const lead = 'track=ai; timeline=next_3_months; budget=within; decides=self; level=some; fees=no; discount=no';
  const first = await (await agent('/agent/book-consultation', { phone_number: '9812322222', name: 'Arjun', slot: 'Saturday 11 AM free class', topic: lead })).json();
  assert.equal(first.booked, true);
  assert.ok(first.actions.includes('calls_stopped'));
  const again = await (await agent('/agent/book-consultation', { phone_number: '9812322222', name: 'Arjun', slot: 'Sunday 5 PM', topic: lead })).json();
  assert.equal(again.already_booked, true);
  assert.equal(again.slot, 'Saturday 11 AM free class');
  const m = (await (await agent('/agent/student-lookup', { phone_number: '9812322222' })).json()).memory;
  assert.equal(m.known_facts.response, 'yes');
  assert.ok(m.already_confirmed);
  const wf = require('../lib/workflow');
  const r = await wf.onNewLead({ phone: '919812322222', name: 'Arjun', track: 'ai', level: 'new' });
  assert.deepEqual(r.actions, ['already_confirmed_no_call']);
  const actions = [];
  assert.equal(await wf.reach(actions, 'followup1', { phone: '919812322222' }, 't', [], 'why'), false);
  assert.deepEqual(actions, ['followup1_skipped_already_confirmed']);
});

test('agent card: random welcome design, booleans sent as text are read as booleans', async () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) seen.add((await (await agent('/agent/card', { kind: 'welcome' })).json()).asset_name);
  assert.ok(seen.size >= 2);
  const c = await (await agent('/agent/card', { kind: 'class' })).json();
  assert.match(c.media_url, /\/cards\/class(-2)?\.png$/);
  // fetch the file from this test's own server, whatever public address the link was built on
  const png = await fetch(base + new URL(c.media_url).pathname);
  assert.equal(png.status, 200);
  assert.match(png.headers.get('content-type'), /image\/png/);
});

// ---------- voice first ----------
const config = require('../lib/config');
const voiceMode = (url, fn) => async () => {
  const before = [config.whatsapp.send, config.voice.callWebhookUrl];
  config.whatsapp.send = false; config.voice.callWebhookUrl = url;
  try { await fn(); } finally { [config.whatsapp.send, config.voice.callWebhookUrl] = before; }
};
const calls = () => kipps.sent.filter((c) => c.path === 'voice-call').map((c) => c.body);

test('voice first: a form lead gets a call from Neha, no template', voiceMode('https://kipps.example/trigger', async () => {
  const r = await wf.onNewLead({ name: 'Riya', phone: '9876500011', track: 'python', level: 'new' });
  assert.deepEqual(r.actions, ['welcome_call_requested', 'contact_saved']); // the call goes out first
  assert.deepEqual(templates(), []);
  assert.equal(calls().length, 1);
  assert.equal(calls()[0].phone_number, '+919876500011');
  assert.match(calls()[0].reason, /free .* class/i);
}));

test('voice first: with no call campaign the contact is tagged call-due', voiceMode('', async () => {
  const r = await wf.onNewLead({ name: 'Riya', phone: '9876500012', track: 'python', level: 'new' });
  assert.ok(r.actions.includes('welcome_call_due'));
  assert.ok(lastContact().tags.includes('call-due'));
  assert.deepEqual(templates(), []);
}));

test('voice first: an inbound call is saved as a voice lead, hot goes to a human in the CMS', voiceMode('https://kipps.example/trigger', async () => {
  await agent('/agent/lead-started', { phone_number: '9876500013', name: 'Kabir', channel: 'voice' });
  assert.equal(lastContact().custom_fields.lead_channel, 'voice_inbound');
  kipps.sent.length = 0;
  const hot = await (await agent('/agent/qualified', { phone_number: '9876500013', name: 'Kabir', track: 'fullstack', budget_fit: 'within', timeline: 'this_week', decision_maker: 'self', asked_for_fees: true })).json();
  assert.equal(hot.stage, 'with_counsellor');
  assert.ok(hot.actions.includes('counsellor_flagged_in_cms'));
  assert.ok(lastContact().tags.includes('needs-human'));
  assert.deepEqual(templates(), []);
  assert.equal(calls().length, 0); // they are already on the call
}));

test('roll and pass log in on the site, and share the lock with the call', async () => {
  const post = (b) => fetch(base + '/api/auth/roll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await post({ roll: '1004', pass: '0000' })).status, 400);
  const ok = await post({ roll: 'KG-1004', pass: '2941' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/i);
  for (let i = 0; i < 5; i++) await post({ roll: '1005', pass: '0000' });
  assert.equal((await post({ roll: '1005', pass: '8063' })).status, 429);
  assert.equal((await (await agent('/agent/student-lookup', { roll_no: '1005', pass: '8063' })).json()).locked, true);
});

test('voice first: a caller qualified on the call is saved, scored and booked through book_consultation', voiceMode('', async () => {
  const warm = await (await agent('/agent/book-consultation', { phone_number: '9876500021', name: 'Meera', slot: 'Saturday 11 AM free class', topic: 'track=python; timeline=next_3_months; budget=slightly_below; decides=self; level=new' })).json();
  assert.equal(warm.band, 'warm');
  assert.equal(warm.stage, 'demo_booked');
  assert.ok(warm.actions.includes('reminder_scheduled'));
  const saved = Object.assign({}, ...writes().filter((w) => w.path.includes('/contacts/')).map((w) => w.body.custom_fields));
  assert.equal(saved.stage, 'demo_booked');
  assert.equal(saved.lead_channel, 'voice_inbound');
  assert.equal(saved.course_interest, 'Python and Data');
  assert.equal(saved.lead_band, 'warm');
  assert.equal(new Date(new Date(saved.demo_at).getTime() + 330 * 60000).getUTCDay(), 6);
  kipps.sent.length = 0;
  const hot = await (await agent('/agent/book-consultation', { phone_number: '9876500022', name: 'Arjun', slot: 'Saturday 11 AM free class', topic: 'track=fullstack, timeline=this_week, budget=within, decides=self, fees=yes' })).json();
  assert.equal(hot.band, 'hot');
  assert.equal(hot.stage, 'with_counsellor');
  assert.ok(writes().some((w) => (w.body.tags || []).includes('needs-human')));
  assert.match(hot.say, /counsellor/);
  kipps.sent.length = 0;
  const plain = await (await agent('/agent/book-consultation', { phone_number: '9876500023', name: 'Dev', slot: 'Sunday 5 PM', topic: 'Fees for my son' })).json();
  assert.equal(plain.lead, undefined);
  assert.equal(plain.topic, 'Fees for my son');
}));
