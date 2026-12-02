// Recruitment & Email Registration (Curtis, Dec 3): the public "Join the Ampex Community" page builds AMPEX's own
// marketing list. No membership or payment needed.
//   - one sign-up per email address (duplicates are refused politely, or re-sent the confirmation)
//   - every address is verified: we email a confirmation link and only confirmed contacts are ever emailed
//   - marketing consent and age confirmation are required and stored with the date
//   - unsubscribing (link in every email) takes them off the list for good (email_suppressions)
// Admin → Promotions & Recruitment: totals, filters by category / country, CSV export (opens in Excel), and
// sending (Admin → Email → "Recruitment list", up to 500 per send).
const crypto = require('crypto');
const supabase = require('../config/supabase');
const email = require('../utils/email');
const { captchaProblem } = require('../utils/captcha');
const { siteUrl } = require('../utils/notify');

const CATEGORIES = [
  'Athletes',
  'Fitness influencers',
  'Sports clubs and organizations',
  'Coaches and personal trainers',
  'Sports associations and athletic commissions',
  'College athletes',
  'High school coaches and athletic directors',
  'Individuals with unique skills and talents',
  'Other',
];
const EMAIL_RE = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[a-z]{2,}$/i;
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const isUUID = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
const secret = () => process.env.JWT_SECRET || 'ampex-recruitment';
const tokenFor = (id) => `${id}.${crypto.createHmac('sha256', secret()).update(`recruit:${id}`).digest('hex').slice(0, 32)}`;
const idFromToken = (t) => {
  const [id, sig] = String(t || '').split('.');
  if (!isUUID(id) || !sig) return null;
  const good = tokenFor(id).split('.')[1];
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) ? id : null;
};
const confirmUrl = (id) => `${siteUrl()}/join?confirm=${encodeURIComponent(tokenFor(id))}`;

const sendConfirmation = async (c) => {
  if (!email.emailEnabled()) return false;
  const msg = email.buildEmail({
    subject: 'Please confirm your email: Ampex World Records',
    body: `Thank you for joining the Ampex World Records community list!\n\nPlease confirm your email address so we can send you record challenges, events and opportunities. If you did not sign up, simply ignore this email.\n\nSet a Record. Break a Record. Make History.`,
    buttonText: 'Confirm my email', buttonUrl: confirmUrl(c.id),
    member: { name: `${c.first_name} ${c.last_name}` }, kind: 'account',
  });
  await email.send({ to: c.email, subject: msg.subject, html: msg.html, text: msg.text });
  return true;
};

// GET /api/recruitment/options (public): the categories for the dropdown
const options = (req, res) => res.json({ categories: CATEGORIES });

// POST /api/recruitment (public)
const register = async (req, res) => {
  const b = req.body || {};
  const firstName = text(b.firstName, 80);
  const lastName = text(b.lastName, 80);
  const address = text(b.email, 200).toLowerCase();
  const country = text(b.country, 80);
  const category = CATEGORIES.includes(b.category) ? b.category : '';
  if (!firstName || !lastName) return res.status(400).json({ message: 'Please enter your first and last name.' });
  if (!EMAIL_RE.test(address)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (!country) return res.status(400).json({ message: 'Please choose your country.' });
  if (!category) return res.status(400).json({ message: 'Please choose what describes you best.' });
  if (b.ageConfirmed !== true) return res.status(400).json({ message: 'Please confirm that you are 18 or older.' });
  if (b.consent !== true) return res.status(400).json({ message: 'Please agree to receive Ampex World Records emails.' });
  const captcha = await captchaProblem(req);
  if (captcha) return res.status(400).json({ message: captcha, code: 'captcha_failed' });
  try {
    const { data: existing } = await supabase.from('recruitment_contacts').select('*').ilike('email', address).maybeSingle();
    if (existing) {
      if (existing.verified_at && !existing.unsubscribed_at) return res.json({ ok: true, already: true, message: "You're already on the Ampex list. Watch your inbox for our next challenge!" });
      // signing up again after unsubscribing, or before confirming: update and send the confirmation again
      const { data: updated } = await supabase.from('recruitment_contacts').update({
        first_name: firstName, last_name: lastName, country, category, age_confirmed: true, consent: true, consent_at: new Date(),
      }).eq('id', existing.id).select('*').single();
      await sendConfirmation(updated || existing).catch((e) => console.warn('[Recruitment] confirmation not sent:', e.message));
      return res.json({ ok: true, resent: true, message: `Almost done! We sent a confirmation link to ${address}. Open it to join the list. Check your Junk, Spam or Promotions folder if you don't see it.` });
    }
    const source = text(b.source, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '') || null;
    const { data: c, error } = await supabase.from('recruitment_contacts').insert({
      first_name: firstName, last_name: lastName, email: address, country, category,
      age_confirmed: true, consent: true, consent_at: new Date(), source,
    }).select('*').single();
    if (error) {
      if (error.code === '23505') return res.json({ ok: true, already: true, message: "You're already on the Ampex list." });
      throw error;
    }
    const sent = await sendConfirmation(c).catch((e) => { console.warn('[Recruitment] confirmation not sent:', e.message); return false; });
    res.status(201).json({ ok: true, message: sent ? `Almost done! We sent a confirmation link to ${address}. Open it to join the list. Check your Junk, Spam or Promotions folder if you don't see it.` : "Thank you! You're on the Ampex list." });
  } catch (e) {
    console.error('[Recruitment] error:', e.message);
    res.status(500).json({ message: 'Could not save your sign-up. Please try again.' });
  }
};

// POST /api/recruitment/confirm { token } (public, from the email link)
const confirm = async (req, res) => {
  const id = idFromToken(req.body?.token || req.query.token);
  if (!id) return res.status(400).json({ message: 'This confirmation link is not valid.' });
  const { data: c } = await supabase.from('recruitment_contacts').select('id, email, verified_at').eq('id', id).maybeSingle();
  if (!c) return res.status(404).json({ message: 'We could not find this sign-up. Please join again.' });
  await supabase.from('recruitment_contacts').update({ verified_at: c.verified_at || new Date(), unsubscribed_at: null }).eq('id', id);
  // they asked for our emails again: lift an old unsubscribe for this address
  await supabase.from('email_suppressions').delete().eq('email', String(c.email).toLowerCase()).then(() => {}, () => {});
  res.json({ ok: true, message: "You're confirmed! Welcome to the Ampex World Records community." });
};

// ---------------------------------------------------------------- admin
const statusOf = (c) => (c.unsubscribed_at ? 'unsubscribed' : c.verified_at ? 'confirmed' : 'unconfirmed');
const filtered = (req) => {
  let q = supabase.from('recruitment_contacts').select('*').order('created_at', { ascending: false }).limit(10000);
  const { category, country, status, q: search } = req.query;
  if (category && CATEGORIES.includes(category)) q = q.eq('category', category);
  if (country) q = q.ilike('country', String(country));
  if (status === 'confirmed') q = q.not('verified_at', 'is', null).is('unsubscribed_at', null);
  if (status === 'unconfirmed') q = q.is('verified_at', null).is('unsubscribed_at', null);
  if (status === 'unsubscribed') q = q.not('unsubscribed_at', 'is', null);
  if (search) { const s = String(search).replace(/[%,()]/g, ' ').trim().slice(0, 60); if (s) q = q.or(`email.ilike.%${s}%,first_name.ilike.%${s}%,last_name.ilike.%${s}%`); }
  return q;
};

// GET /api/admin/recruitment
const list = async (req, res) => {
  try {
    const [{ data: rows, error }, { data: all }] = await Promise.all([
      filtered(req),
      supabase.from('recruitment_contacts').select('category, country, verified_at, unsubscribed_at, created_at').limit(50000),
    ]);
    if (error) throw error;
    const everyone = all || [];
    const weekAgo = Date.now() - 7 * 86400e3;
    const count = (f) => everyone.filter(f).length;
    const byKey = (k) => Object.entries(everyone.reduce((m, c) => { const v = c[k] || '—'; m[v] = (m[v] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, count: n }));
    res.json({
      contacts: (rows || []).map((c) => ({ ...c, status: statusOf(c) })),
      totals: {
        all: everyone.length,
        confirmed: count((c) => c.verified_at && !c.unsubscribed_at),
        unconfirmed: count((c) => !c.verified_at && !c.unsubscribed_at),
        unsubscribed: count((c) => c.unsubscribed_at),
        thisWeek: count((c) => new Date(c.created_at).getTime() > weekAgo),
        byCategory: byKey('category'),
        byCountry: byKey('country'),
      },
      categories: CATEGORIES,
    });
  } catch (e) {
    const missing = /recruitment_contacts/.test(e.message || '');
    res.status(missing ? 400 : 500).json({ message: missing ? 'The recruitment list needs the Dec 3 database update first (2026-12-03_sponsorship_recruitment.sql).' : 'Could not load the recruitment list', error: e.message });
  }
};

// GET /api/admin/recruitment/export  → CSV (opens in Excel)
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // never let Excel run a formula from someone's name
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const exportCsv = async (req, res) => {
  try {
    const { data, error } = await filtered(req);
    if (error) throw error;
    const head = ['First name', 'Last name', 'Email', 'Country', 'Category', 'Status', 'Signed up', 'Confirmed', 'Consent given', 'Source'];
    const lines = (data || []).map((c) => [c.first_name, c.last_name, c.email, c.country, c.category, statusOf(c),
      c.created_at && new Date(c.created_at).toISOString().slice(0, 10), c.verified_at && new Date(c.verified_at).toISOString().slice(0, 10),
      c.consent_at && new Date(c.consent_at).toISOString().slice(0, 10), c.source].map(csvCell).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ampex-recruitment-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(`﻿${[head.join(','), ...lines].join('\r\n')}`);
  } catch (e) {
    res.status(500).json({ message: 'Could not export the list', error: e.message });
  }
};

// POST /api/admin/recruitment/:id/resend   DELETE /api/admin/recruitment/:id
const resend = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Contact not found' });
  const { data: c } = await supabase.from('recruitment_contacts').select('*').eq('id', req.params.id).maybeSingle();
  if (!c) return res.status(404).json({ message: 'Contact not found' });
  if (c.verified_at) return res.json({ message: 'This contact has already confirmed.' });
  try { await sendConfirmation(c); res.json({ message: `Confirmation email sent again to ${c.email}.` }); }
  catch (e) { res.status(500).json({ message: 'Could not send the email', error: e.message }); }
};
const remove = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Contact not found' });
  const { error } = await supabase.from('recruitment_contacts').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ message: 'Could not delete the contact', error: error.message });
  res.json({ message: 'Contact deleted.' });
};

module.exports = { options, register, confirm, list, exportCsv, resend, remove, CATEGORIES, tokenFor };
