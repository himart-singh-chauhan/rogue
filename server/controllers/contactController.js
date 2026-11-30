// Contact Us form and the admin inbox (Admin → Inquiries).
//
// A message is saved (with its files kept privately in the 'contact-files' storage bucket), emailed to the right
// AMPEX mailbox in the AMPEX TEAM template with Reply-To set to the sender and the files attached + linked, and
// the admins are alerted ("Open Inquiries" opens the message in the admin inbox). The sender gets a copy.
// In the inbox the team reads messages, opens the files, replies (the reply is emailed to the member), and
// marks / archives / deletes them.
const crypto = require('crypto');
const multer = require('multer');
const supabase = require('../config/supabase');
const email = require('../utils/email');
const { captchaProblem } = require('../utils/captcha');
const { notifyAdmins, siteUrl } = require('../utils/notify');
const { readCompany } = require('./companyController');

const BUCKET = 'contact-files';
const MAX_FILES = 3;
const MAX_TOTAL = 4 * 1024 * 1024; // the whole request must stay under the server's 4.5 MB limit
const OK_TYPES = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
const EMAIL_LINK_SECONDS = 30 * 24 * 3600; // links in the emails
const INBOX_LINK_SECONDS = 3600; // links shown in the admin inbox (made fresh on every load)
const STATUSES = ['new', 'read', 'replied', 'archived'];
const isUUID = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: MAX_FILES, fileSize: MAX_TOTAL },
  fileFilter: (req, file, cb) => (OK_TYPES.test(file.mimetype) ? cb(null, true) : cb(Object.assign(new Error('Attach JPG, PNG or PDF files only. For videos, paste a YouTube or Google Drive link in your message.'), { status: 400 }))),
}).array('files', MAX_FILES);

// Which AMPEX address gets which kind of message
const MAILBOX_FOR = {
  'record submission': 'submissions',
  'media inquiry': 'partners',
  'partnership opportunity': 'partners',
  'advertising': 'partners',
};
const EMAIL_RE = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[a-z]{2,}$/i;
const text = (v, max) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const missingColumn = (error) => error && (error.code === '42703' || /column .* does not exist|schema cache/i.test(error.message || ''));
const inboxUrl = (id) => `${siteUrl()}/admin?tab=inquiries${id ? `&id=${id}` : ''}`;
const safeName = (n) => String(n || 'file').replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 100) || 'file';

// Keep each attached file privately; returns [{ name, path, type, size }] (files that could not be stored are skipped)
const storeFiles = async (files) => {
  const month = new Date().toISOString().slice(0, 7);
  const out = [];
  for (const f of files) {
    const name = safeName(f.originalname);
    const path = `${month}/${crypto.randomUUID()}-${name.replace(/ /g, '_')}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, f.buffer, { contentType: f.mimetype, upsert: false });
    if (error) { console.warn('[Contact] could not store', name, error.message); continue; }
    out.push({ name, path, type: f.mimetype, size: f.size });
  }
  return out;
};
const signed = async (attachments, seconds) => {
  const list = Array.isArray(attachments) ? attachments.filter((a) => a && a.path) : [];
  if (!list.length) return [];
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(list.map((a) => a.path), seconds);
  return list.map((a, i) => ({ name: a.name, type: a.type, size: a.size, url: data?.[i]?.signedUrl || null }));
};

const submitContact = (req, res) => upload(req, res, async (uploadError) => {
  if (uploadError) {
    const tooBig = uploadError.code === 'LIMIT_FILE_SIZE' || uploadError.code === 'LIMIT_FILE_COUNT';
    return res.status(400).json({ message: tooBig ? `Attach up to ${MAX_FILES} files, 4 MB in total. For videos, paste a link in your message.` : uploadError.message });
  }
  const b = req.body || {};
  const name = text(b.name, 120);
  const from = text(b.email, 200).toLowerCase();
  const subject = text(b.subject, 80) || 'General Question';
  const message = text(b.message, 5000);
  if (!name) return res.status(400).json({ message: 'Please enter your name.' });
  if (!EMAIL_RE.test(from)) return res.status(400).json({ message: 'Please enter a valid email address so we can reply.' });
  if (message.length < 2) return res.status(400).json({ message: 'Please write your message.' });
  const files = req.files || [];
  if (files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL) return res.status(400).json({ message: 'Attach up to 4 MB in total. For videos, paste a link in your message.' });
  const captcha = await captchaProblem(req);
  if (captcha) return res.status(400).json({ message: captcha, code: 'captcha_failed' });

  try {
    const stored = files.length ? await storeFiles(files) : [];
    const fileNote = files.length ? `\n\nAttached: ${files.map((f) => safeName(f.originalname)).join(', ')}` : '';
    const row = { name, email: from, subject, message, attachments: stored, status: 'new' };
    let { data: saved, error } = await supabase.from('contact_messages').insert([row]).select('id').single();
    if (missingColumn(error)) ({ data: saved, error } = await supabase.from('contact_messages').insert([{ name, email: from, subject, message: message + fileNote }]).select('id').single());
    if (error) throw error;

    const company = await readCompany().catch(() => null);
    const box = MAILBOX_FOR[subject.toLowerCase()] || 'support';
    const to = company?.emails?.[box] || company?.emails?.support || 'support@ampexworldrecords.com';
    const links = await signed(stored, EMAIL_LINK_SECONDS);
    // files that couldn't be stored still show by name
    const listed = links.length ? links : files.map((f) => ({ name: safeName(f.originalname), type: f.mimetype, url: null }));
    const attachFiles = files.map((f) => ({ filename: safeName(f.originalname), content: f.buffer, contentType: f.mimetype }));
    const team = { name, email: from, message, attachments: listed, alsoEmailedTo: to };
    const emailSubject = `[Contact] ${subject}: ${name}`;
    let emailed = false;
    if (email.emailEnabled()) {
      try {
        const msg = email.buildTeamEmail({ subject: emailSubject, buttonText: 'Open Inquiries', buttonUrl: inboxUrl(saved.id), ...team, alsoEmailedTo: undefined });
        await email.send({ to, replyTo: `"${name.replace(/"/g, '')}" <${from}>`, subject: msg.subject, html: msg.html, text: msg.text, attachments: attachFiles });
        emailed = true;
      } catch (e) { console.error('[Contact] could not email', to, e.message); }
      // the sender's copy (member template)
      try {
        const confirm = email.buildEmail({
          subject: 'We received your message',
          body: `Thank you for contacting Ampex World Records. We received your message about "${subject}" and will reply to ${from} as soon as possible, usually within 1–2 business days.\n\nYour message:\n${message.slice(0, 1500)}`,
          member: { name }, kind: 'account',
        });
        await email.send({ to: from, replyTo: to, subject: confirm.subject, html: confirm.html, text: confirm.text });
      } catch (e) { console.warn('[Contact] confirmation not sent:', e.message); }
    }
    // the admins' inbox on the site + the team email to the admin address
    await notifyAdmins({
      subject: emailSubject,
      body: `${name} (${from}) wrote:\n\n${message.slice(0, 2000)}${fileNote}${emailed ? `\n\nAlso emailed to ${to}.` : ''}`,
      link: inboxUrl(saved.id), linkText: 'Open Inquiries',
      team: { ...team, alsoEmailedTo: emailed ? to : undefined },
      files: attachFiles,
    });
    res.status(201).json({ id: saved.id, emailed, message: 'Thank you! Your message was sent. We emailed you a copy and will reply soon.' });
  } catch (e) {
    console.error('[Contact] error:', e.message);
    res.status(500).json({ message: 'Your message could not be sent. Please email support@ampexworldrecords.com.' });
  }
});

// ---------------------------------------------------------------- Admin inbox
// GET /api/admin/contacts
const listInquiries = async (req, res) => {
  try {
    const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    const rows = await Promise.all((data || []).map(async (m) => ({
      ...m,
      status: m.status || 'new',
      attachments: await signed(m.attachments, INBOX_LINK_SECONDS),
    })));
    res.json(rows);
  } catch (e) {
    res.status(500).json({ message: 'Could not load the inquiries', error: e.message });
  }
};

const needsUpdate = (res) => res.status(400).json({ message: 'The inbox needs the Dec 1 database update first (2026-12-01_inbox_sponsor_order.sql).' });

// PUT /api/admin/contacts/:id  { status }
const updateInquiry = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  const status = req.body?.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Unknown status' });
  const patch = { status, ...(status === 'read' ? { read_at: new Date() } : {}) };
  const { data, error } = await supabase.from('contact_messages').update(patch).eq('id', req.params.id).select('id, status').maybeSingle();
  if (missingColumn(error)) return needsUpdate(res);
  if (error) return res.status(500).json({ message: 'Could not update the message', error: error.message });
  if (!data) return res.status(404).json({ message: 'Message not found' });
  res.json(data);
};

// POST /api/admin/contacts/:id/reply  { message }
const replyInquiry = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  const reply = text(req.body?.message, 8000);
  if (reply.length < 2) return res.status(400).json({ message: 'Write your reply first.' });
  if (!email.emailEnabled()) return res.status(503).json({ message: 'Email is not set up on the server, so the reply cannot be sent.' });
  try {
    const { data: m } = await supabase.from('contact_messages').select('*').eq('id', req.params.id).maybeSingle();
    if (!m) return res.status(404).json({ message: 'Message not found' });
    const company = await readCompany().catch(() => null);
    const box = MAILBOX_FOR[String(m.subject || '').toLowerCase()] || 'support';
    const teamBox = company?.emails?.[box] || company?.emails?.support || 'support@ampexworldrecords.com';
    const original = String(m.message || '').slice(0, 1500);
    const out = email.buildEmail({
      subject: `Re: ${m.subject || 'Your message to Ampex World Records'}`,
      body: `${reply}\n\n— Your message to us${m.created_at ? ` (${new Date(m.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })})` : ''}:\n${original}`,
      member: { name: m.name }, kind: 'account',
    });
    await email.send({ to: m.email, replyTo: teamBox, subject: out.subject, html: out.html, text: out.text });
    const { error } = await supabase.from('contact_messages').update({ status: 'replied', reply, replied_at: new Date(), replied_by: req.user.id }).eq('id', m.id);
    await supabase.from('audit_logs').insert({ actor_id: req.user.id, action_type: 'reply_inquiry', metadata: { contactId: m.id } });
    res.json({ ok: true, saved: !error, message: error ? `Reply sent to ${m.email}. (Run the Dec 1 database update to keep replies in the inbox.)` : `Reply sent to ${m.email}.` });
  } catch (e) {
    console.error('[Inbox] reply failed:', e.message);
    res.status(500).json({ message: 'The reply could not be sent. Please try again.', error: e.message });
  }
};

// DELETE /api/admin/contacts/:id  (removes its files too)
const deleteInquiry = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  try {
    const { data: m } = await supabase.from('contact_messages').select('*').eq('id', req.params.id).maybeSingle();
    if (!m) return res.status(404).json({ message: 'Message not found' });
    const paths = (Array.isArray(m.attachments) ? m.attachments : []).map((a) => a?.path).filter(Boolean);
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    const { error } = await supabase.from('contact_messages').delete().eq('id', m.id);
    if (error) throw error;
    res.json({ message: 'Message deleted.' });
  } catch (e) {
    res.status(500).json({ message: 'Could not delete the message', error: e.message });
  }
};

module.exports = { submitContact, listInquiries, updateInquiry, replyInquiry, deleteInquiry, BUCKET };
