// Tiny JSON-file store for users and leads. Good enough for a demo on one server.
// The source of truth for the sales workflow is Kipps Contacts; this file only keeps
// what the website itself needs (logins and the student dashboard).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { trackById, COHORT } = require('./catalog');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');

// Demo students so the logged-in dashboard has something real to show.
// 90000 0000x numbers are not real phone numbers.
function seed() {
  return {
    users: [
      {
        id: 'u_aditya',
        roll: '1001',
        pass: '4417',
        phone: '919000000001',
        name: 'Aditya Verma',
        status: 'enrolled',
        track: 'fullstack',
        cohort: 'Oct 2026',
        week: 9,
        mentor: 'Neha',
        fees: { total: 54000, paid: 27000, instalments: 6, paidCount: 3, nextAmount: 9000, nextDue: '2027-01-10' },
        assignments: [
          { title: 'Login page with sessions', due: '2026-12-19', status: 'in review', note: 'Neha left 3 comments' },
          { title: 'REST API for notes', due: '2026-12-12', status: 'done', note: 'Score 9/10' },
          { title: 'Deploy to Render', due: '2026-12-26', status: 'open', note: '' },
        ],
        lastReview: 'Good split of routes. Move the password check into its own function and add a test for a wrong password.',
        createdAt: '2026-10-05T10:00:00Z',
      },
      {
        id: 'u_sana',
        roll: '1002',
        pass: '7302',
        phone: '919000000002',
        name: 'Sana Khan',
        status: 'enrolled',
        track: 'ai',
        cohort: 'Nov 2026',
        week: 5,
        mentor: 'Rohit',
        fees: { total: 42000, paid: 42000, instalments: 1, paidCount: 1, nextAmount: 0, nextDue: null },
        assignments: [
          { title: 'RAG over your own PDFs', due: '2026-12-20', status: 'open', note: '' },
          { title: 'Prompt eval with 20 cases', due: '2026-12-13', status: 'done', note: 'Score 8/10' },
        ],
        lastReview: 'Your retrieval works. Chunks are too big: try 500 tokens with overlap and compare answers.',
        createdAt: '2026-11-02T10:00:00Z',
      },
      {
        id: 'u_imran',
        roll: '1003',
        pass: '5586',
        phone: '919000000003',
        name: 'Imran Qureshi',
        status: 'enrolled',
        track: 'python',
        cohort: 'Nov 2026',
        week: 6,
        mentor: 'Rohit',
        fees: { total: 36000, paid: 9000, instalments: 4, paidCount: 1, nextAmount: 9000, nextDue: '2026-12-15' },
        assignments: [
          { title: 'Clean a messy sales CSV with pandas', due: '2026-12-17', status: 'open', note: 'Two days late' },
          { title: 'SQL joins worksheet', due: '2026-12-10', status: 'done', note: 'Score 7/10' },
        ],
        lastReview: 'Your joins are right. Name your columns before you merge, half your bugs come from that.',
        createdAt: '2026-11-04T10:00:00Z',
      },
      {
        id: 'u_kavya',
        roll: '1004',
        pass: '2941',
        phone: '919000000004',
        name: 'Kavya Nair',
        status: 'enrolled',
        track: 'dsa',
        cohort: 'Oct 2026',
        week: 11,
        mentor: 'Neha',
        fees: { total: 24000, paid: 24000, instalments: 3, paidCount: 3, nextAmount: 0, nextDue: null },
        assignments: [
          { title: 'Mock interview 3: trees', due: '2026-12-21', status: 'open', note: 'Slot Sunday 5 PM' },
          { title: 'Sliding window set', due: '2026-12-14', status: 'done', note: 'Score 10/10' },
        ],
        lastReview: 'Fast and clean. Say your approach out loud before you type, interviewers mark that.',
        createdAt: '2026-10-06T10:00:00Z',
      },
      {
        id: 'u_harpreet',
        roll: '1005',
        pass: '8063',
        phone: '919000000005',
        name: 'Harpreet Singh',
        status: 'enrolled',
        track: 'fullstack',
        cohort: 'Dec 2026',
        week: 2,
        mentor: 'Neha',
        fees: { total: 54000, paid: 9000, instalments: 6, paidCount: 1, nextAmount: 9000, nextDue: '2027-01-05' },
        assignments: [
          { title: 'Your first page, deployed', due: '2026-12-22', status: 'open', note: '' },
        ],
        lastReview: 'No review yet. Your first one comes after the week 2 assignment.',
        createdAt: '2026-12-07T10:00:00Z',
      },
    ],
    leads: [],
    consults: [],
    memory: {},
  };
}

let db = null;

function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    db = seed();
    save();
    return db;
  }
  // Older data files: add the demo students and roll numbers they were written without.
  let changed = false;
  for (const s of seed().users) {
    const u = db.users.find((x) => x.id === s.id);
    if (!u) { db.users.push(s); changed = true; } else { if (!u.roll) { u.roll = s.roll; changed = true; } if (!u.pass) { u.pass = s.pass; changed = true; } }
  }
  if (!db.consults) { db.consults = []; changed = true; }
  if (!db.memory) { db.memory = {}; changed = true; }
  if (changed) save();
  return db;
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

function findUserByPhone(phone) {
  return load().users.find((u) => u.phone === phone) || null;
}

// "KG-1003", "kg 1003", "one zero zero three" typed as 1003: only the digits matter.
function findUserByRoll(roll) {
  const d = String(roll || '').replace(/\D/g, '');
  return d ? load().users.find((u) => u.roll === d) || null : null;
}

// Next free roll number for a student who has just paid.
function nextRoll() {
  return String(Math.max(1000, ...load().users.map((u) => Number(u.roll) || 0)) + 1);
}

function addConsult(c) {
  const d = load();
  d.consults.push(c);
  save();
  return c;
}

// MEMORY: one record per phone number, see lib/memory.js.
function getMemory(phone) {
  return (load().memory || {})[phone] || null;
}
function putMemory(phone, m) {
  const d = load();
  (d.memory ||= {})[phone] = m;
  save();
}

function findUserById(id) {
  return load().users.find((u) => u.id === id) || null;
}

// Someone who logs in or applies without an account becomes an applicant.
function upsertApplicant({ phone, name, track, level, language, profile }) {
  const d = load();
  let u = d.users.find((x) => x.phone === phone);
  if (!u) {
    u = { id: 'u_' + crypto.randomBytes(6).toString('hex'), phone, status: 'applicant', createdAt: new Date().toISOString() };
    d.users.push(u);
  }
  if (name && !u.name) u.name = name;
  if (u.status === 'applicant') {
    if (track) u.track = track;
    if (level) u.level = level;
    if (profile) u.profile = profile;
  }
  if (language) u.language = language;
  save();
  return u;
}

function addLead(lead) {
  const d = load();
  d.leads.push(lead);
  save();
}

// Paid: the applicant becomes a student and gets the dashboard.
function enroll(phone, track) {
  const u = upsertApplicant({ phone, track });
  if (u.status === 'enrolled') return u;
  const t = trackById(u.track) || trackById('fullstack');
  Object.assign(u, {
    roll: nextRoll(), pass: String(require('node:crypto').randomInt(1000, 10000)), status: 'enrolled', track: t.id, cohort: COHORT.start.replace(/^\d+ /, ''), week: 1, mentor: 'Neha',
    fees: { total: t.fee, paid: t.monthly, instalments: t.months, paidCount: 1, nextAmount: t.monthly, nextDue: null },
    assignments: [], lastReview: '',
  });
  save();
  return u;
}

module.exports = { load, findUserByPhone, findUserByRoll, addConsult, findUserById, upsertApplicant, addLead, enroll, getMemory, putMemory };
