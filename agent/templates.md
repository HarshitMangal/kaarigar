# WhatsApp templates

Created in Kipps (agent > Template) for +91 97856 71635 on 17 Dec 2026 and submitted to Meta.
Until a template is approved, the workflow still saves and updates the contact; only that message is skipped.

| Name | Category | Language | Body |
|---|---|---|---|
| `kaarigar_welcome` | Marketing | Hindi | Namaste {{1}}! Kaarigar se Neha. Aapne {{2}} ki free live class book ki hai. Ek chhota sawaal: aapne pehle kabhi code likha hai? |
| `kaarigar_syllabus` | Marketing | Hindi | Hi {{1}}, {{2}} ka poora syllabus aur fees ki details taiyaar hain. Reply SYLLABUS to hum abhi bhej denge. Free live class ka slot bhi hold kar doon? |
| `kaarigar_followup_1` | Marketing | Hindi | Hi {{1}}, Kaarigar se Neha. Bas check kar rahi thi. Course ya fees ke baare mein koi sawaal ho to yahin reply kar do. |
| `kaarigar_followup_2` | Marketing | Hindi | Hi {{1}}, is hafte ki free live coding class ki seats bhar rahi hain. Aapke liye ek seat hold kar doon? Reply YES. |
| `kaarigar_class_reminder` | Utility | Hindi | Reminder {{1}}: aapki Kaarigar free live class {{2}} ko hai. Aa rahe ho na? Reply YES ya RESCHEDULE. |
| `kaarigar_payment_reminder` | Utility | Hindi | Hi {{1}}, aapki Kaarigar seat abhi hold par hai. Payment mein koi dikkat ho to yahin reply karein, hum help karenge. |
| `kaarigar_counsellor_alert` | Utility | English (US) | New Kaarigar lead {{1}} ({{2}}), score {{3}}. Reason: {{4}}. Summary: {{5}}. Please call within 30 minutes. |

## Not created: `kaarigar_login_code` (Authentication)
Kipps' template form always sends a free-text body, and Meta refuses that for authentication templates
("component of type BODY has unexpected field(s) (text)"). So the login code cannot be created from Kipps today.
The site keeps `OTP_DEV=true` (code shown on the page) until this is possible.
