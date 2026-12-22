// Thin client for the Kipps.AI REST API (https://backend.kipps.ai/api/docs/).
// Only what Kaarigar needs: Contacts (the CMS) and WhatsApp templates through the WhatsApp agent.
const config = require('./config');

// In dry run nothing leaves the machine; calls are recorded so tests can read them.
const sent = [];
async function call(method, path, body) {
  if (config.dryRun) {
    sent.push({ method, path, body });
    if (method === 'GET') return { results: [], next: null };
    return { dryRun: true, id: 'dry', ...body };
  }
  const res = await fetch(config.kipps.baseUrl + path, {
    method,
    headers: { Authorization: config.kipps.authHeader, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  if (!res.ok) {
    const err = new Error(`Kipps ${method} ${path.split('?')[0]} -> ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const digits = (p) => String(p || '').replace(/\D/g, '').replace(/^0+/, '');
// Indian 10-digit numbers get the 91 country code.
const toE164 = (p) => { const d = digits(p); return d.length === 10 ? '91' + d : d; };

// ---- Contacts (Kipps CMS) ----
async function findContactByPhone(phone) {
  const last10 = toE164(phone).slice(-10);
  const page = await call('GET', `/api/v1/contacts/contacts/?search=${last10}&page_size=5`);
  return (page?.results || []).find((c) => digits(c.phone_number).endsWith(last10)) || null;
}

// Create or update a contact. Tags and custom fields are merged with what is already there.
async function upsertContact({ phone, firstName, lastName, source, tags, customFields }) {
  const existing = await findContactByPhone(phone);
  const body = {
    phone_number: toE164(phone),
    ...(firstName && { first_name: firstName }),
    ...(lastName && { last_name: lastName }),
    ...(tags && { tags: [...new Set([...(existing?.tags || []).map((t) => t.name || t), ...tags])] }),
    ...(customFields && { custom_fields: { ...(existing?.custom_fields || {}), ...customFields } }),
  };
  if (existing) {
    // The number is already on the contact; sending it again in another format trips Kipps' duplicate check.
    const { phone_number, ...changes } = body;
    return call('PATCH', `/api/v1/contacts/contacts/${existing.id}/`, changes);
  }
  return call('POST', '/api/v1/contacts/contacts/', { ...body, ...(source && { source }) });
}

const updateContactFields = (id, customFields) => call('PATCH', `/api/v1/contacts/contacts/${id}/`, { custom_fields: customFields });

function listContacts({ search, page = 1, pageSize = 100 } = {}) {
  const qs = new URLSearchParams({ page, page_size: pageSize, ...(search && { search }) });
  return call('GET', `/api/v1/contacts/contacts/?${qs}`);
}

async function customFieldNames() {
  const existing = await call('GET', '/api/v1/contacts/custom-fields/');
  return new Set((existing?.results || existing || []).map((f) => f.name));
}
const createCustomField = (name, type, options) => call('POST', '/api/v1/contacts/custom-fields/', { name, type, ...(options && { options }) });

// ---- WhatsApp ----
// Business-initiated messages must use a template approved by Meta.
// Kipps takes the template variables as an object keyed by position: {"1": "Riya", "2": "Python and Data"}.
// (The /integrations/external/whatsapp/send-template/ route answers 500 to every content type, so the agent route is used.)
function sendTemplate(to, templateName, parameters = []) {
  return call('POST', '/integrations/whatsapp-agent/send-template/', {
    ...(config.kipps.agentUuid && { agent_uuid: config.kipps.agentUuid }),
    to: toE164(to),
    template_name: templateName,
    parameters: Object.fromEntries(parameters.map((v, i) => [String(i + 1), String(v)])),
  });
}

async function approvedTemplates() {
  const qs = config.kipps.agentUuid ? `?agent_uuid=${config.kipps.agentUuid}` : '';
  const list = await call('GET', `/integrations/external/whatsapp/templates/${qs}`);
  return (Array.isArray(list) ? list : list?.results || []).filter((t) => !t.status || /approved/i.test(t.status)).map((t) => t.name);
}

module.exports = { call, sent, toE164, findContactByPhone, upsertContact, updateContactFields, listContacts, customFieldNames, createCustomField, sendTemplate, approvedTemplates };
