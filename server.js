// Kaarigar web server, no dependencies.
// Pages: /  /login  /app        API: /api/*
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* .env is optional */ }

const store = require('./lib/store');
const auth = require('./lib/auth');
const { TRACKS, CURRICULUM, COHORT, trackById } = require('./lib/catalog');
const memory = require('./lib/memory');
const config = require('./lib/config');
const kipps = require('./lib/kipps');
const wf = require('./lib/workflow');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
// Dev mode returns the login code to the page. Set OTP_DEV=false once the WhatsApp login-code template is approved.
const OTP_DEV = process.env.OTP_DEV === 'true';
// Demo mode lets a visitor open one of the seeded, fictional students without WhatsApp. Never a real account.
const DEMO_LOGIN = process.env.DEMO_LOGIN === 'true';
const isSeeded = (u) => Boolean(u && u.roll && /^9190000000\d\d$/.test(u.phone));
const WA_NUMBER = process.env.WA_NUMBER || '919785671635';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json',
};
const PAGES = { '/': 'index.html', '/login': 'login.html', '/app': 'app.html' };

const LEVELS = new Set(['new', 'some', 'working']);
const LANGS = new Set(['hinglish', 'hindi', 'english']);
const PROFILES = new Set(['college', 'working', 'school', 'break']);

// ---------- helpers ----------
function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 10_000) { reject(new Error('too big')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  const isRaw = typeof body === 'string' || Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isRaw ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...headers,
  });
  res.end(isRaw ? body : JSON.stringify(body));
}

function validateLead(b) {
  const phone = auth.normalizePhone(b.phone);
  const name = String(b.name || '').trim().slice(0, 60);
  if (name.length < 2) return { error: 'Enter your name.' };
  if (!phone) return { error: 'Enter a 10-digit Indian mobile number.' };
  if (!trackById(b.track)) return { error: 'Pick a course.' };
  if (!LEVELS.has(b.level)) return { error: 'Pick how much you have coded.' };
  if (b.consent !== true) return { error: 'Consent to be called is required.' };
  return {
    lead: {
      name, phone, track: b.track, level: b.level,
      language: LANGS.has(b.language) ? b.language : 'hinglish',
      profile: PROFILES.has(b.profile) ? b.profile : null,
      source: String(b.source || 'website').slice(0, 40),
      consent_at: new Date().toISOString(),
    },
  };
}

// Sends the login code on WhatsApp through the Kipps agent (authentication template).
// Returns false when it could not be delivered.
async function deliverOtp(phone, code) {
  console.log(`[otp] ${phone} -> ${OTP_DEV ? code : '******'}`);
  if (config.dryRun) return false;
  try { await kipps.sendTemplate(phone, config.templates.otp, [code]); return true; } catch (e) { console.warn('[otp] WhatsApp delivery failed:', e.message); return false; }
}

// LOGIN LINK: the WhatsApp agent asks for this when someone sends "Login".
function loginLink(b) {
  if (!b.phone) throw Object.assign(new Error('phone_number is required'), { status: 400 });
  // Never built from the request's Host header: that can be forged, and the link is a key.
  const base = config.publicUrl || 'http://localhost:' + PORT;
  const r = auth.issueLink(b.phone);
  if (r.error) return { ok: false, say: 'Too many login links were asked for this number. Please try again in an hour.' };
  return { ok: true, url: base + '/l/' + r.token, valid_minutes: 10, say: 'Send the url exactly as it is. Tell them it works once, for 10 minutes, and not to forward it.' };
}
const LINK_PAGE = (token) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Logging you in - Kaarigar</title><link rel="icon" href="/favicon.svg"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FAF6ED;color:#181F39;font:17px/1.5 system-ui,sans-serif}form{text-align:center;padding:24px}b{display:block;font-size:28px;font-weight:600;letter-spacing:-.02em;margin-bottom:8px}button{margin-top:22px;height:52px;padding:0 28px;border:0;background:#FA6C09;color:#fff;font:inherit;font-weight:600;cursor:pointer}</style></head><body><form method="post" action="/l/${token}"><b>kaarigar</b>Logging you in...<br><button type="submit">Continue</button></form><script>document.forms[0].submit()</script></body></html>`;

// ---------- Kipps agent functions (called by the WhatsApp agent) ----------
// Kipps sends the arguments the model filled in; accept snake_case or camelCase and a nested "arguments" object.
// Picture cards the WhatsApp agent can send. A kind with several designs gets a random one each time.
const CARDS = {
  welcome: [
    ['welcome-1', 'Namaste! Main Neha, Kaarigar se. Aap kya banana seekhna chahte hain?'],
    ['welcome-2', 'Hi! Neha here from Kaarigar. Tell me what you want to build and I will find the right track.'],
    ['welcome-3', 'Namaste, Kaarigar mein swagat hai. Coding pehle ki hai ya bilkul nayi shuruaat?'],
    ['welcome-4', 'Namaste! Main Neha. Batao kya banana hai, main sahi track dhoondh deti hoon.'],
    ['hello-water', 'Namaste! Main Neha, Kaarigar se. Batao, kya banana seekhna hai?', 'mp4'],
    ['hello-water-2', 'Code seekhna hai? Yahin se shuru karte hain. Aap abhi kya karte hain?', 'mp4'],
    ['hello-pixel', 'Namaste! Neha here. Pixel by pixel, line by line. Kya banana hai?', 'mp4'],
    ['welcome-5', 'Hi, Neha here from Kaarigar. Aaj seekho, kal ship karo. Kahan se shuru karein?'],
  ],
  class: [['class', 'Aapki free live class pakki. Saturday 11 AM, link yahin aayega.'], ['class-2', 'Seat pakki! Saturday 11 AM, live. Link isi chat mein aayega.']],
  seat: [['seat', 'Aapki seat 24 ghante ke liye hold par hai.'], ['seat-2', 'Seat hold par hai, 24 ghante tak. Payment link upar hai.']],
  login: [['login', 'Yeh raha aapka login link. Ek baar chalta hai, 10 minute tak.'], ['login-2', 'Tap kijiye aur andar aaiye. Link ek baar chalta hai, 10 minute tak.'], ['login-pixel', 'One tap, you are in. Link ek baar chalta hai, 10 minute tak.', 'mp4']],
};
function card(b) {
  const list = CARDS[String(b.kind || 'welcome').toLowerCase()] || CARDS.welcome;
  const [file, caption, ext = 'png'] = list[Math.floor(Math.random() * list.length)];
  const url = (config.publicUrl || 'http://localhost:' + PORT) + '/cards/' + file + '.' + ext;
  return { ok: true, asset_name: file + '.' + ext, media_type: ext === 'mp4' ? 'video' : 'image', media_url: url, caption };
}

function agentPayload(b = {}) {
  const a = { ...(b.arguments || b.args || {}), ...b };
  const out = {};
  for (const [k, v] of Object.entries(a)) out[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v === 'true' ? true : v === 'false' ? false : v;
  out.phone = auth.normalizePhone(out.phone || out.phoneNumber || out.whatsappNumber || out.from) || undefined;
  return out;
}
const AGENT_ROUTES = {
  '/agent/lead-started': (b) => wf.onInboundStarted(b),
  '/agent/qualified': (b) => wf.onQualified(b),
  '/agent/payment-link': (b) => wf.onPaymentRequested(b),
  '/agent/class-booked': (b) => wf.onClassBooked(b),
  '/agent/escalate': (b) => wf.onEscalate(b),
  '/agent/login-link': (b) => loginLink(b),
  '/agent/student-lookup': (b) => wf.studentLookup(b),
  '/agent/catalog': () => wf.catalogInfo(),
  '/agent/card': (b) => card(b),
  // slot "note" is Neha's on-call memory: it saves a note and books nothing.
  '/agent/book-consultation': (b) => (memory.isCallNote(b) ? memory.callNote(b) : wf.bookConsultation(b)),
  '/agent/request-call': (b) => wf.requestCall(b),
  '/payments/webhook': async (b) => { const r = await wf.onPaymentReceived(b); store.enroll(b.phone, b.track); return r; },
  '/followups/run': () => wf.runFollowups(),
  // MEMORY: read what is known about a number, or add a note to it.
  '/agent/memory': async (b) => { if (b.recent) return memory.recentCalls(Number(b.recent) || 5); if (b.note) memory.remember(b.phone, { type: 'note', text: b.note, name: b.name }); return b.full === true ? memory.full(b.phone) || {} : memory.recall(b.phone); },
};
function agentAuthorized(req, url) {
  if (!config.webhookSecret) return false;
  const a = Buffer.from(String(req.headers['x-kaarigar-secret'] || url.searchParams.get('secret') || ''));
  const b = Buffer.from(config.webhookSecret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Next Mon/Wed/Fri 8 PM IST class from now.
function nextLiveClass(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  for (let i = 0; i < 8; i++) {
    const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + i, 20, 0));
    const startUtc = new Date(d.getTime() - 330 * 60 * 1000);
    if ([1, 3, 5].includes(d.getUTCDay()) && startUtc > now) return startUtc.toISOString();
  }
  return null;
}

function publicUser(u) {
  const t = trackById(u.track);
  const base = {
    name: u.name || null,
    phone: u.phone,
    status: u.status,
    track: t ? { id: t.id, name: t.name, weeks: t.weeks, stack: t.stack, fee: t.fee, monthly: t.monthly, months: t.months } : null,
    cohort: COHORT,
    whatsapp: WA_NUMBER,
    voice: config.voice.number,
    roll: u.roll || null,
  };
  if (u.status !== 'enrolled') return { ...base, level: u.level || null };
  const topics = (CURRICULUM[u.track] || {})[u.week] || [t?.stack || ''];
  return {
    ...base,
    batch: u.cohort,
    week: u.week,
    mentor: u.mentor,
    fees: u.fees,
    assignments: u.assignments,
    lastReview: u.lastReview,
    thisWeek: topics,
    nextClass: nextLiveClass(),
  };
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  try {
    // Lead from the site's apply form.
    if (req.method === 'POST' && p === '/api/leads') {
      const { lead, error } = validateLead(await readJson(req));
      if (error) return send(res, 400, { error });
      store.addLead(lead);
      store.upsertApplicant(lead);
      memory.remember(lead.phone, { type: 'website_form', name: lead.name, text: `Filled the website form for a free ${trackById(lead.track)?.name || lead.track} class. Coding level: ${lead.level}.`, facts: { track: lead.track, level: lead.level, source: 'website form' } });
      // SAVE in Kipps Contacts, score, and send the WhatsApp welcome. Runs after the reply: the lead is
      // already stored here, so a slow or failing Kipps call never holds up or fails the form.
      wf.onNewLead(lead).then((r) => console.log('[lead]', lead.phone, JSON.stringify(r)), (e) => console.error('[lead] Kipps:', e.message));
      return send(res, 200, { ok: true, voice: config.voice.number, callback: Boolean(config.voice.callWebhookUrl) && !config.whatsapp.send });
    }

    // Kipps posts here when a call ends: the summary and transcript go into that caller's memory.
    if (req.method === 'POST' && p === '/kipps/call-ended') {
      if (!agentAuthorized(req, url)) return send(res, 401, { error: 'unauthorized' });
      const raw = await readJson(req);
      console.log('[call-ended] fields:', Object.keys(raw || {}).join(','), '| data:', Object.keys(raw?.data || {}).join(','));
      return send(res, 200, memory.fromCall(raw));
    }

    if (req.method === 'POST' && AGENT_ROUTES[p]) {
      if (!agentAuthorized(req, url)) return send(res, 401, { error: 'unauthorized' });
      const body = agentPayload(await readJson(req));
      try {
        // Read before this request is written down, so a caller's first lookup says "first contact".
        const known = p === '/agent/student-lookup' && body.phone ? await memory.recall(body.phone) : null;
        const result = await AGENT_ROUTES[p](body);
        if (p !== '/agent/memory' && !result.nothing_booked) memory.note(p, body, result);
        if (known) result.memory = known;
        console.log(p, JSON.stringify(result).slice(0, 300));
        return send(res, 200, result);
      } catch (e) {
        console.error(p, e.message);
        return send(res, e.status === 400 ? 400 : 502, { error: e.status === 400 ? e.message : 'Could not complete. Try again.' });
      }
    }

    // Login link from WhatsApp. GET only shows a page (chat apps fetch links for previews); POST logs in.
    if (p.startsWith('/l/')) {
      const token = p.slice(3);
      if (!/^[\w-]{20,60}$/.test(token)) return send(res, 302, '', { Location: '/login?link=bad' });
      if (req.method === 'GET') {
        if (!auth.peekLink(token)) return send(res, 302, '', { Location: '/login?link=bad' });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
        return res.end(LINK_PAGE(token));
      }
      if (req.method === 'POST') {
        const phone = auth.useLink(token);
        if (!phone) return send(res, 302, '', { Location: '/login?link=bad' });
        const user = store.findUserByPhone(phone) || store.upsertApplicant({ phone });
        return send(res, 302, '', { Location: '/app', 'Set-Cookie': auth.sessionCookie(req, auth.createSession(user.id)) });
      }
    }

    if (req.method === 'GET' && p === '/api/auth/whatsapp') {
      return send(res, 200, { url: 'https://wa.me/' + config.whatsappNumber + '?text=' + encodeURIComponent('Login'), number: config.whatsappNumber, voice: config.voice.number, demo: DEMO_LOGIN ? store.load().users.filter(isSeeded).map((u) => ({ roll: u.roll, pass: u.pass, name: u.name, track: trackById(u.track)?.name || '', week: u.week })) : [] });
    }

    if (req.method === 'POST' && p === '/api/auth/demo') {
      const u = DEMO_LOGIN && store.findUserByRoll((await readJson(req)).roll);
      if (!isSeeded(u)) return send(res, 404, { error: 'No demo student with that roll number.' });
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(req, auth.createSession(u.id)) });
    }

    // Roll number and pass: the same two things Neha asks for on a call.
    if (req.method === 'POST' && p === '/api/auth/roll') {
      const b = await readJson(req);
      const u = store.findUserByRoll(b.roll);
      if (!u || !/^\d{4}$/.test(String(b.pass || ''))) return send(res, 400, { error: 'Enter your roll number and 4 digit pass.' });
      const r = wf.checkPass(u, b.pass);
      if (r === 'locked') return send(res, 429, { error: 'Too many wrong tries for this roll number. Try again in 15 minutes.' });
      if (r !== 'ok') return send(res, 400, { error: 'Roll number and pass do not match.' });
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(req, auth.createSession(u.id)) });
    }

    if (req.method === 'POST' && p === '/api/auth/otp') {
      const phone = auth.normalizePhone((await readJson(req)).phone);
      if (!phone) return send(res, 400, { error: 'Enter a 10-digit Indian mobile number.' });
      const r = auth.issueOtp(phone);
      if (r.error === 'wait') return send(res, 429, { error: `Wait ${r.retryIn}s before asking for a new code.`, retryIn: r.retryIn });
      if (r.error) return send(res, 429, { error: 'Too many codes for this number. Try again in an hour.' });
      const delivered = await deliverOtp(phone, r.code);
      if (!delivered && !OTP_DEV) return send(res, 502, { error: 'Could not send the code on WhatsApp. Try again in a minute.' });
      return send(res, 200, { ok: true, ...(OTP_DEV ? { devCode: r.code } : {}) });
    }

    if (req.method === 'POST' && p === '/api/auth/verify') {
      const body = await readJson(req);
      const phone = auth.normalizePhone(body.phone);
      if (!phone || !/^\d{6}$/.test(String(body.code || ''))) return send(res, 400, { error: 'Enter the 6-digit code.' });
      const result = auth.checkOtp(phone, body.code);
      if (result === 'expired') return send(res, 400, { error: 'That code has expired. Ask for a new one.' });
      if (result === 'locked') return send(res, 429, { error: 'Too many wrong tries. Ask for a new code.' });
      if (result === 'wrong') return send(res, 400, { error: 'Wrong code. Check WhatsApp and try again.' });
      const user = store.findUserByPhone(phone) || store.upsertApplicant({ phone });
      const token = auth.createSession(user.id);
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(req, token) });
    }

    if (req.method === 'POST' && p === '/api/auth/logout') {
      auth.destroySession(req);
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(req, '', 0) });
    }

    if (req.method === 'GET' && p === '/api/me') {
      const id = auth.sessionUserId(req);
      const user = id && store.findUserById(id);
      if (!user) return send(res, 401, { error: 'Not logged in.' });
      return send(res, 200, publicUser(user), { 'Cache-Control': 'no-store' });
    }

    if (req.method === 'GET' && p === '/api/tracks') return send(res, 200, { tracks: TRACKS, cohort: COHORT });
    if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true });

    if (req.method === 'GET') {
      // Logged-in visitors skip the login page; logged-out ones can't see the app.
      if (p === '/login' && auth.sessionUserId(req)) return send(res, 302, '', { Location: '/app' });
      if (p === '/app' && !auth.sessionUserId(req)) return send(res, 302, '', { Location: '/login' });
      const rel = PAGES[p] || p;
      const file = path.normalize(path.join(PUBLIC, rel));
      if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden');
      return fs.readFile(file, (err, buf) => {
        if (err) return send(res, 404, 'Not found');
        const ext = path.extname(file);
        const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream' };
        if (['.webp', '.jpg', '.png', '.svg', '.ico', '.mp4'].includes(ext)) headers['Cache-Control'] = 'public, max-age=604800';
        if (['.html', '.css', '.js', '.svg'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
          headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
          return send(res, 200, zlib.gzipSync(buf), headers);
        }
        send(res, 200, buf, headers);
      });
    }

    send(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    if (!res.headersSent) send(res, 400, { error: 'Invalid request.' });
    console.error(err.message);
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Kaarigar on http://localhost:${PORT}  (OTP dev mode: ${OTP_DEV}, Kipps: ${config.dryRun ? 'dry run' : 'live'})`);
    wf.setupCustomFields();
    // FOLLOW-UP: sweep Kipps Contacts for leads whose next_followup_at is due.
    setInterval(() => wf.runFollowups().then((d) => d.length && console.log('[followups]', JSON.stringify(d)), (e) => console.error('[followups]', e.message)), config.followup.intervalMin * 60_000).unref();
  });
}
module.exports = { server, validateLead, nextLiveClass };
