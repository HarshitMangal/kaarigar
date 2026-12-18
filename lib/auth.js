// Phone login with a one-time code sent on WhatsApp.
//
// Flow: POST /api/auth/otp {phone} -> a 6-digit code goes to that WhatsApp number
//       POST /api/auth/verify {phone, code} -> session cookie
//
// Codes are stored hashed, live 5 minutes, allow 5 tries, and a number can ask
// for a new code once every 30 seconds and 5 times an hour.
const crypto = require('node:crypto');

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_MS = 30 * 1000;
const MAX_PER_HOUR = 5;
const MAX_TRIES = 5;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const otps = new Map(); // phone -> { hash, exp, tries, sentAt: [] }
const sessions = new Map(); // token hash -> { userId, exp }

const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');

function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? '91' + d : null;
}

// Returns { code } on success (the caller sends it), or { error, retryIn }.
function issueOtp(phone, now = Date.now()) {
  const rec = otps.get(phone) || { sentAt: [] };
  rec.sentAt = rec.sentAt.filter((t) => now - t < 60 * 60 * 1000);
  const last = rec.sentAt[rec.sentAt.length - 1];
  if (last && now - last < RESEND_MS) return { error: 'wait', retryIn: Math.ceil((RESEND_MS - (now - last)) / 1000) };
  if (rec.sentAt.length >= MAX_PER_HOUR) return { error: 'too_many' };
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  rec.hash = hmac(phone + ':' + code);
  rec.exp = now + OTP_TTL_MS;
  rec.tries = 0;
  rec.sentAt.push(now);
  otps.set(phone, rec);
  return { code };
}

// Returns 'ok' | 'expired' | 'wrong' | 'locked'.
function checkOtp(phone, code, now = Date.now()) {
  const rec = otps.get(phone);
  if (!rec || !rec.hash || now > rec.exp) return 'expired';
  if (rec.tries >= MAX_TRIES) return 'locked';
  rec.tries += 1;
  const want = Buffer.from(rec.hash, 'hex');
  const got = Buffer.from(hmac(phone + ':' + String(code).trim()), 'hex');
  if (want.length === got.length && crypto.timingSafeEqual(want, got)) {
    rec.hash = null; // one use only
    return 'ok';
  }
  return rec.tries >= MAX_TRIES ? 'locked' : 'wrong';
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(hmac(token), { userId, exp: Date.now() + SESSION_TTL_MS });
  return token;
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function sessionUserId(req) {
  const token = readCookie(req, 'kg_session');
  if (!token) return null;
  const key = hmac(token);
  const s = sessions.get(key);
  if (!s) return null;
  if (Date.now() > s.exp) {
    sessions.delete(key);
    return null;
  }
  return s.userId;
}

function destroySession(req) {
  const token = readCookie(req, 'kg_session');
  if (token) sessions.delete(hmac(token));
}

function sessionCookie(req, token, maxAgeSec = SESSION_TTL_MS / 1000) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted;
  return [
    `kg_session=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ');
}

module.exports = { normalizePhone, issueOtp, checkOtp, createSession, sessionUserId, destroySession, sessionCookie };
