# Agent functions (Kipps function calling)

Voice first: the voice agent uses `get_catalog`, `book_consultation`, `student_lookup` and `escalate_to_human`.
A new lead is saved and scored by `book_consultation` when its `topic` is a lead line, see `voice-prompt.md`.
The rest of this file is the WhatsApp agent, which is parked until Meta verifies the number.

Add these to the Kipps WhatsApp agent. Each is an HTTP `POST` to the Kaarigar server with the header
`X-Kaarigar-Secret: <WEBHOOK_SECRET>` (or `?secret=` in the URL). Without the secret the server answers 401.

| Function | URL | When the agent calls it |
|---|---|---|
| `student_lookup` | `/agent/student-lookup` | First message of every chat, to know if this is a student or a new lead |
| `lead_started` | `/agent/lead-started` | First message from someone who is not known yet |
| `lead_qualified` | `/agent/qualified` | It knows the track, the timeline and whether the fee fits |
| `send_payment_link` | `/agent/payment-link` | The lead wants to join or pay |
| `class_booked` | `/agent/class-booked` | A free live class slot was confirmed |
| `get_card` | `/agent/card` | `{ kind }`: welcome, class, seat or login. Returns `asset_name`, `media_url` and `caption`. welcome has three designs and picks one at random |
| `get_catalog` | `/agent/catalog` | Before stating any fee, date or timing |
| `escalate_to_human` | `/agent/escalate` | Human requested, discount, group plan, upset, or unsure |

## `student_lookup`
```json
{ "phone_number": "string, the user's WhatsApp number" }
```
Returns `{ "known": false }` or `{ "known": true, "status": "enrolled", "name", "track", "week", "mentor", "this_week", "fees": { "paid", "total", "next_amount", "next_due" }, "assignments", "last_review" }`.

## `lead_started`
```json
{ "phone_number": "string", "name": "string (optional)", "language": "hindi | hinglish | english" }
```

## `lead_qualified`
```json
{
  "phone_number": "string",
  "name": "string",
  "track": "fullstack | python | dsa | ai",
  "level": "new | some | working",
  "timeline": "this_week | this_month | next_3_months | later | unknown",
  "budget_fit": "above | within | slightly_below | well_below | unknown",
  "decision_maker": "self | parent | self_and_parent | unknown",
  "asked_for_demo": "boolean",
  "asked_for_fees": "boolean",
  "wants_discount": "boolean",
  "wants_custom_quote": "boolean",
  "asked_for_human": "boolean",
  "ready_to_pay": "boolean",
  "seats": "number of people joining",
  "sentiment": "positive | neutral | negative",
  "language": "hindi | hinglish | english",
  "bot_confidence": "number 0-1",
  "summary": "string, 2 lines for the counsellor"
}
```
Returns `score`, `band`, `stage`, `actions`, and `payment_url` when the lead is ready to pay.

## `send_payment_link`
```json
{ "phone_number": "string", "plan": "string, e.g. Full-Stack Web monthly" }
```

## `class_booked`
```json
{ "phone_number": "string", "slot": "Sat 20 Dec, 11 AM", "slot_at": "2026-12-20T11:00:00+05:30" }
```

## `escalate_to_human`
```json
{ "phone_number": "string", "reason": "string", "summary": "string" }
```

## Voice agent (Neha - Kaarigar Voice) and both agents

| Function | URL | When |
|---|---|---|
| `student_lookup` | `/agent/student-lookup` | Now also takes `roll_no` (four digits, e.g. 1003). With a roll number the phone is not needed, so a parent, or one demo phone, can ask about any student |
| `get_catalog` | `/agent/catalog` | Tracks, fees, instalments, batch dates, class time, free class. No arguments |
| `book_consultation` | `/agent/book-consultation` | `{ phone_number, name, slot, topic, with: counsellor or mentor }`. Saves the slot and tags the Kipps contact `consult-booked` |
| `request_call` | `/agent/request-call` | `{ phone_number, name, reason }`. Asks Kipps to ring the person with the voice agent |

Roll lookups need the student's 4 digit `pass` unless `phone_number` is that student's own number. Five wrong passes lock a roll for 15 minutes.
Demo passes: 1001 4417, 1002 7302, 1003 5586, 1004 2941, 1005 8063.

| `login_link` | `/agent/login-link` | `{ phone_number }` of the person who wrote "Login". Returns a one-time `url` to send back as it is |

Demo roll numbers: 1001 Aditya (Full-Stack, week 9), 1002 Sana (AI, fees paid), 1003 Imran (Python, fee overdue, late assignment),
1004 Kavya (DSA, mock interview due), 1005 Harpreet (Full-Stack, week 2). All fictional.

Calls are placed by a Kipps Workflow Campaign: API / Webhook trigger -> Outbound Phone Call (voice agent + number).
Put that trigger's URL in `KIPPS_CALL_WEBHOOK_URL`. `escalate_to_human` then also rings the lead.

## Not called by the agent
- `POST /payments/webhook` `{ "phone", "track", "amount" }`: payment received. Marks the contact enrolled in Kipps and turns the applicant into a student on the site.
- `POST /followups/run`: runs the follow-up sweep now (it also runs on a timer).

## Memory
| Route | What it does |
|---|---|
| `/agent/student-lookup` | Its answer now also has `memory`: what is known about the calling number |
| `/agent/memory` | `{ phone_number }` reads the memory, `{ phone_number, note }` adds a line, `{ phone_number, full: true }` returns every event with call transcripts |
| `/kipps/call-ended` | Set as the voice agent's webhook URL in Kipps. Saves the call summary and transcript to the caller's memory |
