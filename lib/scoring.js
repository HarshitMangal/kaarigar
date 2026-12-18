// Lead scoring. Two passes:
//  1. scoreForm: a first guess from the website form, so a lead is never unscored.
//  2. scoreLead: the real score from the WhatsApp agent's qualification answers.
// Output is a 0-100 score, a band (hot / warm / cold) and the reasons, so a counsellor can see why.
const config = require('./config');

const BUDGET_FIT = { above: 30, within: 25, slightly_below: 10, well_below: 0, unknown: 5 };
const TIMELINE = { this_week: 30, this_month: 20, next_3_months: 10, later: 0, unknown: 5 };
const DECISION_MAKER = { self_and_parent: 15, parent: 15, self: 15, unknown: 5 };
const HOT_AT = 70;
const WARM_AT = 40;
const band = (score) => (score >= HOT_AT ? 'hot' : score >= WARM_AT ? 'warm' : 'cold');

function scoreForm(lead = {}) {
  const reasons = ['booked_free_class(+25)'];
  let score = 25;
  if (lead.track) { score += 10; reasons.push('picked_a_track(+10)'); }
  const level = { working: 10, some: 8, new: 5 }[lead.level] ?? 0;
  if (level) { score += level; reasons.push(`level:${lead.level}(+${level})`); }
  if (lead.profile === 'working' || lead.profile === 'college') { score += 5; reasons.push(`profile:${lead.profile}(+5)`); }
  return { score, band: band(score), reasons };
}

function scoreLead(q = {}) {
  const reasons = [];
  let score = 0;
  const add = (label, pts) => { score += pts; reasons.push(`${label}(+${pts})`); };
  add(`budget:${q.budgetFit || 'unknown'}`, BUDGET_FIT[q.budgetFit] ?? BUDGET_FIT.unknown);
  add(`timeline:${q.timeline || 'unknown'}`, TIMELINE[q.timeline] ?? TIMELINE.unknown);
  add(`decision_maker:${q.decisionMaker || 'unknown'}`, DECISION_MAKER[q.decisionMaker] ?? DECISION_MAKER.unknown);
  if (q.course || q.track) add('need_identified', 10);
  if (q.askedForDemo || q.askedForFees) add('high_intent_question', 15);
  score = Math.max(0, Math.min(100, score));
  return { score, band: band(score), reasons };
}

// Signals that a human counsellor must take over, whatever the score.
const ESCALATION_RULES = [
  { id: 'asked_for_human', test: (q) => q.askedForHuman, why: 'Lead asked to talk to a person' },
  { id: 'fee_negotiation', test: (q) => q.wantsDiscount, why: 'Lead wants a discount or scholarship' },
  { id: 'custom_quote', test: (q) => q.wantsCustomQuote, why: 'Lead needs a custom plan (group or company batch)' },
  { id: 'high_value', test: (q) => Number(q.dealValue || 0) >= config.highValueDeal || Number(q.seats || 1) >= 2, why: 'High-value deal: a senior counsellor should handle it' },
  { id: 'frustrated', test: (q) => q.sentiment === 'negative', why: 'Lead sounds frustrated' },
  { id: 'low_confidence', test: (q) => typeof q.botConfidence === 'number' && q.botConfidence < 0.5, why: 'Bot was not confident in its answer' },
  { id: 'hot_lead', test: (q, s) => s.band === 'hot', why: 'Hot lead: counsellor should call within 30 minutes' },
];
const escalationReasons = (q, scored) => ESCALATION_RULES.filter((r) => r.test(q, scored)).map((r) => ({ id: r.id, why: r.why }));

module.exports = { scoreForm, scoreLead, escalationReasons, HOT_AT, WARM_AT };
