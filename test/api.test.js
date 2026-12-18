const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-'));
process.env.OTP_DEV = 'true';
const { server } = require('../server');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

const post = (p, body, cookie) => fetch(base + p, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(body), redirect: 'manual',
});

test('app page redirects to login when logged out', async () => {
  const r = await fetch(base + '/app', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/login');
  assert.equal((await fetch(base + '/api/me')).status, 401);
});

test('rejects bad phone numbers', async () => {
  assert.equal((await post('/api/auth/otp', { phone: '12345' })).status, 400);
  assert.equal((await post('/api/auth/otp', { phone: '5876543210' })).status, 400);
});

test('wrong code fails, right code logs in an enrolled student', async () => {
  const r = await post('/api/auth/otp', { phone: '+91 90000 00001' });
  assert.equal(r.status, 200);
  const { devCode } = await r.json();
  assert.match(devCode, /^\d{6}$/);

  const wrong = devCode === '000000' ? '111111' : '000000';
  assert.equal((await post('/api/auth/verify', { phone: '9000000001', code: wrong })).status, 400);

  const ok = await post('/api/auth/verify', { phone: '9000000001', code: devCode });
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie');
  assert.match(cookie, /kg_session=.+HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);

  // a code works only once
  assert.equal((await post('/api/auth/verify', { phone: '9000000001', code: devCode })).status, 400);

  const me = await (await fetch(base + '/api/me', { headers: { Cookie: cookie.split(';')[0] } })).json();
  assert.equal(me.name, 'Aditya Verma');
  assert.equal(me.status, 'enrolled');
  assert.equal(me.track.id, 'fullstack');
  assert.ok(me.nextClass);

  const out = await post('/api/auth/logout', {}, cookie.split(';')[0]);
  assert.equal(out.status, 200);
  assert.equal((await fetch(base + '/api/me', { headers: { Cookie: cookie.split(';')[0] } })).status, 401);
});

test('asking for a new code too soon is refused', async () => {
  assert.equal((await post('/api/auth/otp', { phone: '9811111111' })).status, 200);
  const again = await post('/api/auth/otp', { phone: '9811111111' });
  assert.equal(again.status, 429);
});

test('five wrong tries lock the code', async () => {
  const { devCode } = await (await post('/api/auth/otp', { phone: '9822222222' })).json();
  const wrong = devCode === '000000' ? '111111' : '000000';
  let last;
  for (let i = 0; i < 5; i++) last = await post('/api/auth/verify', { phone: '9822222222', code: wrong });
  assert.equal(last.status, 429);
  assert.equal((await post('/api/auth/verify', { phone: '9822222222', code: devCode })).status, 429);
});

test('a new number becomes an applicant; the apply form saves a lead', async () => {
  const lead = await post('/api/leads', { name: 'Riya Sharma', phone: '9833333333', track: 'python', level: 'new', consent: true });
  assert.equal(lead.status, 200);
  const { devCode } = await (await post('/api/auth/otp', { phone: '9833333333' })).json();
  const ok = await post('/api/auth/verify', { phone: '9833333333', code: devCode });
  const me = await (await fetch(base + '/api/me', { headers: { Cookie: ok.headers.get('set-cookie').split(';')[0] } })).json();
  assert.equal(me.status, 'applicant');
  assert.equal(me.name, 'Riya Sharma');
  assert.equal(me.track.id, 'python');
});

test('lead form rejects missing consent and unknown course', async () => {
  assert.equal((await post('/api/leads', { name: 'A B', phone: '9844444444', track: 'python', level: 'new' })).status, 400);
  assert.equal((await post('/api/leads', { name: 'A B', phone: '9844444444', track: 'cobol', level: 'new', consent: true })).status, 400);
});

test('WhatsApp login link: the agent gets a one-time link, a preview fetch does not use it up, POST logs in once', async () => {
  process.env.WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';
  const cfg = require('../lib/config');
  const saved = [cfg.webhookSecret, cfg.publicUrl];
  cfg.webhookSecret = 'link-secret'; cfg.publicUrl = base;
  try {
    const ask = (body, secret = 'link-secret') => fetch(base + '/agent/login-link', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kaarigar-Secret': secret }, body: JSON.stringify(body) });
    assert.equal((await ask({ phone_number: '9000000004' }, 'nope')).status, 401);
    assert.equal((await ask({})).status, 400);
    const r = await (await ask({ phone_number: '9000000004' })).json();
    assert.ok(r.ok && r.url.startsWith(base + '/l/'));
    const path = r.url.slice(base.length);
    assert.equal((await fetch(base + path)).status, 200); // preview
    assert.equal((await fetch(base + path)).status, 200); // still good
    const login = await fetch(base + path, { method: 'POST', redirect: 'manual' });
    assert.equal(login.headers.get('location'), '/app');
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const me = await (await fetch(base + '/api/me', { headers: { Cookie: cookie } })).json();
    assert.equal(me.name, 'Kavya Nair');
    const again = await fetch(base + path, { method: 'POST', redirect: 'manual' });
    assert.equal(again.headers.get('location'), '/login?link=bad');
    assert.equal((await fetch(base + '/l/short', { redirect: 'manual' })).headers.get('location'), '/login?link=bad');
    const w = await (await fetch(base + '/api/auth/whatsapp')).json();
    assert.ok(w.url.startsWith('https://wa.me/91'));
  } finally { [cfg.webhookSecret, cfg.publicUrl] = saved; }
});

test('demo login is off unless DEMO_LOGIN is set', async () => {
  assert.equal((await post('/api/auth/demo', { roll: '1001' })).status, 404);
  assert.deepEqual((await (await fetch(base + '/api/auth/whatsapp')).json()).demo, []);
});
