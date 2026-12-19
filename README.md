# Kaarigar

A WhatsApp sales agent for a coding school, built on Kipps.AI for the Kipps.AI Agentic AI Hackathon, Season 2 (Sales track).

Kaarigar is a made-up live coding school that teaches in Hinglish. "Neha" is its admissions agent. She answers on WhatsApp and on a phone call, works out how serious a lead is, does the next useful thing, follows up on her own, and hands over to a human when a human is needed. Every lead and every decision is stored in Kipps Contacts, so the sales team works inside Kipps and nowhere else.

Live site: https://kaarigar-production.up.railway.app

![How a lead moves through Kaarigar](docs/architecture.svg)

## The problem

A coaching school gets most of its leads from Instagram and WhatsApp, at night and on weekends, when nobody is at the desk. A lead who waits an hour for a reply has usually messaged two other schools by then. The counsellors who do reply spend most of their day on people who were never going to join, and the ones ready to pay wait in the same queue.

Kaarigar answers in seconds, sorts leads by how likely they are to join, and spends human time only where it changes the outcome.

## What it does

| Step | What happens | Where it lives |
|---|---|---|
| Trigger | A lead messages on WhatsApp, fills the form on the site, or calls | Kipps WhatsApp Agent, Kipps Voice Agent, `/api/leads` |
| Save | The contact is created or updated with a first score and a stage | Kipps Contacts |
| Qualify | Neha asks about track, level, timeline, budget and who decides | Kipps WhatsApp Agent |
| Decide | A 0 to 100 score puts the lead in a band: hot, warm or cold | `lib/scoring.js` |
| Act | Hot: a counsellor is alerted. Warm: syllabus is sent. Ready to pay: a payment link. Cold: nurture | `lib/workflow.js` |
| Follow up | A timer reads `next_followup_at` and sends the next nudge for that stage | `lib/workflow.js`, Kipps templates |
| Escalate | Discount requests, frustration, group deals, "talk to a person" and unpaid links go to a human | Kipps Contacts tag `needs-human`, counsellor alert |

That is more than the three automated steps the hackathon asks for (save, action, follow-up), and each step leaves a record in Contacts.

### Scoring

`scoreLead` adds points for budget fit (up to 30), timeline (up to 30), a clear decision maker (15), a named track (10) and a high-intent question such as fees or a demo (15). 70 and above is hot, 40 and above is warm. The reasons are saved with the score, so a counsellor can see why a lead was ranked the way it was.

### Follow-up ladders

Each stage has its own ladder. A lead's place on it is two fields in Contacts, `followup_count` and `next_followup_at`, so the server keeps no sales state of its own and a restart loses nothing.

| Stage | Ladder |
|---|---|
| contacted, qualified | nudge after 24 hours, a second after 72 hours, then lost |
| nurture | one soft nudge, then lost after a week |
| payment_pending | one reminder after 24 hours, then a human calls. High intent is never auto-lost |
| demo_booked | one reminder: a day before the class, or two hours before if it is sooner than that |

A reply from the lead resets the ladder.

### When a human takes over

A lead goes to a counsellor, whatever the score, when they ask for a person, ask for a discount or scholarship, need a group or company plan, sound frustrated, when the deal is large, when the bot is unsure of its answer, or when a payment link is still unpaid after 48 hours. The counsellor gets the name, number, score, the reasons and a summary of the chat, so the lead never repeats themselves.

### Existing students

The same agent serves enrolled students. "Meri fees kitni baaki hai" on WhatsApp or on a call gets a real answer from the student record. Details are given only for the number the student is writing from, or for a roll number together with its four digit pass. Five wrong tries in fifteen minutes locks that roll.

Login to the dashboard needs no password. The student sends "Login" on WhatsApp and Neha replies with a link that works once, for ten minutes.

## How Kipps.AI is used

**Contacts (CMS).** The single source of truth for every lead. The server creates these custom fields on first run and writes to them at each step: `stage`, `lead_score`, `lead_band`, `score_reasons`, `course_interest`, `class_level`, `budget_fit`, `timeline`, `preferred_language`, `lead_channel`, `followup_count`, `next_followup_at`, `last_outreach_at`, `last_user_reply_at`, `escalation_reason`, `bot_summary`, `demo_slot`, `demo_at`, `deal_value`, `payment_link`, `amount_paid`. Tags mark the band and `needs-human`. API: `/api/v1/contacts/contacts/` and `/api/v1/contacts/custom-fields/`.

**WhatsApp Agent.** "Neha - Kaarigar Admissions" holds the conversation. Its prompt is in [`agent/system-prompt.md`](agent/system-prompt.md). It calls nine API functions on this server, listed in [`agent/functions.md`](agent/functions.md): `lead_started`, `lead_qualified`, `send_payment_link`, `class_booked`, `escalate_to_human`, `student_lookup`, `login_link`, `get_catalog` and `get_card`. Each call carries a shared secret in the `X-Kaarigar-Secret` header.

**WhatsApp templates.** Seven templates for messages the school sends first: welcome, syllabus, two follow-ups, class reminder, payment reminder and counsellor alert. Text is in [`agent/templates.md`](agent/templates.md). Sent through `/integrations/whatsapp-agent/send-template/`.

**Voice Agent.** "Neha - Kaarigar Voice" follows the same rules on a call, with four functions: `student_lookup`, `get_catalog`, `book_consultation` and `escalate_to_human`.

**Assets.** Welcome, class, seat and login cards, plus short videos, are stored in Kipps Assets. `get_card` picks one at random so the first message does not look the same every time.

**Indian language support.** Neha replies in the language the lead writes in: Hinglish, Hindi in Roman script, or English. All lead-facing templates are in Hinglish.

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

runs 20 tests over the workflow and the API, all in dry-run mode.

### Settings

| Variable | What it is |
|---|---|
| `KIPPS_API_KEY` | Kipps API key. Empty means dry run |
| `KIPPS_WHATSAPP_AGENT_UUID` | The WhatsApp agent that sends templates |
| `WEBHOOK_SECRET` | Shared secret the Kipps functions send with each call |
| `SESSION_SECRET` | Signs the login cookie |
| `PUBLIC_URL` | Public address of the site, used in login links |
| `COUNSELLOR_PHONE` | WhatsApp number that gets escalation alerts. Empty means the `needs-human` tag is the handoff |
| `KIPPS_CALL_WEBHOOK_URL` | Trigger URL of a Kipps workflow campaign that places an outbound call. Empty means no calls |
| `DEMO_LOGIN` | `true` shows the seeded demo students on the login page |

Secrets belong in `.env` or the host's settings. `.env` is ignored by git.

### Layout

```
server.js            routes: site, login, dashboard API, /agent/* for Kipps functions
lib/workflow.js      the sales workflow: save, qualify, act, follow up, escalate
lib/scoring.js       lead score, bands and escalation rules
lib/kipps.js         small client for the Kipps REST API
lib/auth.js          link login and sessions
lib/store.js         students, consultations and login links (a JSON file)
agent/               the agent's prompt, functions, templates and knowledge base
public/              landing page, login and student dashboard
test/                workflow and API tests
```

## What works today, and what does not

Checked on the live site on 19 December 2026:

- The form, scoring, contact save, follow-up ladders, student lookup with roll and pass, link login and the dashboard all work, and are covered by tests.
- The Kipps WhatsApp agent receives messages and writes replies, which can be seen in the Kipps Inbox.
- **Replies do not reach the phone yet.** Meta has restricted the WhatsApp Business account until the business is verified (error 131031), which needs company documents a hackathon team does not have. This has been reported to Kipps.
- Because of that, the function calls from inside Kipps, media sending and the full chat have not been seen end to end on a real phone. The same server routes pass when called directly with the secret.
- An authentication template for a login code could not be created from the Kipps dashboard, so login uses a one-time link instead of a code.
- Outbound calls need a Kipps workflow campaign that is not set up yet.
- Payment links are placeholders. No payment gateway is connected.

## A note on the content

Kaarigar is not a real school. The courses, prices, mentors, student stories and the five seeded students are invented for the demo. No real company logos or people are used.

## Credits

Built by Harshit Mangal. The front end and visual design of the site (everything under `public/`) are by COE Hemang, as recorded in [LICENSE](LICENSE). MIT licensed.
