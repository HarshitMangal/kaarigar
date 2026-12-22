# Kaarigar

A voice-first sales agent for a coding school, built on Kipps.AI for the Kipps.AI Agentic AI Hackathon, Season 2 (Sales track).

Kaarigar is a made-up live coding school that teaches in Hinglish. "Neha" is its admissions agent. She picks up the phone at any hour, works out how serious a lead is, books the next step, calls back on her own, and hands over to a human when a human is needed. Every lead and every decision is stored in Kipps Contacts, so the sales team works inside Kipps and nowhere else.

Live site: https://kaarigar-production.up.railway.app
Admissions line (Kipps Voice Agent): +91 22 6423 3269

![How a lead moves through Kaarigar](docs/architecture.svg)

**Why voice first.** The project was built for WhatsApp, and that agent is still in Kipps with its nine functions. Meta then locked the WhatsApp Business number until the business is verified, which needs company documents a hackathon team does not have. Kipps confirmed that a voice-agent demo is fine, so the phone call is now the main channel and WhatsApp is behind one switch (`WHATSAPP_SEND=true`).

## The problem

A coaching school gets most of its leads at night and on weekends, when nobody is at the desk. A lead who waits an hour for a reply has usually called two other schools by then. The counsellors who do reply spend most of their day on people who were never going to join, and the ones ready to pay wait in the same queue.

Kaarigar picks up on the first ring, sorts leads by how likely they are to join, and spends human time only where it changes the outcome.

## What it does

| Step | What happens | Where it lives |
|---|---|---|
| Trigger | A lead calls the admissions line, or fills the form on the site and gets a call back | Kipps Voice Agent, `/api/leads` |
| Qualify | Neha asks about goal, level, track, timeline, budget and who decides | Kipps Voice Agent |
| Save | The contact is created or updated with the answers, a score and a stage | Kipps Contacts |
| Decide | A 0 to 100 score puts the lead in a band: hot, warm or cold | `lib/scoring.js` |
| Act | Hot: handed to a counsellor. Others: a seat in the free class, or a counsellor slot, with a reminder set | `lib/workflow.js` |
| Follow up | A timer reads `next_followup_at` and has Neha call again for that stage | `lib/workflow.js`, Kipps campaign webhook |
| Escalate | Discount requests, frustration, group deals, "talk to a person" and unpaid seats go to a human | Kipps Contacts tag `needs-human` |

That is more than the three automated steps the hackathon asks for (save, action, follow-up), and each step leaves a record in Contacts.

### Scoring

`scoreLead` adds points for budget fit (up to 30), timeline (up to 30), a clear decision maker (15), a named track (10) and a high-intent question such as fees or a demo (15). 70 and above is hot, 40 and above is warm. The reasons are saved with the score, so a counsellor can see why a lead was ranked the way it was.

### Follow-up ladders

Each stage has its own ladder. A lead's place on it is two fields in Contacts, `followup_count` and `next_followup_at`, so the server keeps no sales state of its own and a restart loses nothing.

| Stage | Ladder |
|---|---|
| contacted, qualified | a call after 24 hours, a second after 72 hours, then lost |
| nurture | one soft call, then lost after a week |
| payment_pending | one reminder after 24 hours, then a human calls. High intent is never auto-lost |
| demo_booked | one reminder: a day before the class, or two hours before if it is sooner than that |

Each follow-up is a call from Neha, who is told why she is calling. If no call can be placed, the contact is tagged `call-due` so a person picks it up.

### When a human takes over

A lead goes to a counsellor, whatever the score, when they ask for a person, ask for a discount or scholarship, need a group or company plan, sound frustrated, when the deal is large, when the bot is unsure of its answer, or when a payment link is still unpaid after 48 hours. The contact is tagged `needs-human` and carries the name, number, score, the reasons and a summary of the call, so the lead never repeats themselves.

### Existing students

The same agent serves enrolled students. "Meri fees kitni baaki hai" on a call gets a real answer from the student record. Details are given only for the number the student is calling from, or for a roll number together with its four digit pass.

The website uses the same two things: students log in with their roll number and pass. Five wrong tries in fifteen minutes lock that roll on the call and on the site together.

## How Kipps.AI is used

**Voice Agent.** "Neha - Kaarigar Voice" holds the call. Its prompt is in [`agent/voice-prompt.md`](agent/voice-prompt.md). It calls four API functions on this server: `get_catalog` (tracks, fees and dates, so she never guesses a number), `book_consultation` (saves and scores a new lead, books the free class or a counsellor or mentor slot), `student_lookup` (roll number and pass) and `escalate_to_human`. Each call carries a shared secret in the `X-Kaarigar-Secret` header. The prompt and the speech settings are set through the Kipps API (`/speech/voicebot/`).

**Contacts (CMS).** The single source of truth for every lead. The server creates these custom fields on first run and writes to them at each step: `stage`, `lead_score`, `lead_band`, `score_reasons`, `course_interest`, `class_level`, `budget_fit`, `timeline`, `preferred_language`, `lead_channel`, `followup_count`, `next_followup_at`, `last_outreach_at`, `last_user_reply_at`, `escalation_reason`, `bot_summary`, `demo_slot`, `demo_at`, `deal_value`, `payment_link`, `amount_paid`. Tags mark the band, `needs-human` and `call-due`. API: `/api/v1/contacts/contacts/` and `/api/v1/contacts/custom-fields/`.

**Outbound calls.** Call-backs and follow-ups are placed by a Kipps workflow campaign: the server posts the lead and the reason for the call to the campaign's webhook (`KIPPS_CALL_WEBHOOK_URL`), and the campaign rings the lead with the voice agent.

**WhatsApp Agent.** "Neha - Kaarigar Admissions" is built and connected, with nine functions ([`agent/functions.md`](agent/functions.md)), seven templates ([`agent/templates.md`](agent/templates.md)) and picture and video cards in Kipps Assets. It receives messages and writes replies, which show in the Kipps Inbox. Delivery to the phone is held by Meta, so it is switched off in the workflow by default.

**Indian language support.** Neha speaks Hinglish, follows the caller into Hindi or English, and says fees in words.

## Run it

Node 20.12 or newer. There are no dependencies to install.

```
cp .env.example .env
npm start
```

Open http://localhost:3000. Without `KIPPS_API_KEY` the server runs in dry-run mode: every Kipps call is logged and nothing is sent, which is the safe way to try it.

```
npm test
```

runs 25 tests over the workflow and the API, all in dry-run mode.

### Settings

| Variable | What it is |
|---|---|
| `KIPPS_API_KEY` | Kipps API key. Empty means dry run |
| `KIPPS_WHATSAPP_AGENT_UUID` | The WhatsApp agent that sends templates |
| `WEBHOOK_SECRET` | Shared secret the Kipps functions send with each call |
| `SESSION_SECRET` | Signs the login cookie |
| `PUBLIC_URL` | Public address of the site, used in login links |
| `KIPPS_CALL_WEBHOOK_URL` | Trigger URL of a Kipps workflow campaign that places an outbound call. Empty means leads are tagged `call-due` |
| `VOICE_NUMBER` | The admissions line shown on the site |
| `WHATSAPP_SEND` | `true` sends WhatsApp templates instead of calling. Off by default |
| `COUNSELLOR_PHONE` | WhatsApp number for escalation alerts, used only with `WHATSAPP_SEND=true` |
| `DEMO_LOGIN` | `true` shows the seeded demo students on the login page |

Secrets belong in `.env` or the host's settings. `.env` is ignored by git.

### Layout

```
server.js            routes: site, login, dashboard API, /agent/* for Kipps functions
lib/workflow.js      the sales workflow: save, qualify, act, follow up, escalate
lib/scoring.js       lead score, bands and escalation rules
lib/kipps.js         small client for the Kipps REST API
lib/auth.js          sessions and login
lib/store.js         students, consultations and login links (a JSON file)
agent/               the agent's prompt, functions, templates and knowledge base
public/              landing page, login and student dashboard
test/                workflow and API tests
```

## What works today, and what does not

Checked on 22 December 2026:

- The site, the lead form, scoring, contact save, follow-up ladders, student lookup, roll and pass login and the dashboard work and are covered by tests.
- The voice agent has the new prompt and its four functions, set and read back through the Kipps API.
- A new lead's answers reach the server as one line in the `topic` of `book_consultation` (see [`agent/voice-prompt.md`](agent/voice-prompt.md)), because the Kipps API does not allow adding a function. The server path is tested; how reliably the agent fills the line on a live call still has to be checked by calling.
- Outbound calls need a Kipps workflow campaign that is not set up yet. Until then the form tells the lead to call Neha, and due follow-ups are tagged `call-due`.
- WhatsApp: replies are written but not delivered (Meta error 131031, business verification). Reported to Kipps.
- Payment links are placeholders. No payment gateway is connected.

## A note on the content

Kaarigar is not a real school. The courses, prices, mentors, student stories and the five seeded students are invented for the demo. No real company logos or people are used.

## Credits

Built by Harshit Mangal. The front end and visual design of the site (everything under `public/`) are by COE Hemang, as recorded in [LICENSE](LICENSE). MIT licensed.
