// Kaarigar course catalog. The site, the dashboard and the WhatsApp agent's
// knowledge base all read from this one list.
const TRACKS = [
  {
    id: 'fullstack',
    name: 'Full-Stack Web',
    stack: 'HTML, CSS, JavaScript, React, Node, Postgres',
    weeks: 24,
    fee: 54000,
    monthly: 9000,
    months: 6,
    level: 'From zero',
    builds: ['A personal site, deployed', 'A WhatsApp-style chat app', 'A booking system with payments'],
    blurb: 'Go from your first HTML tag to a deployed app with logins, a database and payments.',
  },
  {
    id: 'python',
    name: 'Python and Data',
    stack: 'Python, pandas, SQL, charts',
    weeks: 16,
    fee: 36000,
    monthly: 9000,
    months: 4,
    level: 'From zero',
    builds: ['A cricket stats explorer', 'An expense tracker from your bank SMS', 'A sales dashboard'],
    blurb: 'Write Python that answers real questions from real data, then show it as a dashboard.',
  },
  {
    id: 'dsa',
    name: 'DSA for Placements',
    stack: 'Java or C++, 300 problems',
    weeks: 12,
    fee: 24000,
    monthly: 8000,
    months: 3,
    level: 'Knows one language',
    builds: ['300 solved problems, sorted by pattern', '6 timed mock interviews', 'A placement-ready resume'],
    blurb: 'Patterns, not memorising. Weekly mock interviews with a working engineer.',
  },
  {
    id: 'ai',
    name: 'AI Engineering',
    stack: 'Python, LLM APIs, RAG, agents',
    weeks: 12,
    fee: 42000,
    monthly: 14000,
    months: 3,
    level: 'Knows Python',
    builds: ['A chatbot over your own PDFs', 'A WhatsApp agent that books appointments', 'An eval suite for your bot'],
    blurb: 'Build LLM apps that hold up: retrieval, tool calls, agents, and tests that catch bad answers.',
  },
  {
    id: 'kids',
    name: 'Young Coders, Class 6-10',
    stack: 'Scratch, then Python',
    weeks: 20,
    fee: 18000,
    monthly: 4500,
    months: 4,
    level: 'Ages 11-16',
    builds: ['A game in Scratch', 'A quiz app in Python', 'A school science project, coded'],
    blurb: 'Weekend classes where kids make games first and learn the logic along the way.',
  },
];

// What each week covers, for the dashboard. Only the weeks the demo students are in
// are filled; other weeks fall back to the track's stack.
const CURRICULUM = {
  fullstack: {
    8: ['Express routes and middleware', 'Postgres basics: tables and joins', 'Assignment: REST API for notes'],
    9: ['Sessions, cookies and password hashing', 'Login and signup flows', 'Assignment: login page with sessions'],
    10: ['Deploying a Node app', 'Environment variables and secrets', 'Assignment: deploy to Render'],
  },
  ai: {
    5: ['Embeddings and vector search', 'Chunking documents well', 'Assignment: RAG over your own PDFs'],
    6: ['Tool calls and function schemas', 'Building a simple agent loop', 'Assignment: a booking agent'],
  },
};

const COHORT ={ start: '5 Jan 2027', next: '2 Feb 2027', seats: 40, time: '8:00 - 10:00 PM, Mon / Wed / Fri' };

const inr = (n) => '₹' + n.toLocaleString('en-IN');

module.exports = { TRACKS, CURRICULUM, COHORT, inr, trackById: (id) => TRACKS.find((t) => t.id === id) };
