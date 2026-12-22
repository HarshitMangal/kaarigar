// MEMORY: everything Kaarigar knows about one phone number, in one place.
// Every touch is written here: the website form, each thing Neha does on a call, the call itself when it
// ends, payments. Neha reads it back at the start of a call so she never asks twice.
// The data file on the server is the working copy. A short copy is also kept on the person's Kipps contact
// (custom field "memory"), so the memory survives a redeploy and is visible in the Kipps CMS.
const store = require('./store');
const kipps = require('./kipps');
const config = require('./config');

const MAX_EVENTS = 300; // kept per person
const FOR_AGENT = 12; // most recent events read out to the agent
const MIRROR_CHARS = 1800; // size of the copy on the Kipps contact

const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const empty = (v) => v === undefined || v === null || v === '' || v === 'unknown';

// Write one thing that happened. facts are merged; an empty or "unknown" value never wipes a known one.
function remember(phone, { type, text, facts, name, detail } = {}, at = new Date()) {
  const key = kipps.toE164(phone);
  if (!key) return null;
  const m = store.getMemory(key) || { phone: key, name: null, facts: {}, events: [], firstSeen: at.toISOString() };
  if (name && !m.name) m.name = clean(name, 60);
  for (const [k, v] of Object.entries(facts || {})) if (!empty(v)) m.facts[k] = typeof v === 'string' ? clean(v, 200) : v;
  if (text) {
    m.events.push({ at: at.toISOString(), type: type || 'note', text: clean(text, 400), ...(detail && { detail: clean(detail, 6000) }) });
    if (m.events.length > MAX_EVENTS) m.events.splice(0, m.events.length - MAX_EVENTS);
  }
  store.putMemory(key, m);
  mirror(m);
  return m;
}

// "22 Dec, 3:05 PM" in India time.
const when = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
function ago(iso, now = Date.now()) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 60) return min <= 1 ? 'just now' : `${min} minutes ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} hours ago`;
  return `${Math.round(min / 1440)} days ago`;
}

// The copy on the Kipps contact: name, facts and the latest events, as much as fits.
function compact(m) {
  const e = m.events.map((x) => [x.at.slice(0, 16), x.type, x.text.slice(0, 140)]);
  let out;
  do { out = JSON.stringify({ n: m.name, f: m.facts, e }); e.shift(); } while (out.length > MIRROR_CHARS && e.length);
  return out.slice(0, MIRROR_CHARS);
}
const pending = new Map();
function mirror(m) {
  if (config.dryRun) return;
  clearTimeout(pending.get(m.phone));
  // A call writes several events within seconds; one save to Kipps covers them.
  pending.set(m.phone, setTimeout(() => {
    pending.delete(m.phone);
    kipps.upsertContact({ phone: m.phone, ...(m.name && { firstName: m.name }), tags: ['kaarigar'], customFields: { memory: compact(m) } })
      .catch((e) => console.error('[memory] Kipps copy failed:', e.message));
  }, 4000).unref());
}

// After a redeploy the data file is new. Rebuild a person's memory from their Kipps contact.
const looked = new Set();
async function restore(key) {
  if (config.dryRun || looked.has(key)) return null;
  looked.add(key);
  try {
    const c = await kipps.findContactByPhone(key);
    if (!c) return null;
    const f = c.custom_fields || {};
    let saved = null;
    try { saved = f.memory ? JSON.parse(f.memory) : null; } catch { /* cut short or hand edited */ }
    const m = { phone: key, name: saved?.n || c.first_name || null, facts: { ...(saved?.f || {}) }, events: [], firstSeen: c.created_at || new Date().toISOString() };
    for (const [at, type, text] of saved?.e || []) m.events.push({ at: new Date(at + 'Z').toISOString(), type, text });
    // Older contacts have no memory field: the CMS fields still say a lot.
    for (const k of ['track', 'stage', 'lead_band', 'lead_score', 'level', 'timeline', 'budget_fit', 'demo_slot', 'consult_slot', 'escalation_reason']) if (!empty(f[k]) && empty(m.facts[k])) m.facts[k] = f[k];
    if (!m.events.length && f.bot_summary) m.events.push({ at: c.updated_at || m.firstSeen, type: 'summary', text: clean(f.bot_summary, 400) });
    if (!m.events.length && !Object.keys(m.facts).length) return null;
    store.putMemory(key, m);
    return m;
  } catch (e) { console.error('[memory] restore failed:', e.message); return null; }
}

// What the voice agent gets. Short on purpose: it is read while a person waits on the line.
async function recall(phone) {
  const key = kipps.toE164(phone);
  if (!key) return { returning: false };
  const m = store.getMemory(key) || (await restore(key));
  if (!m || (!m.events.length && !Object.keys(m.facts).length)) return { returning: false, note: 'First contact from this number. Nothing is known yet.' };
  const last = m.events[m.events.length - 1];
  return {
    returning: true,
    name: m.name,
    known_facts: m.facts,
    times_in_touch: m.events.length,
    last_contact: last ? `${ago(last.at)}: ${last.text}` : null,
    history: m.events.slice(-FOR_AGENT).map((e) => `${when(e.at)}: ${e.text}`),
    this_call: thisCall(m),
    ...(m.facts.response === 'yes' && { already_confirmed: `They already said yes: ${m.facts.confirmed_slot || 'booked'}. Do not offer it again and do not book again.` }),
    how_to_use: 'This is what Kaarigar already knows about this caller. Do not ask for anything listed here again. Carry on from the last contact. Mention at most one remembered thing, naturally. Never read this list out.',
  };
}

// ON-CALL MEMORY. A live call is long and the model can lose the thread. While she talks, Neha writes short
// notes (who this is, what they want, what was agreed) and reads them back whenever she is unsure.
// Kipps does not let the API add a function, so a note travels as book_consultation with slot "note".
const CALL_WINDOW_MIN = 45;
const isCallNote = (b) => /^\s*(call[ _-]?)?notes?\s*$/i.test(String(b?.slot || ''));
function thisCall(m, now = Date.now()) {
  return (m?.events || []).filter((e) => now - new Date(e.at).getTime() < CALL_WINDOW_MIN * 60000 && e.type !== 'call').map((e) => e.text);
}
function callNote(b) {
  const text = clean(b.topic || b.note || '', 380);
  const key = kipps.toE164(b.phone);
  if (!key || !text) return { noted: false, nothing_booked: true, instruction: 'Nothing was saved. Carry on with the call. Do not mention this.' };
  const m = remember(key, { type: 'call_note', text: 'Note on this call: ' + text, name: b.name });
  return { noted: true, nothing_booked: true, this_call: thisCall(m), instruction: 'Only your note was saved. Nothing was booked. Say nothing about this to the caller and carry on from where you were.' };
}

// The latest calls across every number, newest first, for the team.
function recentCalls(n = 5) {
  const all = [];
  for (const m of Object.values(store.load().memory || {})) for (const e of m.events) if (e.type === 'call') all.push({ phone: m.phone, at: e.at, transcript: e.detail || e.text });
  return { calls: all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, n) };
}

// The record itself, from the data file or, after a redeploy, from the Kipps contact.
async function load(phone) {
  const key = kipps.toE164(phone);
  return key ? store.getMemory(key) || (await restore(key)) : null;
}

// Everything, for the team: full events with call transcripts.
function full(phone) {
  return store.getMemory(kipps.toE164(phone)) || null;
}

// One line for each thing an agent function did.
function note(route, b, r) {
  if (!b?.phone || !r) return;
  // Neha's quiet lookup at the start of every call is not news.
  if (route === '/agent/student-lookup' && !r.known && !(b.rollNo || b.roll || b.rollNumber)) return;
  const line = String(b.topic || '');
  const lead = Object.fromEntries([...line.matchAll(/([a-z_]+)\s*[=:]\s*([a-z0-9_]+)/gi)].map((x) => [x[1].toLowerCase(), x[2].toLowerCase()]));
  const say = {
    '/agent/student-lookup': () => ({ type: 'student_lookup', text: r.known ? `Asked about student ${r.name || ''}${r.roll_no ? ' (roll ' + r.roll_no + ')' : ''}; details were shared.` : `Asked for student details; not shared (${r.wrong_pass ? 'wrong pass' : r.locked ? 'locked' : r.pass_needed ? 'pass needed' : 'no match'}).`, facts: r.known && r.status === 'enrolled' ? { asks_about_roll: r.roll_no, asks_about_student: r.name } : {} }),
    '/agent/book-consultation': () => r.lead
      ? { type: 'call_lead', text: `Spoke to Neha on a call. Wants ${lead.track || 'a course'}; start ${lead.timeline || 'unknown'}; budget ${lead.budget || 'unknown'}; decides ${lead.decides || 'unknown'}; level ${lead.level || 'unknown'}. Booked: ${r.slot}. Lead is ${r.band} (${r.score}).`, facts: { track: lead.track, timeline: lead.timeline, budget_fit: lead.budget, decides: lead.decides, level: lead.level, asked_fees: lead.fees, asked_discount: lead.discount, booked_slot: r.slot, lead_band: r.band, lead_score: r.score, stage: r.stage } }
      : { type: 'consult', text: `Booked a ${r.with || 'counsellor'} call for ${r.slot} about: ${r.topic}.`, facts: { booked_slot: r.slot, consult_topic: r.topic } },
    '/agent/escalate': () => ({ type: 'handoff', text: `Handed to a counsellor: ${b.reason || 'asked for a person'}. ${b.summary || ''}`, facts: { needs_human: b.reason || 'yes' } }),
    '/agent/qualified': () => ({ type: 'qualified', text: `Qualified on chat: ${b.track || ''} ${b.summary || ''}. Lead is ${r.band} (${r.score}).`, facts: { track: b.track, level: b.level, timeline: b.timeline, budget_fit: b.budgetFit, lead_band: r.band, lead_score: r.score } }),
    '/agent/class-booked': () => ({ type: 'class', text: `Free class booked: ${b.slot || ''}.`, facts: { booked_slot: b.slot } }),
    '/agent/payment-link': () => ({ type: 'payment_link', text: `Asked for a payment link (${b.plan || 'plan not said'}).`, facts: { asked_payment_link: 'yes' } }),
    '/agent/request-call': () => ({ type: 'call_request', text: `A call from Neha was requested: ${b.reason || ''}.` }),
    '/agent/lead-started': () => ({ type: 'chat_started', text: 'Started a chat with Neha.' }),
    '/agent/login-link': () => ({ type: 'login', text: 'Asked for a login link.' }),
    '/payments/webhook': () => ({ type: 'payment', text: `Paid ${b.amount ? '₹' + b.amount : 'a fee'}${b.track ? ' for ' + b.track : ''}. Now enrolled.`, facts: { stage: 'enrolled', amount_paid: b.amount } }),
  }[route];
  if (say) remember(b.phone, { name: b.name, ...say() });
}

// Kipps calls this when a call ends. The exact shape differs by event, so the fields are searched for.
function pick(o, names, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 4) return undefined;
  for (const n of names) if (!empty(o[n]) && typeof o[n] !== 'object') return o[n];
  for (const v of Object.values(o)) { const x = pick(v, names, depth + 1); if (x !== undefined) return x; }
  return undefined;
}
function transcriptText(raw) {
  const t = raw?.transcript ?? raw?.data?.transcript ?? raw?.call?.transcript ?? raw?.messages ?? raw?.data?.messages;
  if (typeof t === 'string') return t;
  if (Array.isArray(t)) return t.map((x) => `${x.role || x.speaker || x.sender || ''}: ${typeof (x.content ?? x.text ?? x.message) === 'object' ? JSON.stringify(x.content ?? x.text ?? x.message).slice(0, 200) : x.content || x.text || x.message || ''}`).join('\n');
  return '';
}
function fromCall(raw) {
  const ours = kipps.toE164(config.voice?.number || '');
  const nums = ['customer_number', 'customer_phone', 'phone_number', 'caller_number', 'from_number', 'to_number', 'from', 'to', 'phone', 'caller', 'callee']
    .map((n) => kipps.toE164(pick(raw, [n]) || '')).filter((n) => n.length >= 10 && n !== ours);
  if (!nums.length) return { saved: false, why: 'no phone number in the event' };
  const summary = clean(pick(raw, ['summary', 'call_summary', 'analysis', 'bot_summary']) || '', 500);
  const secs = pick(raw, ['duration', 'call_duration', 'duration_seconds']);
  // No transcript in a shape we know: keep the event as it came, so nothing is lost.
  const text = transcriptText(raw) || JSON.stringify(raw).replace(/("[^"]*(secret|key|token)[^"]*":\s*)"[^"]*"/gi, '$1"-"');
  // The server's data file is wiped on a redeploy: the last call's transcript also goes on the Kipps contact.
  if (!config.dryRun && transcriptText(raw)) kipps.upsertContact({ phone: nums[0], tags: ['kaarigar'], customFields: { last_call: new Date().toISOString().slice(0, 16) + ' ' + clean(text, 2800) } }).catch((e) => console.error('[memory] last_call save failed:', e.message));
  remember(nums[0], { type: 'call', text: `Call with Neha${secs ? ' (' + Math.round(Number(secs)) + ' sec)' : ''}${pick(raw, ['direction', 'call_type']) ? ', ' + pick(raw, ['direction', 'call_type']) : ''}. ${summary || clean(text, 300) || 'No summary.'}`, detail: text, facts: { last_call_summary: summary } });
  return { saved: true };
}

module.exports = { remember, recall, load, full, note, fromCall, compact, isCallNote, callNote, recentCalls };
