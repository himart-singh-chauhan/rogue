// Sending email to members from the AMPEX address.
//
// Setup (Vercel → rogue-api → Environment Variables). Use ONE of these:
//  A) The domain mailbox (recommended: mail comes from teamampex@ampexworldrecords.com and lands in the inbox)
//     SMTP_HOST           e.g. smtp.office365.com (GoDaddy / Microsoft 365), smtp.gmail.com (Google Workspace),
//                         smtp.zoho.com, smtpout.secureserver.net (GoDaddy Workspace Email)
//     SMTP_PORT           587 (default) or 465
//     SMTP_USER           teamampex@ampexworldrecords.com
//     SMTP_PASS           that mailbox's password (or app password)
//  B) Gmail: GMAIL_USER + GMAIL_APP_PASSWORD (the 16-letter App Password of that Google account)
//  C) RESEND_API_KEY (Resend, with the domain verified there)
// EMAIL_FROM_ADDRESS   the address people see (defaults to SMTP_USER / GMAIL_USER). With Gmail it must be
//                      added under Gmail → Settings → Accounts → "Send mail as", or Gmail shows the Gmail address.
// EMAIL_FROM_NAME      optional, defaults to "AMPEX World Records"
// EMAIL_TRANSPORT=json is for tests only: nothing leaves the machine.
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { siteUrl } = require('./notify');

const env = (k) => String(process.env[k] || '').trim();
const mode = () => {
  if (process.env.EMAIL_TRANSPORT === 'json') return 'test';
  if (env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASS')) return 'smtp';
  if (env('GMAIL_USER') && env('GMAIL_APP_PASSWORD')) return 'gmail';
  if (env('RESEND_API_KEY')) return 'resend';
  return null;
};
const emailEnabled = () => !!mode();
const senderAddress = () => env('EMAIL_FROM_ADDRESS') || (mode() === 'smtp' ? env('SMTP_USER') : '') || env('GMAIL_USER') || 'teamampex@ampexworldrecords.com';
const fromHeader = () => `"${(process.env.EMAIL_FROM_NAME || 'AMPEX World Records').replace(/"/g, '')}" <${senderAddress()}>`;

let transport = null;
let transportMode = null;
const getTransport = () => {
  const m = mode();
  if (transport && transportMode === m) return transport;
  transportMode = m;
  if (m === 'test') transport = nodemailer.createTransport({ jsonTransport: true });
  else if (m === 'smtp') {
    const port = Number(env('SMTP_PORT')) || 587;
    transport = nodemailer.createTransport({
      host: env('SMTP_HOST'), port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
      pool: true, maxConnections: 2,
    });
  } else transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: env('GMAIL_USER'), pass: env('GMAIL_APP_PASSWORD').replace(/\s+/g, '') },
    pool: true,
    maxConnections: 2,
  });
  return transport;
};

// Test mode keeps what would have been sent, so tests can read it
const outbox = [];

const send = async ({ to, subject, html, text, headers = {}, replyTo, attachments }) => {
  const m = mode();
  if (!m) { const e = new Error('Email is not set up on the server (SMTP or Gmail settings missing).'); e.status = 501; throw e; }
  if (m === 'resend') {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || fromHeader(), to: [to], subject, html, text, headers,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(attachments?.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString('base64') })) } : {}),
      }),
    });
    if (!r.ok) throw new Error(`The email service refused the message (${r.status})`);
    return { id: (await r.json().catch(() => ({}))).id };
  }
  const info = await getTransport().sendMail({ from: fromHeader(), to, subject, html, text, headers, replyTo: replyTo || senderAddress(), ...(attachments?.length ? { attachments } : {}) });
  if (m === 'test') outbox.push({ to, subject, html, text, headers, replyTo, attachments: (attachments || []).map((a) => a.filename) });
  return { id: info.messageId };
};

// ---------- unsubscribe links (marketing email) ----------
const secret = () => process.env.JWT_SECRET || 'ampex-unsubscribe';
const unsubscribeToken = (userId) => crypto.createHmac('sha256', secret()).update(`unsubscribe:${userId}`).digest('hex').slice(0, 32);
const checkUnsubscribeToken = (userId, token) => {
  const good = unsubscribeToken(userId);
  return typeof token === 'string' && token.length === good.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(good));
};
const apiBase = (req) => {
  if (process.env.PUBLIC_API_URL) return process.env.PUBLIC_API_URL.replace(/\/+$/, '');
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'rogue-api.vercel.app';
  const proto = /localhost|127\.0\.0\.1/.test(host) ? 'http' : 'https';
  return `${proto}://${host}`;
};
const unsubscribeUrl = (req, userId) => `${apiBase(req)}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
// The link people see in the email opens a page on the AMPEX website (not the API address)
const unsubscribePageUrl = (userId) => `${siteUrl()}/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
// People outside the community are identified by their email address
const emailKey = (address) => `e:${String(address || '').trim().toLowerCase()}`;
const outsideUnsubscribePageUrl = (address) => `${siteUrl()}/unsubscribe?e=${encodeURIComponent(String(address).trim().toLowerCase())}&t=${unsubscribeToken(emailKey(address))}`;
const outsideUnsubscribeUrl = (req, address) => `${apiBase(req)}/api/email/unsubscribe?e=${encodeURIComponent(String(address).trim().toLowerCase())}&t=${unsubscribeToken(emailKey(address))}`;

// ---------- the email itself ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const absolute = (url) => {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('//')) return `https:${u}`;
  if (u.startsWith('/')) return `${siteUrl()}${u}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return ''; // javascript:, data:, mailto: … are not web links
  return `https://${u}`;
};
// Only real web addresses: http(s), a host with a dot (or localhost), no spaces or quotes
const safeLink = (url) => {
  const u = absolute(url);
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(u)) return '';
  try {
    const { hostname, protocol } = new URL(u);
    if (!/^https?:$/.test(protocol)) return '';
    return hostname.includes('.') || hostname === 'localhost' ? u : '';
  } catch { return ''; }
};
// Plain text with line breaks; web addresses become links
const bodyHtml = (text) => esc(text)
  .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (m) => `<a href="${m}" style="color:#a0741c;">${m}</a>`)
  .replace(/\r?\n/g, '<br>');
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const personalise = (text, member) => String(text || '').replace(/\{\{\s*name\s*\}\}/gi, firstName(member?.name));

/**
 * Builds the email in the AMPEX template (Curtis's design, Nov 2026): header and footer are images cut from
 * the design (client/public/email/), the card in between is real text so names and messages fill in.
 * kind 'marketing' adds the unsubscribe link (account emails always arrive).
 */
const FONT = "Arial,Helvetica,sans-serif";
const fullName = (member) => String(member?.name || '').trim() || 'Member';
const buildEmail = ({ subject, body, imageUrl, buttonText, buttonUrl, member, kind, unsubscribe, outside = false }) => {
  const text = personalise(body, member);
  const img = safeLink(imageUrl);
  const btnUrl = safeLink(buttonUrl);
  const btnText = String(buttonText || '').trim() || (btnUrl ? 'Open' : '');
  const site = siteUrl();
  const host = site.replace(/^https?:\/\//, '');
  const asset = (name) => `${esc(site)}/email/${name}`;
  const p = (inner, extra = '') => `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.5;color:#111111;${extra}">${inner}</p>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(personalise(subject, member))}</title></head>
<body style="margin:0;padding:0;background:#000000;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(text.slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;"><tr><td align="center" style="padding:0;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#000000;">
<tr><td><a href="${esc(site)}" style="text-decoration:none;"><img src="${asset('header.jpg')}" alt="AMPEX World Records · Achievement · Recognition · Excellence" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></a></td></tr>
<tr><td style="padding:0 6px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:4px solid #c99a2e;border-radius:12px;">
<tr><td style="padding:26px 26px 18px;">
${p(`<strong style="font-size:18px;">Dear ${esc(fullName(member))},</strong>`, 'margin-bottom:12px;')}
${p(`Welcome to <strong>Ampex World Records</strong>, where extraordinary talent, dedication, and achievement deserve to be recognized.`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;"><tr><td style="background:#fcf3dc;border:2px solid #d9aa3c;border-radius:10px;padding:16px 18px;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.55;color:#1d1508;font-style:italic;font-weight:bold;text-align:center;">${bodyHtml(text)}</td></tr></table>
${img ? `<p style="margin:0 0 18px;"><img src="${esc(img)}" alt="" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:8px;"></p>` : ''}
${btnUrl ? `<p style="margin:0 0 20px;text-align:center;"><a href="${esc(btnUrl)}" style="display:inline-block;background:#c99a2e;color:#111111;text-decoration:none;font-family:${FONT};font-weight:bold;padding:13px 28px;border-radius:100px;font-size:15px;">${esc(btnText)}</a></p>` : ''}
${p('We believe everyone deserves an opportunity to showcase their skills and talents, regardless of age or background.')}
<p style="margin:4px -26px 18px;"><img src="${asset('legacy-banner.jpg')}" alt="Your Talent. Your Achievement. Your Legacy." width="548" style="display:block;width:100%;max-width:548px;height:auto;border:0;"></p>
${p('Thank you for being part of the Ampex World Records community.')}
${p('Sincerely,', 'margin-bottom:4px;')}
<p style="margin:0;"><img src="${asset('signature.jpg')}" alt="Ampex World Records Team" width="300" style="display:block;width:300px;max-width:60%;height:auto;border:0;"></p>
${p('Official World Record Verification &amp; Recognition', 'margin:2px 0 0;')}
</td></tr></table>
</td></tr>
<tr><td><img src="${asset('footer.jpg')}" alt="Dare to be extraordinary · ${esc(host)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
<tr><td style="padding:6px 16px 22px;text-align:center;font-family:${FONT};font-size:12px;line-height:1.6;color:#9a9a9a;">
<a href="${esc(site)}" style="color:#d9aa3c;text-decoration:none;">${esc(host)}</a><br>
${outside && unsubscribe ? `You received this email from Ampex World Records. <a href="${esc(unsubscribe)}" style="color:#9a9a9a;">Unsubscribe</a>.` : kind === 'marketing' && unsubscribe ? `You get these emails because you are an Ampex World Records member. <a href="${esc(unsubscribe)}" style="color:#9a9a9a;">Unsubscribe from promotional emails</a>.` : 'This message is about your Ampex World Records account.'}
</td></tr>
</table></td></tr></table></body></html>`;
  const plain = `Dear ${fullName(member)},

Welcome to Ampex World Records, where extraordinary talent, dedication, and achievement deserve to be recognized.

${text}${btnUrl ? `\n\n${btnText}: ${btnUrl}` : ''}

We believe everyone deserves an opportunity to showcase their skills and talents, regardless of age or background.

Your Talent. Your Achievement. Your Legacy.

Thank you for being part of the Ampex World Records community.

Sincerely,
Ampex World Records Team
Official World Record Verification & Recognition

${host}${(outside || kind === 'marketing') && unsubscribe ? `\nUnsubscribe: ${unsubscribe}` : ''}`;
  return { subject: personalise(subject, member), html, text: plain };
};

/**
 * The AMPEX TEAM email (Curtis's "Member Message" template, Dec 2026): what admins receive when a member writes
 * through Contact Us, and the other alerts sent to the team. The member template above stays as it is.
 *   name, email, message     who wrote and what (shown in the gold "member message" box)
 *   attachments              [{ name, url, type }] links open the file; pictures also show as a preview
 *   alsoEmailedTo            the AMPEX mailbox that received it too
 *   buttonText / buttonUrl   e.g. "Open Inquiries" → the admin inbox
 *   intro / boxTitle         override the wording for alerts that are not member messages
 */
const buildTeamEmail = ({
  subject, name, email: from, message, attachments = [], alsoEmailedTo, buttonText = 'Open Inquiries', buttonUrl,
  intro = ['An Ampex World Records member sent a message to your team.', 'Please review the message and respond to the member.'],
  boxTitle = 'AMPEX WORLD RECORDS MEMBER MESSAGE',
  outro = ['A member of the Ampex World Records community is reaching out.', 'Please review their inquiry and follow up as needed.'],
}) => {
  const site = siteUrl();
  const host = site.replace(/^https?:\/\//, '');
  const btnUrl = safeLink(buttonUrl);
  const files = (attachments || []).filter((a) => a && a.name);
  const fileLink = (a) => { const u = safeLink(a.url); return u ? `<a href="${esc(u)}" style="color:#1a4b96;">${esc(a.name)}</a>` : esc(a.name); };
  const previews = files.filter((a) => /^image\//.test(a.type || '') && safeLink(a.url))
    .map((a) => `<a href="${esc(safeLink(a.url))}"><img src="${esc(safeLink(a.url))}" alt="${esc(a.name)}" width="250" style="display:inline-block;width:250px;max-width:100%;height:auto;border:1px solid #ecdfb1;border-radius:7px;margin:8px 8px 0 0;"></a>`).join('');
  const P = (t, extra = '') => `<p style="font-size:16px;line-height:1.55;margin:0 0 6px;${extra}">${t}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#080808;font-family:Arial,Helvetica,sans-serif;color:#171717;padding:20px 10px">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(String(message || '').slice(0, 140))}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#fff;border:4px solid #c49b2e;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b0b0c;border-bottom:4px solid #d6ad39;padding:0"><a href="${esc(site)}" style="text-decoration:none;"><img src="${esc(site)}/email/header.jpg" alt="AMPEX World Records · Achievement · Recognition · Excellence" width="632" style="display:block;width:100%;max-width:632px;height:auto;border:0;"></a></td></tr>
<tr><td style="padding:28px 30px 24px">
<p style="font-size:20px;font-weight:bold;margin:0 0 24px">Dear AMPEX Admin,</p>
${intro.map((t, i) => P(esc(t), i === intro.length - 1 ? 'margin-bottom:22px;' : '')).join('')}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff8df;border:2px solid #d4ad3e;border-radius:10px"><tr><td style="padding:18px 22px">
<div style="font-size:13px;font-weight:bold;color:#8b6c17;letter-spacing:.5px">${esc(boxTitle)}</div>
<hr style="border:0;border-top:1px solid #d9bd66;margin:12px 0">
${name ? `<div style="font-size:17px;font-weight:bold">${esc(name)}</div>` : ''}
${from ? `<div style="font-size:15px;font-style:italic;margin:4px 0 16px">(<a style="color:#1a4b96" href="mailto:${esc(from)}">${esc(from)}</a>) wrote:</div>` : ''}
<div style="background:#fffdf4;border:1px solid #ecdfb1;border-radius:7px;padding:16px;font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(message || '')}</div>
${files.length ? `<p style="font-size:14px;font-style:italic;margin:17px 0 0">Attached: ${files.map(fileLink).join(', ')}</p>${previews ? `<div>${previews}</div>` : ''}<p style="font-size:12px;color:#777;margin:6px 0 0">Click a file name to open it (the link works for 30 days; the file is always in Admin → Inquiries).</p>` : ''}
${alsoEmailedTo ? `<p style="font-size:14px;font-style:italic;margin:${files.length ? '10px' : '17px'} 0 0">Also emailed to ${esc(alsoEmailedTo)}</p>` : ''}
</td></tr></table>
${btnUrl ? `<p style="text-align:center;margin:26px 0 30px"><a href="${esc(btnUrl)}" style="display:inline-block;background:#c5a02e;color:#171717;text-decoration:none;font-weight:bold;padding:17px 34px;border-radius:30px">${esc(buttonText)}</a></p>` : '<div style="height:24px"></div>'}
${outro.map((t, i) => `<p style="font-size:15px;line-height:1.55;margin:0 0 ${i === outro.length - 1 ? '22px' : '8px'}">${esc(t)}</p>`).join('')}
<div style="background:#d6ad39;color:#171717;text-align:center;padding:15px 8px;font-family:Georgia,serif;font-size:18px;font-weight:bold;font-style:italic">Your Talent. Your Achievement. Your Legacy.</div>
<p style="font-size:14px;line-height:1.5;margin:24px 0 16px">Thank you for supporting the Ampex World Records community.</p>
<p style="font-size:14px;margin:0 0 8px">Sincerely,</p>
<p style="font-family:Georgia,serif;font-size:21px;font-style:italic;color:#9d2533;margin:0 0 4px">Ampex World Records Team</p>
<p style="font-size:13px;margin:0">Official World Record Verification &amp; Recognition</p>
</td></tr>
<tr><td style="background:#080808;color:#d6ad39;text-align:center;padding:18px 10px;font-family:Georgia,serif;font-weight:bold;font-size:17px">DARE TO BE EXTRAORDINARY</td></tr>
<tr><td style="background:#080808;color:#eee;text-align:center;padding:0 10px 20px;font-size:12px"><a href="${esc(site)}" style="color:#e6c45d">${esc(host)}</a> &nbsp;|&nbsp; <a href="mailto:submissions@ampexworldrecords.com" style="color:#eee">submissions@ampexworldrecords.com</a><br><br>© ${new Date().getFullYear()} Ampex World Records. All rights reserved.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Dear AMPEX Admin,

${intro.join('\n')}

${boxTitle}
${name ? `${name}${from ? ` (${from})` : ''} wrote:\n` : ''}${message || ''}
${files.length ? `\nAttached:\n${files.map((a) => `- ${a.name}${safeLink(a.url) ? `: ${safeLink(a.url)}` : ''}`).join('\n')}\n` : ''}${alsoEmailedTo ? `\nAlso emailed to ${alsoEmailedTo}\n` : ''}${btnUrl ? `\n${buttonText}: ${btnUrl}\n` : ''}
Ampex World Records Team
${host}`;
  return { subject, html, text };
};

module.exports = {
  emailEnabled, emailMode: mode, senderAddress, send, buildEmail, buildTeamEmail, outbox,
  unsubscribeToken, checkUnsubscribeToken, unsubscribeUrl, unsubscribePageUrl, safeLink, emailKey, outsideUnsubscribePageUrl, outsideUnsubscribeUrl,
};
