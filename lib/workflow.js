// The Kaarigar sales workflow: TRIGGER -> SAVE -> QUALIFY -> DECIDE -> ACT -> FOLLOW-UP -> ESCALATE.
// Kipps Contacts holds every lead's state (stage, score, next follow-up), so the sales team
// sees everything inside Kipps and this server keeps no sales state of its own.
const config = require('./config');
const kipps = require('./kipps');
const store = require('./store');
const memory = require('./memory');
const { trackById, CURRICULUM, TRACKS, COHORT, WEEK, FACTS, COMPANY } = require('./catalog');
const { scoreForm, scoreLead, escalationReasons } = require('./scoring');

const STAGE = {
  CONTACTED: 'contacted', // welcome sent, waiting for answers
  QUALIFIED: 'qualified', // warm: syllabus sent, nudging toward the free class
  NURTURE: 'nurture', // cold: one soft nudge later
  CLASS_BOOKED: 'demo_booked', // free live class slot confirmed
  PAYMENT_PENDING: 'payment_pending', // payment link shared
  ENROLLED: 'enrolled', // paid
  COUNSELLOR: 'with_counsellor', // a human owns it
  LOST: 'lost',
};
const TAG = 'kaarigar';
const HOUR = 60;
const minutesFrom = (from, m) => new Date(from.getTime() + m * 60_000).toISOString();
const fromNow = (m) => minutesFrom(new Date(), m);
const need = (p) => { if (!p?.phone) throw Object.assign(new Error('phone is required'), { status: 400 }); };
const trackName = (t) => trackById(t)?.name || String(t || '').slice(0, 60);

// A WhatsApp send must never lose the CMS update: failures are reported, not thrown.
async function trySend(actions, label, to, template, params) {
  try {
    await kipps.sendTemplate(to, template, params);
    actions.push(`${label}_sent`);
    return true;
  } catch (e) {
    console.warn(`[kipps] ${template} not sent: ${e.message}`);
    actions.push(`${label}_failed`);
    return false;
  }
}

// Reach a lead. Voice first: the Kipps voice agent rings them and is told why. With WHATSAPP_SEND=true the
// template goes out instead. When no call can be placed the contact is tagged call-due, so a person sees it.
// YES IS FINAL: once a person has confirmed a slot on a call, Neha does not ring that number again and
// does not book it again. The answer lives in the memory store and on the Kipps contact (tag "confirmed").
async function confirmed(phone) {
  const m = await memory.load(phone);
  return m?.facts?.response === 'yes' ? m.facts : null;
}
async function saveYes(p, slot, actions) {
  memory.remember(p.phone, { type: 'confirmed', name: p.name, text: `Said yes on a call: ${slot}. No more calls to this number.`, facts: { response: 'yes', confirmed_slot: slot, confirmed_at: new Date().toISOString() } });
  try {
    await kipps.upsertContact({ phone: p.phone, tags: [TAG, 'confirmed'], customFields: { call_response: 'yes', next_followup_at: '' } });
    actions.push('yes_saved', 'calls_stopped');
  } catch (e) { actions.push('yes_saved_here_only: ' + e.message.slice(0, 60)); }
}

async function reach(actions, label, lead, template, params, reason) {
  if (await confirmed(lead.phone)) { actions.push(`${label}_skipped_already_confirmed`); return false; }
  if (config.whatsapp.send) return trySend(actions, label, lead.phone, template, params);
  try {
    const r = await requestCall({ phone: lead.phone, name: lead.name, reason, track: lead.track });
    actions.push(r.called ? `${label}_call_requested` : `${label}_call_due`);
    return r.called;
  } catch (e) {
    console.warn(`[kipps] ${label} call not placed: ${e.message}`);
    actions.push(`${label}_call_failed`);
    return false;
  }
}
const callDue = (actions) => (actions.some((a) => /_call_(due|failed)$/.test(a)) ? ['call-due'] : []);

// ---------- TRIGGERS + SAVE ----------

// Trigger A: the site's "Book a Free Live Class" form. Neha calls the lead back to confirm and qualify.
async function onNewLead(lead) {
  need(lead);
  const scored = scoreForm(lead);
  const course = trackName(lead.track);
  const actions = [];
  // Already said yes on a call: keep the record as it is, no call-back, no follow-up clock.
  if (await confirmed(lead.phone)) {
    memory.remember(lead.phone, { type: 'website_form', text: 'Filled the form again after confirming. No call placed.' });
    return { stage: STAGE.CLASS_BOOKED, ...scored, actions: ['already_confirmed_no_call'] };
  }
  // The call goes out first and on its own: a slow or failing CMS save must never delay or block it.
  const why = `Booked a free ${course} class on the website. Confirm the slot and qualify.`;
  const calling = reach(actions, 'welcome', lead, config.templates.welcome, [lead.name || 'there', course], why);
  const contact = await kipps.upsertContact({
    phone: lead.phone,
    firstName: lead.name,
    source: 'WORKFLOW_WEBHOOK',
    tags: [TAG, 'new-lead', scored.band],
    customFields: {
      stage: STAGE.CONTACTED,
      course_interest: course,
      class_level: lead.level || '',
      lead_channel: lead.source || 'website_form',
      preferred_language: lead.language || 'hinglish',
      lead_score: scored.score,
      lead_band: scored.band,
      score_reasons: scored.reasons.join('; '),
      followup_count: 0,
      next_followup_at: fromNow(config.followup.firstAfterMin),
    },
  }).catch((e) => { console.error('[lead] contact save failed:', e.message); actions.push('contact_save_failed'); return null; });
  if (contact) actions.push('contact_saved');
  const reached = await calling;
  if (!contact) return { stage: STAGE.CONTACTED, ...scored, actions };
  if (reached) await kipps.upsertContact({ phone: lead.phone, customFields: { last_outreach_at: new Date().toISOString() } });
  else if (callDue(actions).length) await kipps.upsertContact({ phone: lead.phone, tags: [TAG, 'new-lead', scored.band, 'call-due'] });
  return { contactId: contact?.id, stage: STAGE.CONTACTED, ...scored, actions };
}

// Trigger B: someone called the admissions line, or messaged first. The agent calls this at the start.
async function onInboundStarted(p) {
  need(p);
  const contact = await kipps.upsertContact({
    phone: p.phone,
    firstName: p.name,
    source: p.channel === 'whatsapp' ? 'WHATSAPP' : 'WORKFLOW_WEBHOOK',
    tags: [TAG, 'new-lead', 'inbound'],
    customFields: {
      stage: STAGE.CONTACTED,
      lead_channel: p.channel === 'whatsapp' ? 'whatsapp_inbound' : 'voice_inbound',
      preferred_language: p.language || '',
      last_user_reply_at: new Date().toISOString(),
      followup_count: 0,
      next_followup_at: fromNow(config.followup.firstAfterMin),
    },
  });
  return { contactId: contact?.id, stage: STAGE.CONTACTED, actions: ['contact_saved'] };
}

// ---------- QUALIFY + DECIDE + ACT ----------

// The agent calls this once it knows the track, timeline and budget fit.
async function onQualified(q) {
  need(q);
  const scored = scoreLead(q);
  const escalations = escalationReasons(q, scored);
  const course = trackName(q.track || q.course);
  const fields = {
    lead_score: scored.score,
    lead_band: scored.band,
    score_reasons: scored.reasons.join('; '),
    course_interest: course,
    class_level: q.level || q.classLevel || '',
    budget_fit: q.budgetFit || 'unknown',
    timeline: q.timeline || 'unknown',
    deal_value: Number(q.dealValue || trackById(q.track)?.fee || 0),
    preferred_language: q.language || 'hinglish',
    last_user_reply_at: new Date().toISOString(),
    bot_summary: String(q.summary || '').slice(0, 500),
    followup_count: 0,
    ...(q.channel && { lead_channel: q.channel }),
  };
  const actions = [];
  let stage;
  let paymentUrl;
  // Ready to pay and nothing but "hot" needs a human: close it in the chat.
  const readyToPay = q.readyToPay && !escalations.some((e) => e.id !== 'hot_lead');

  if (readyToPay) {
    stage = STAGE.PAYMENT_PENDING;
    paymentUrl = paymentLink(q.phone, q.plan || course);
    fields.payment_link = paymentUrl;
    fields.next_followup_at = fromNow(24 * HOUR);
    actions.push('payment_link_created');
  } else if (escalations.length) {
    stage = STAGE.COUNSELLOR;
    fields.escalation_reason = escalations.map((e) => e.why).join('; ');
    fields.next_followup_at = '';
    await alertCounsellor(actions, q, scored, escalations);
  } else if (scored.band === 'warm') {
    stage = STAGE.QUALIFIED;
    fields.next_followup_at = fromNow(config.followup.firstAfterMin);
    // On a call the agent has already walked through the syllabus, so nothing more is sent now.
    if (config.whatsapp.send) await trySend(actions, 'syllabus', q.phone, config.templates.syllabus, [q.name || 'there', course || 'our courses']);
    else actions.push('syllabus_told_on_call');
  } else {
    stage = STAGE.NURTURE;
    fields.next_followup_at = fromNow(config.followup.secondAfterMin);
    actions.push('added_to_nurture');
  }

  fields.stage = stage;
  const contact = await kipps.upsertContact({
    phone: q.phone,
    firstName: q.name,
    tags: [TAG, scored.band, ...(stage === STAGE.COUNSELLOR ? ['needs-human'] : [])],
    customFields: fields,
  });
  return { contactId: contact?.id, ...scored, stage, escalations, actions, ...(paymentUrl && { payment_url: paymentUrl }) };
}

function paymentLink(phone, plan) {
  const u = new URL(config.payment.baseUrl);
  u.searchParams.set('ref', kipps.toE164(phone));
  if (plan) u.searchParams.set('plan', String(plan).slice(0, 60));
  return u.toString();
}

// The agent calls this when the lead says "how do I pay / seat book karni hai".
async function onPaymentRequested(p) {
  need(p);
  const link = paymentLink(p.phone, p.plan);
  await kipps.upsertContact({
    phone: p.phone,
    tags: [TAG, 'payment-pending'],
    customFields: { stage: STAGE.PAYMENT_PENDING, payment_link: link, followup_count: 0, next_followup_at: fromNow(24 * HOUR) },
  });
  return { stage: STAGE.PAYMENT_PENDING, payment_url: link, actions: ['payment_link_created'] };
}

// Payment gateway webhook (or a manual call): the lead becomes a student on the site too.
async function onPaymentReceived(p) {
  need(p);
  await kipps.upsertContact({
    phone: p.phone,
    tags: [TAG, 'enrolled'],
    customFields: { stage: STAGE.ENROLLED, amount_paid: Number(p.amount || 0), next_followup_at: '' },
  });
  return { stage: STAGE.ENROLLED, actions: ['marked_enrolled'] };
}

// Free live class slot confirmed in chat. A reminder goes out before the class.
async function onClassBooked(d) {
  need(d);
  const at = d.slotAt ? new Date(d.slotAt) : null;
  const valid = at && !Number.isNaN(at.getTime());
  let reminderAt = '';
  if (valid) {
    const dayBefore = new Date(at.getTime() - 24 * HOUR * 60_000);
    const twoHoursBefore = new Date(at.getTime() - 2 * HOUR * 60_000);
    reminderAt = (dayBefore > new Date() ? dayBefore : twoHoursBefore).toISOString();
  }
  await kipps.upsertContact({
    phone: d.phone,
    tags: [TAG, 'class-booked'],
    customFields: {
      stage: STAGE.CLASS_BOOKED,
      demo_slot: d.slot || (valid ? at.toISOString() : ''),
      demo_at: valid ? at.toISOString() : '',
      followup_count: 0,
      next_followup_at: reminderAt,
    },
  });
  return { stage: STAGE.CLASS_BOOKED, reminder_at: reminderAt || null, actions: ['class_saved', ...(reminderAt ? ['reminder_scheduled'] : [])] };
}

// Existing students ask the same WhatsApp number about class, fees and assignments.
// Only the facts the agent needs are returned.
// A student is found by roll number when one is given, otherwise by the phone they write or call from.
// The roll number lets a parent, or one demo phone, ask about any student.
// Asking by roll number needs that student's 4 digit pass, unless the request comes from the student's own phone.
const passTries = new Map(); // roll -> [times of wrong tries]
// One lock for the call and the website: five wrong passes in fifteen minutes close that roll on both.
function checkPass(u, pass, now = Date.now()) {
  const tries = (passTries.get(u.roll) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (tries.length >= 5) return 'locked';
  const given = String(pass ?? '').replace(/\D/g, '');
  if (!given) return 'needed';
  if (given !== u.pass) { tries.push(now); passTries.set(u.roll, tries); return 'wrong'; }
  passTries.delete(u.roll);
  return 'ok';
}
function studentLookup(p) {
  const roll = p?.rollNo ?? p?.roll_no ?? p?.roll ?? p?.rollNumber;
  if (!roll) need(p);
  const u = roll ? store.findUserByRoll(roll) : store.findUserByPhone(kipps.toE164(p.phone));
  if (!u) return roll ? { known: false, reason: 'No student has that roll number. Ask them to repeat it digit by digit.' } : { known: false, reason: 'No student is linked to this phone number. Ask for a roll number and its pass.' };
  if (roll && !(p.phone && kipps.toE164(p.phone) === u.phone)) {
    const r = checkPass(u, p.pass ?? p.pin ?? p.passcode);
    if (r === 'locked') return { known: false, locked: true, reason: 'Too many wrong passes for this roll number. Tell them to try again in 15 minutes.' };
    if (r === 'needed') return { known: false, pass_needed: true, reason: 'Ask for the 4 digit pass for this roll number.' };
    if (r === 'wrong') return { known: false, wrong_pass: true, reason: 'That pass does not match. Ask once more. Do not share any details.' };
  }
  const t = trackById(u.track);
  if (u.status !== 'enrolled') return { known: true, status: 'applicant', name: u.name || null, track: t?.name || null };
  const today = new Date().toISOString().slice(0, 10);
  return {
    known: true,
    how_to_answer: 'Say ONLY the one thing the caller asked for, in one short sentence, once. Do not read out anything else from this record. If they did not ask for anything specific, ask what they want to know: fees, assignments, this week, or the mentor review.',
    status: 'enrolled',
    roll_no: u.roll || null,
    fee_overdue: Boolean(u.fees.nextDue && u.fees.nextAmount > 0 && u.fees.nextDue < today),
    name: u.name,
    track: t?.name,
    batch: u.cohort,
    week: u.week,
    total_weeks: t?.weeks,
    mentor: u.mentor,
    this_week: (CURRICULUM[u.track] || {})[u.week] || [],
    fees: { paid: u.fees.paid, total: u.fees.total, next_amount: u.fees.nextAmount, next_due: u.fees.nextDue },
    assignments: u.assignments.map((a) => ({ title: a.title, due: a.due, status: a.status })),
    last_review: u.lastReview,
  };
}

// ---------- READ: what the agents may look up while talking ----------

// Courses, fees and dates, so no agent ever has to guess a number.
function catalogInfo() {
  return {
    about_kaarigar: COMPANY,
    tracks: TRACKS.map((t) => ({
      id: t.id, name: t.name, about: t.blurb, weeks: t.weeks, teaches: t.stack, for: t.level,
      total_fee: t.fee, monthly: t.monthly, months: t.months, you_build: t.builds,
      // "Week 1: topic, topic. Assignment: ..." for every week of the track.
      week_by_week: Object.entries(CURRICULUM[t.id] || {}).map(([w, x]) => `Week ${w}: ${x.join('. ')}`),
    })),
    next_batch_starts: COHORT.start,
    batch_after_that: COHORT.next,
    class_time: COHORT.time,
    seats_per_batch: COHORT.seats,
    a_normal_week: WEEK,
    ...FACTS,
    how_to_use: 'Say only the one or two facts the caller asked for. Never read out a whole list or a whole syllabus.',
  };
}

// CONSULT: a 15 minute call with a counsellor or mentor, booked by either agent.
// On a call the agent has one function to finish with, so a new lead's answers travel in the topic as a
// lead line: "track=python; timeline=this_month; budget=within; decides=self; level=new".
function leadLine(text) {
  const out = {};
  for (const m of String(text || '').matchAll(/([a-z_]+)\s*[=:]\s*([a-z0-9_]+)/gi)) out[m[1].toLowerCase()] = m[2].toLowerCase();
  return out.track || out.timeline || out.budget ? out : null;
}
// Next Saturday 11 AM IST, the free live class.
function nextFreeClass(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  for (let i = 0; i < 8; i++) {
    const at = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + i, 11, 0) - 330 * 60_000);
    if (new Date(at.getTime() + 330 * 60_000).getUTCDay() === 6 && at > now) return at;
  }
  return null;
}

async function bookConsultation(p) {
  need(p);
  const slot = String(p.slot || '').slice(0, 80);
  if (!slot) throw Object.assign(new Error('slot is required'), { status: 400 });
  const lead = leadLine(p.topic);
  // A mentor slot for a student is a new thing each time. A lead's yes is taken once.
  const yes = p.with === 'mentor' || p.rollNo ? null : await confirmed(p.phone);
  if (yes) return { booked: true, already_booked: true, slot: yes.confirmed_slot, say: `They are already confirmed for ${yes.confirmed_slot}. Tell them the seat is already held. Do not book again. To change it, hand off to a counsellor.`, actions: ['already_confirmed'] };
  if (lead) return voiceLead(p, slot, lead);
  const c = store.addConsult({ phone: kipps.toE164(p.phone), name: p.name || null, roll: p.rollNo || p.roll_no || null, slot, topic: String(p.topic || 'General').slice(0, 200), with: p.with === 'mentor' ? 'mentor' : 'counsellor', createdAt: new Date().toISOString() });
  const actions = ['consult_saved'];
  try {
    await kipps.upsertContact({ phone: p.phone, firstName: p.name, tags: [TAG, 'consult-booked'], customFields: { consult_slot: slot, consult_topic: c.topic } });
    actions.push('contact_updated');
  } catch (e) { actions.push('contact_update_failed: ' + e.message.slice(0, 80)); }
  if (c.with !== 'mentor' && !c.roll) await saveYes(p, slot, actions);
  return { booked: true, slot, with: c.with, topic: c.topic, actions };
}

// A new lead qualified on a call: SAVE the contact, score it, then book the free class or the counsellor call.
async function voiceLead(p, slot, l) {
  const freeClass = /free|class|sat/i.test(slot);
  const q = await onQualified({
    phone: p.phone, name: p.name, track: l.track, level: l.level, timeline: l.timeline, budgetFit: l.budget,
    decisionMaker: l.decides || l.decision_maker, language: l.lang, askedForDemo: freeClass, askedForFees: l.fees === 'yes',
    wantsDiscount: l.discount === 'yes', channel: 'voice_inbound', summary: `Voice call. ${String(p.topic).slice(0, 300)}. Slot: ${slot}`,
  });
  const actions = ['contact_saved', 'lead_scored', ...q.actions];
  let say;
  if (q.stage === STAGE.COUNSELLOR) {
    // Hot, or something only a person can settle: the counsellor owns it, the class slot is kept on the record.
    await kipps.upsertContact({ phone: p.phone, customFields: { demo_slot: freeClass ? slot : '', consult_slot: freeClass ? '' : slot } });
    say = 'Tell them their seat is noted and a counsellor will call them within 30 minutes.';
  } else if (freeClass) {
    const at = nextFreeClass();
    const r = await onClassBooked({ phone: p.phone, slot, slotAt: at && at.toISOString() });
    actions.push(...r.actions);
    say = 'Tell them the free class seat is confirmed for Saturday 11 AM and that the link will be on the website under their login. No more calls from our side.';
  } else {
    store.addConsult({ phone: kipps.toE164(p.phone), name: p.name || null, roll: null, slot, topic: trackName(l.track) || 'Admissions', with: 'counsellor', createdAt: new Date().toISOString() });
    await kipps.upsertContact({ phone: p.phone, tags: [TAG, q.band, 'consult-booked'], customFields: { consult_slot: slot } });
    actions.push('consult_saved');
    say = `Tell them the counsellor call is booked for ${slot}.`;
  }
  await saveYes(p, slot, actions);
  return { booked: true, slot, lead: true, score: q.score, band: q.band, stage: q.stage === STAGE.COUNSELLOR ? q.stage : freeClass ? STAGE.CLASS_BOOKED : q.stage, say, actions };
}

// CALL: ask Kipps to ring this person with the voice agent. The Kipps workflow campaign does the dialling.
async function requestCall(p) {
  need(p);
  const url = config.voice.callWebhookUrl;
  if (!url) return { called: false, why: 'voice calling is not configured' };
  // Kipps campaign webhook trigger: "phone" is required, the rest is mapped onto the contact.
  const phone = '+' + kipps.toE164(p.phone);
  const body = { phone, phone_number: phone, first_name: p.name || '', name: p.name || '', reason: String(p.reason || '').slice(0, 200), track: p.track || '' };
  if (config.dryRun) { kipps.sent.push({ method: 'POST', path: 'voice-call', body }); return { called: true, dryRun: true }; }
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(/kipps\.ai\//.test(url) && config.kipps.authHeader && { Authorization: config.kipps.authHeader }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('Kipps call trigger -> ' + res.status);
  return { called: true };
}

// ---------- ESCALATE ----------

async function onEscalate(e) {
  need(e);
  const reason = e.reason || 'Bot requested human help';
  const actions = [];
  await alertCounsellor(actions, e, { score: e.score ?? '-', band: e.band ?? 'unknown' }, [{ id: 'agent', why: reason }]);
  await kipps.upsertContact({
    phone: e.phone,
    tags: [TAG, 'needs-human'],
    customFields: { stage: STAGE.COUNSELLOR, escalation_reason: reason, bot_summary: String(e.summary || '').slice(0, 500), next_followup_at: '' },
  });
  // Neha only rings the lead again when asked to: on a call they are already talking to her, and a counsellor calls back.
  if (config.voice.callWebhookUrl && e.call === true) {
    try { await requestCall({ phone: e.phone, name: e.name, reason }); actions.push('voice_call_requested'); } catch (err) { actions.push('voice_call_failed: ' + err.message.slice(0, 80)); }
  }
  return { stage: STAGE.COUNSELLOR, reason, actions };
}

async function alertCounsellor(actions, lead, scored, reasons) {
  if (!config.counsellor.phone || !config.whatsapp.send) {
    actions.push('counsellor_flagged_in_cms'); // the needs-human tag, reason and summary in Contacts are the handoff
    return;
  }
  // Template body: "New lead {{1}} ({{2}}), score {{3}}. Reason: {{4}}. Summary: {{5}}"
  await trySend(actions, 'counsellor_alert', config.counsellor.phone, config.templates.counsellorAlert, [
    lead.name || 'Lead',
    kipps.toE164(lead.phone),
    `${scored.score} (${scored.band})`,
    reasons.map((r) => r.why).join(', '),
    String(lead.summary || 'No summary').slice(0, 300),
  ]);
}

// ---------- FOLLOW-UP ----------

// What happens when a lead's next_followup_at comes due, per stage.
const LADDERS = {
  [STAGE.CONTACTED]: [
    { template: 'followup1', next: () => config.followup.secondAfterMin - config.followup.firstAfterMin },
    { template: 'followup2', next: () => 24 * HOUR },
    { stage: STAGE.LOST },
  ],
  [STAGE.QUALIFIED]: [
    { template: 'followup1', next: () => config.followup.secondAfterMin - config.followup.firstAfterMin },
    { template: 'followup2', next: () => 24 * HOUR },
    { stage: STAGE.LOST },
  ],
  [STAGE.NURTURE]: [{ template: 'followup2', next: () => 7 * 24 * HOUR }, { stage: STAGE.LOST }],
  // Asked to pay but did not: one reminder, then a human calls. High intent is never auto-lost.
  [STAGE.PAYMENT_PENDING]: [{ template: 'paymentReminder', next: () => 24 * HOUR }, { escalate: 'Payment link shared 48h ago, not paid' }],
  [STAGE.CLASS_BOOKED]: [{ template: 'classReminder' }],
};
// What Neha is told when a follow-up is a call.
const FOLLOWUP_WHY = {
  followup1: 'First follow-up. Ask if they have questions on the course or fees and offer the free class.',
  followup2: 'Second follow-up. Seats for this week\'s free class are filling. Offer to hold one.',
  paymentReminder: 'Their seat is on hold and the payment is pending. Ask if something is stuck.',
  classReminder: 'Reminder of their free live class. Confirm they are coming or reschedule.',
};
const nextFollowupStep = (stage, count) => { const l = LADDERS[stage]; return l ? l[Math.min(count, l.length - 1)] : null; };

async function runFollowups(now = new Date()) {
  const done = [];
  for (let page = 1; ; page++) {
    const res = await kipps.listContacts({ search: TAG, page });
    for (const c of res?.results || []) {
      const f = c.custom_fields || {};
      if (!f.next_followup_at || new Date(f.next_followup_at) > now) continue;
      // Said yes on a call: nothing more goes out.
      if (f.call_response === 'yes') { await kipps.updateContactFields(c.id, { ...f, next_followup_at: '' }); continue; }
      // The lead replied after our last nudge: the agent is talking to them, so restart the clock.
      const replied = f.last_outreach_at && f.last_user_reply_at && new Date(f.last_user_reply_at) > new Date(f.last_outreach_at);
      if (replied && f.stage === STAGE.CONTACTED) {
        await kipps.updateContactFields(c.id, { ...f, followup_count: 0, next_followup_at: minutesFrom(now, config.followup.firstAfterMin) });
        continue;
      }
      const count = Number(f.followup_count || 0);
      const step = nextFollowupStep(f.stage, count);
      if (!step) continue;
      const name = c.first_name || 'there';
      const actions = [];
      if (step.escalate) {
        await onEscalate({ phone: c.phone_number, name, reason: step.escalate, summary: f.bot_summary, score: f.lead_score, band: f.lead_band });
      } else {
        if (step.template) {
          const params = step.template === 'classReminder' ? [name, f.demo_slot || 'your free class'] : [name];
          await reach(actions, step.template, { phone: c.phone_number, name, track: f.course_interest }, config.templates[step.template], params, FOLLOWUP_WHY[step.template] + (f.course_interest ? ` Track: ${f.course_interest}.` : '') + (step.template === 'classReminder' && f.demo_slot ? ` Slot: ${f.demo_slot}.` : ''));
        }
        await kipps.updateContactFields(c.id, {
          ...f,
          followup_count: count + 1,
          stage: step.stage || f.stage,
          last_outreach_at: now.toISOString(),
          next_followup_at: step.next ? minutesFrom(now, step.next()) : '',
        });
      }
      done.push({ phone: c.phone_number, stage: f.stage, action: step.escalate ? 'escalated' : actions[0] || step.stage });
    }
    if (!res?.next) break;
  }
  return done;
}

// Custom fields the workflow writes. Created once in Kipps if missing.
const FIELDS = [
  ['stage', 'single_select', Object.values(STAGE)], ['lead_score', 'number'], ['lead_band', 'single_select', ['hot', 'warm', 'cold']],
  ['score_reasons', 'text'], ['course_interest', 'text'], ['class_level', 'text'], ['budget_fit', 'text'], ['timeline', 'text'],
  ['preferred_language', 'text'], ['lead_channel', 'text'], ['followup_count', 'number'], ['next_followup_at', 'text'],
  ['last_outreach_at', 'text'], ['last_user_reply_at', 'text'], ['escalation_reason', 'text'], ['bot_summary', 'text'], ['memory', 'text'], ['call_response', 'text'], ['last_call', 'text'],
  ['demo_slot', 'text'], ['demo_at', 'text'], ['deal_value', 'number'], ['payment_link', 'text'], ['amount_paid', 'number'],
];
async function setupCustomFields() {
  if (config.dryRun) return;
  try {
    const have = await kipps.customFieldNames();
    for (const [name, type, options] of FIELDS) if (!have.has(name)) await kipps.createCustomField(name, type, options);
  } catch (e) { console.warn('[kipps] custom fields not checked:', e.message); }
}

module.exports = { reach, STAGE, LADDERS, onNewLead, onInboundStarted, onQualified, onPaymentRequested, onPaymentReceived, onClassBooked, onEscalate, studentLookup, checkPass, catalogInfo, bookConsultation, requestCall, runFollowups, nextFollowupStep, paymentLink, setupCustomFields };
