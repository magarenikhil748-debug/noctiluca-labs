import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const MAX_BODY_BYTES = 10 * 1024;
const RATE_LIMIT_MAX = 5;
const VALID_INTERESTS = new Set(['seen', 'organised', 'automated', 'unsure']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_RE = /^\+?[\d\s()-]+$/;
const CONTROL_ALL_RE = /[\u0000-\u001F\u007F-\u009F]/g;
const CONTROL_KEEP_NL_RE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

function stripControls(val, allowNewlines = false) {
  if (typeof val !== 'string') return '';
  if (!allowNewlines) {
    return val.replace(/[\r\n\t]+/g, ' ').replace(CONTROL_ALL_RE, '').trim();
  }
  return val
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_KEEP_NL_RE, '')
    .trim();
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PRODUCTION_ALLOWED_HOSTS = new Set([
  'noctiluca-labs.vercel.app',
  'noctilucalabs.in',
  'www.noctilucalabs.in',
  'noctiluca.in',
  'www.noctiluca.in'
]);

function normalizeHost(raw) {
  if (!raw) return '';
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .trim();
}

function isLocalDevHost(hostname) {
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const m172 = hostname.match(/^172\.(\d{1,2})\.\d{1,3}\.\d{1,3}$/);
  return Boolean(m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31);
}

function isAllowedHost(hostHeader) {
  if (!hostHeader) return false;
  const rawLower = String(hostHeader).trim().toLowerCase();
  const hostname = rawLower === '[::1]' || rawLower.startsWith('[::1]:')
    ? '[::1]'
    : normalizeHost(rawLower);
  if (!hostname) return false;
  if (process.env.VERCEL_ENV !== 'production' && isLocalDevHost(hostname)) return true;
  if (PRODUCTION_ALLOWED_HOSTS.has(hostname)) return true;
  const envHosts = [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
    process.env.SITE_HOST
  ]
    .map(normalizeHost)
    .filter(Boolean);
  return envHosts.includes(hostname);
}

function isSameOrigin(req) {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const expectedHost = rawHost.split(',')[0].trim().toLowerCase();
  if (!isAllowedHost(expectedHost)) return false;

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(String(origin)).host.toLowerCase();
      return originHost === expectedHost && isAllowedHost(originHost);
    } catch {
      return false;
    }
  }

  const referer = req.headers.referer;
  if (referer) {
    try {
      const refHost = new URL(String(referer)).host.toLowerCase();
      return refHost === expectedHost && isAllowedHost(refHost);
    } catch {
      return false;
    }
  }

  return true;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const xri = req.headers['x-real-ip'];
  if (typeof xri === 'string' && xri.trim()) {
    return xri.trim();
  }
  return String(req.socket?.remoteAddress || 'unknown');
}

async function readRawBody(req) {
  const cl = Number(req.headers['content-length']);
  if (Number.isFinite(cl) && cl > MAX_BODY_BYTES) {
    const err = new Error('Payload too large');
    err.statusCode = 413;
    throw err;
  }

  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body.toString('utf8');
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
    if (typeof req.body === 'object') {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        aborted = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        if (typeof req.destroy === 'function') req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', () => {
      if (!aborted) reject(new Error('Body read error'));
    });
  });
}

function parsePayload(rawBody, contentType) {
  if (rawBody && typeof rawBody === 'object') {
    return rawBody;
  }
  const text = String(rawBody || '');
  if (contentType.includes('application/json')) {
    if (!text.trim()) return {};
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid JSON payload');
    }
    return parsed;
  }
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(text);
    const out = {};
    for (const [k, v] of params.entries()) {
      if (out[k] === undefined) out[k] = v;
    }
    return out;
  }
  const err = new Error('Unsupported content type');
  err.statusCode = 415;
  throw err;
}

function validateContact(value) {
  if (!value) {
    return { valid: false, message: 'Enter a phone number or email address so Nikhil can reply.' };
  }
  if (value.length > 160) {
    return { valid: false, message: 'Please keep your phone or email under 160 characters.' };
  }
  if (!value.includes('..') && EMAIL_RE.test(value)) {
    return { valid: true, contactType: 'email' };
  }
  if (PHONE_CHARS_RE.test(value)) {
    const digits = value.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15) {
      return { valid: true, contactType: 'phone' };
    }
  }
  return { valid: false, message: 'Enter a valid email address or a 7 to 15 digit phone number.' };
}

function validateFields(raw) {
  const name = stripControls(raw.name, false);
  const businessRaw = stripControls(raw.business, false);
  const interestRaw = stripControls(raw.interest, false);
  const message = stripControls(raw.message, true);
  const contact = stripControls(raw.contact, false);
  const website = stripControls(raw.website, false);

  if (website.length > 0) {
    return { isHoneypot: true, name };
  }

  const errors = [];
  if (!name) {
    errors.push({ field: 'name', message: 'Tell Nikhil who’s writing.' });
  } else if (name.length > 80) {
    errors.push({ field: 'name', message: 'Please keep your name under 80 characters.' });
  }

  if (businessRaw.length > 120) {
    errors.push({ field: 'business', message: 'Please keep what you run under 120 characters.' });
  }

  let interest = 'unsure';
  if (interestRaw) {
    if (!VALID_INTERESTS.has(interestRaw)) {
      errors.push({ field: 'interest', message: 'Choose where you’d like to start, or pick Not sure yet.' });
    } else {
      interest = interestRaw;
    }
  }

  if (!message) {
    errors.push({ field: 'message', message: 'Write a few words about what’s slowing you down.' });
  } else if (message.length < 5) {
    errors.push({ field: 'message', message: 'Please write at least 5 characters about what’s slowing you down.' });
  } else if (message.length > 2000) {
    errors.push({ field: 'message', message: 'Please keep your message under 2000 characters.' });
  }

  const contactCheck = validateContact(contact);
  if (!contactCheck.valid) {
    errors.push({ field: 'contact', message: contactCheck.message });
  }

  return {
    isHoneypot: false,
    errors,
    data: {
      name,
      business: businessRaw || null,
      interest,
      message,
      contact,
      contactType: contactCheck.contactType || 'email'
    }
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

function sendRedirect(res, location) {
  res.writeHead(303, {
    Location: location,
    'Cache-Control': 'no-store'
  });
  res.end();
}

function sendHtmlStatus(res, statusCode, heading, items = []) {
  const listHtml = items.length
    ? `<ul>${items.map((msg) => `<li>${escapeHtml(msg)}</li>`).join('')}</ul>`
    : '';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Noctiluca Labs</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml" />
  <link rel="stylesheet" href="/css/hero.css" />
  <link rel="stylesheet" href="/css/pages.css" />
</head>
<body class="nl-page">
  <main class="nl-page-main">
    <div class="nl-page-prose">
      <h1 class="hr-line nl-page-title">${escapeHtml(heading)}</h1>
      ${listHtml}
      <div class="nl-page-actions">
        <a class="nl-page-link" href="/#contact">Return to the form</a>
        <a class="nl-page-link" href="https://wa.me/919172335894" target="_blank" rel="noopener noreferrer">or message on WhatsApp</a>
        <a class="nl-page-link" href="/privacy.html">Privacy notice</a>
      </div>
    </div>
  </main>
</body>
</html>`;
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(html);
}

async function sendLeadEmail({ id, createdAt, name, business, interest, message, contact, contactType }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const toEmail = process.env.LEAD_TO_EMAIL || 'magarenikhil748@gmail.com';
  const fromEmail = process.env.LEAD_FROM_EMAIL || 'onboarding@resend.dev';
  const subject = `New lead: ${name} (${interest})`;
  const timeStr = createdAt ? new Date(createdAt).toISOString() : new Date().toISOString();

  const textBody = [
    'New enquiry from Noctiluca Labs',
    '',
    `Name: ${name}`,
    `Business: ${business || 'Not specified'}`,
    `Starting focus: ${interest}`,
    `Contact (${contactType}): ${contact}`,
    `Time (UTC): ${timeStr}`,
    `Lead ID: ${id}`,
    '',
    'Message:',
    message
  ].join('\n');

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        text: textBody
      }),
      signal: AbortSignal.timeout(8000)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, message: 'Method not allowed.' }, { Allow: 'POST' });
  }

  if (!isSameOrigin(req)) {
    return sendJson(res, 403, { ok: false, message: 'Forbidden.' });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  const accept = String(req.headers.accept || '').toLowerCase();
  const wantsHtmlRedirect =
    contentType.includes('application/x-www-form-urlencoded') &&
    !accept.includes('application/json');

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch (err) {
    const code = err?.statusCode === 413 ? 413 : 400;
    const msg = code === 413 ? 'Your message payload is too large (max 10 KB).' : 'Invalid request body.';
    return wantsHtmlRedirect ? sendHtmlStatus(res, code, msg) : sendJson(res, code, { ok: false, message: msg });
  }

  let parsedPayload;
  try {
    parsedPayload = parsePayload(rawBody, contentType);
  } catch (err) {
    const code = err?.statusCode === 415 ? 415 : 400;
    const msg = code === 415 ? 'Unsupported content type.' : 'Could not read your form submission.';
    return wantsHtmlRedirect ? sendHtmlStatus(res, code, msg) : sendJson(res, code, { ok: false, message: msg });
  }

  const validated = validateFields(parsedPayload);
  if (validated.isHoneypot) {
    if (wantsHtmlRedirect) {
      const target = validated.name ? `/thanks.html?name=${encodeURIComponent(validated.name)}` : '/thanks.html';
      return sendRedirect(res, target);
    }
    return sendJson(res, 200, { ok: true, name: validated.name });
  }

  if (validated.errors.length > 0) {
    if (wantsHtmlRedirect) {
      return sendHtmlStatus(
        res,
        400,
        'Please check a few details before sending.',
        validated.errors.map((e) => e.message)
      );
    }
    return sendJson(res, 400, { ok: false, errors: validated.errors });
  }

  const dbUrl = process.env.DATABASE_URL;
  const ipSalt = process.env.IP_HASH_SALT;
  if (!dbUrl || !ipSalt) {
    const msg = "That didn't go through.";
    return wantsHtmlRedirect
      ? sendHtmlStatus(res, 500, "That didn't go through. Your words were not saved.")
      : sendJson(res, 500, { ok: false, message: msg });
  }

  const { name, business, interest, message, contact, contactType } = validated.data;
  const clientIp = getClientIp(req);
  const ipHash = crypto.createHash('sha256').update(`${clientIp}:${ipSalt}`).digest('hex');
  const uaRaw = stripControls(String(req.headers['user-agent'] || ''), false);
  const userAgent = uaRaw ? uaRaw.slice(0, 300) : null;

  const sql = neon(dbUrl);

  let leadRow;
  try {
    const rateRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM leads
      WHERE ip_hash = ${ipHash}
        AND created_at >= now() - interval '1 hour'
    `;
    const recentCount = Number(rateRows?.[0]?.cnt || 0);
    if (recentCount >= RATE_LIMIT_MAX) {
      const limitMsg = 'Too many messages right now. Please try again in an hour or message on WhatsApp.';
      return wantsHtmlRedirect
        ? sendHtmlStatus(res, 429, limitMsg)
        : sendJson(res, 429, { ok: false, message: limitMsg });
    }

    const inserted = await sql`
      INSERT INTO leads (name, business, interest, message, contact, contact_type, ip_hash, user_agent, email_status)
      VALUES (${name}, ${business}, ${interest}, ${message}, ${contact}, ${contactType}, ${ipHash}, ${userAgent}, 'pending')
      RETURNING id, created_at
    `;
    leadRow = inserted?.[0];
    if (!leadRow?.id) {
      throw new Error('Insert returned no row');
    }
  } catch {
    const msg = "That didn't go through.";
    return wantsHtmlRedirect
      ? sendHtmlStatus(res, 500, "That didn't go through. Please try again or message on WhatsApp.")
      : sendJson(res, 500, { ok: false, message: msg });
  }

  const emailOk = await sendLeadEmail({
    id: leadRow.id,
    createdAt: leadRow.created_at,
    name,
    business,
    interest,
    message,
    contact,
    contactType
  });

  try {
    await sql`
      UPDATE leads
      SET email_status = ${emailOk ? 'sent' : 'failed'}
      WHERE id = ${leadRow.id}
    `;
  } catch {
    // Keep visitor response successful once the lead row is safely persisted.
  }

  if (wantsHtmlRedirect) {
    const target = name ? `/thanks.html?name=${encodeURIComponent(name)}` : '/thanks.html';
    return sendRedirect(res, target);
  }
  return sendJson(res, 200, { ok: true, name });
}
