// Settings for the Kipps connection. Everything comes from the environment (.env locally).
const env = (name, fallback) => process.env[name] ?? fallback;
const num = (name, fallback) => Number(env(name, fallback));
const key = env('KIPPS_API_KEY', '');

module.exports = {
  kipps: {
    baseUrl: env('KIPPS_BASE_URL', 'https://backend.kipps.ai'),
    // Kipps expects "Authorization: Api-Key <key>".
    authHeader: /^(Api-Key|Bearer) /.test(key) ? key : key && `Api-Key ${key}`,
    agentUuid: env('KIPPS_WHATSAPP_AGENT_UUID', ''),
  },
  // WhatsApp templates. Each must exist and be approved in Kipps / Meta before it can be sent.
  templates: {
    welcome: env('TPL_WELCOME', 'kaarigar_welcome'),
    syllabus: env('TPL_SYLLABUS', 'kaarigar_syllabus'),
    followup1: env('TPL_FOLLOWUP_1', 'kaarigar_followup_1'),
    followup2: env('TPL_FOLLOWUP_2', 'kaarigar_followup_2'),
    classReminder: env('TPL_CLASS_REMINDER', 'kaarigar_class_reminder'),
    paymentReminder: env('TPL_PAYMENT_REMINDER', 'kaarigar_payment_reminder'),
    counsellorAlert: env('TPL_COUNSELLOR_ALERT', 'kaarigar_counsellor_alert'),
    otp: env('TPL_OTP', 'kaarigar_login_code'),
  },
  counsellor: { phone: env('COUNSELLOR_PHONE', ''), name: env('COUNSELLOR_NAME', 'Counsellor') },
  payment: { baseUrl: env('PAYMENT_BASE_URL', 'https://rzp.io/l/kaarigar-demo') },
  // Shared secret the Kipps agent sends with its function calls (header X-Kaarigar-Secret or ?secret=).
  webhookSecret: env('WEBHOOK_SECRET', ''),
  // Where the site is reachable from the internet (no trailing slash). Login links are built on it.
  publicUrl: env('PUBLIC_URL', '').replace(/\/+$/, ''),
  // The WhatsApp number people message to log in (E.164 without +).
  whatsappNumber: env('WHATSAPP_NUMBER', '919785671635'),
  // Voice: the URL of a Kipps Workflow Campaign "API / Webhook trigger" whose next node is an
  // Outbound Phone Call with the voice agent. Empty = no calls are placed.
  voice: { callWebhookUrl: env('KIPPS_CALL_WEBHOOK_URL', ''), callOnHot: env('CALL_HOT_LEADS', 'true') === 'true', number: env('VOICE_NUMBER', '912264233269') },
  // Voice first: leads are reached by a call from the voice agent. WhatsApp templates go out only when this is true.
  whatsapp: { send: env('WHATSAPP_SEND', 'false') === 'true' },
  followup: {
    intervalMin: num('FOLLOWUP_INTERVAL_MIN', 15),
    firstAfterMin: num('FOLLOWUP_1_AFTER_MIN', 24 * 60),
    secondAfterMin: num('FOLLOWUP_2_AFTER_MIN', 72 * 60),
  },
  highValueDeal: num('HIGH_VALUE_DEAL', 100000),
  // Dry run: nothing is sent to Kipps, calls are only logged. Always on without a key and under the test runner.
  dryRun: !key || env('DRY_RUN', 'false') === 'true' || Boolean(process.env.NODE_TEST_CONTEXT),
};
