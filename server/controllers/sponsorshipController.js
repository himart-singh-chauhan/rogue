// Sponsorship & Advertising (Curtis's template, Dec 3): sponsors build an order on the public "Become a Sponsor"
// page (/advertise), upload their material, see the price, and pay with Stripe. AMPEX reviews each paid order;
// approving it puts the ads live (as sponsors in the chosen placements) for the booked dates, rotating by package.
//
// Pricing (all editable in Admin → Sponsors & Ads → Sponsorship setup, kept in system_settings 'sponsorship_config'):
//   placement price = placement's Basic weekly price × package multiplier × campaign days ÷ 7
//   advertisement size / format fees are charged once; tax is a percentage of the subtotal.
//   Rotations = package rotations per day × campaign days; banners show 20 s per rotation, videos 10 / 30 / 60 s.
// Every price is worked out here on the server: the browser's numbers are never trusted.
const supabase = require('../config/supabase');
const stripe = require('../utils/stripe');
const email = require('../utils/email');
const { captchaProblem } = require('../utils/captcha');
const { notifyAdmins, notifyMember, siteUrl } = require('../utils/notify');

const KEY = 'sponsorship_config';
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const money = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v, d = 0, max = 1e7) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d; };
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
const isUUID = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
const SPOTS = ['homepage_top_banner', 'homepage', 'homepage_sidebar', 'featured', 'records', 'record_page', 'rankings', 'challenges', 'profiles', 'shop', 'livestream', 'video_overlay', 'footer_sponsor', 'live_event', 'video_preroll'];
const DURATIONS = [{ days: 1, label: 'Daily' }, { days: 7, label: 'Weekly' }, { days: 30, label: 'Monthly (30 days)' }, { days: 365, label: 'Yearly' }];

// The template's starting values
const DEFAULT = {
  taxRate: 6.25,
  bannerSeconds: 20,
  videoRuntimes: [10, 30, 60],
  durations: [1, 7, 30, 365],
  formats: [
    ['Small banner', 40], ['Medium banner', 80], ['Large banner', 200], ['Small video', 125], ['Large video', 350],
    ['10-second commercial', 80], ['30-second commercial', 160], ['60-second commercial', 300], ['Company logo', 25],
    ['Banner + picture', 125], ['Banner + video side by side', 250],
  ].map(([label, price]) => ({ key: slug(label), label, price, enabled: true })),
  packages: [
    ['Basic', 25, 1], ['Bronze', 75, 1.6], ['Silver', 150, 2.4], ['Gold', 250, 3.4], ['Platinum', 400, 4.8],
  ].map(([label, dailyRotations, multiplier]) => ({ key: slug(label), label, dailyRotations, multiplier, enabled: true })),
  placements: [
    ['banner', 'Homepage top banner', 250, 'homepage_top_banner'], ['banner', 'Homepage sponsorship', 125, 'homepage'],
    ['banner', 'Featured sponsor homepage', 300, 'featured'], ['banner', 'Explore Records page', 100, 'records'],
    ['banner', 'Individual record page', 50, 'record_page'], ['banner', 'Rankings / leaderboard', 175, 'rankings'],
    ['banner', 'Challenge page', 150, 'challenges'], ['banner', 'Member profile', 80, 'profiles'], ['banner', 'Shop page', 100, 'shop'],
    ['banner', 'Live stream banner', 400, 'livestream'], ['banner', 'Logo over live stream', 350, 'video_overlay'], ['banner', 'Footer logo', 60, 'footer_sponsor'],
    ['video', 'Homepage featured video', 350, 'homepage'], ['video', 'Homepage scrolling video banner', 250, 'homepage_top_banner'],
    ['video', 'Explore Records page video', 150, 'records'], ['video', 'Individual record page video', 100, 'record_page'],
    ['video', 'Challenge page video', 200, 'challenges'], ['video', 'Live stream pre-roll commercial', 450, 'video_preroll'],
    ['video', 'Live stream commercial break', 500, 'video_overlay'],
  ].map(([type, label, price, spot]) => ({ key: `${type}_${slug(label)}`, type, label, price, spot, maxActive: 3, enabled: true })),
};

const cleanConfig = (raw = {}) => {
  const c = { ...DEFAULT, ...(raw || {}) };
  const keyed = (list, fallback) => (Array.isArray(list) && list.length ? list : fallback);
  const used = new Set();
  const uniqueKey = (k, label) => { let key = slug(k || label) || 'item'; let i = 2; while (used.has(key)) key = `${slug(k || label)}_${i++}`; used.add(key); return key; };
  return {
    taxRate: Math.min(num(c.taxRate, 6.25, 100), 100),
    bannerSeconds: Math.max(1, Math.min(num(c.bannerSeconds, 20, 600), 600)),
    videoRuntimes: [10, 30, 60],
    durations: (Array.isArray(c.durations) ? c.durations : DEFAULT.durations).map(Number).filter((d) => DURATIONS.some((x) => x.days === d)),
    formats: keyed(c.formats, DEFAULT.formats).slice(0, 40).map((f) => ({ key: uniqueKey(f.key, f.label), label: text(f.label, 80) || 'Format', price: money(num(f.price)), enabled: f.enabled !== false })),
    packages: keyed(c.packages, DEFAULT.packages).slice(0, 12).map((p) => ({ key: uniqueKey(p.key, p.label), label: text(p.label, 40) || 'Package', dailyRotations: Math.round(num(p.dailyRotations, 25, 100000)), multiplier: Math.round(num(p.multiplier, 1, 1000) * 100) / 100, enabled: p.enabled !== false })),
    placements: keyed(c.placements, DEFAULT.placements).slice(0, 60).map((p) => ({
      key: uniqueKey(p.key, `${p.type}_${p.label}`), type: p.type === 'video' ? 'video' : 'banner', label: text(p.label, 80) || 'Placement',
      price: money(num(p.price)), spot: SPOTS.includes(p.spot) ? p.spot : 'homepage', maxActive: Math.max(1, Math.round(num(p.maxActive, 3, 100))), enabled: p.enabled !== false,
    })),
  };
};
const readConfig = async () => {
  const { data } = await supabase.from('system_settings').select('value').eq('key', KEY).maybeSingle();
  let stored = null; try { stored = data?.value ? JSON.parse(data.value) : null; } catch { stored = null; }
  return cleanConfig(stored || {});
};
const publicConfig = (c) => ({
  ...c,
  formats: c.formats.filter((f) => f.enabled),
  packages: c.packages.filter((p) => p.enabled),
  placements: c.placements.filter((p) => p.enabled).map(({ maxActive, ...p }) => p),
  durations: DURATIONS.filter((d) => c.durations.includes(d.days)),
});
const quote = (base, multiplier, days) => money(base * multiplier * days / 7);

// How many ads already run in a spot during the dates (for "sold out" and to stop overbooking)
const bookedIn = async (spot, start, end) => {
  const { data } = await supabase.from('sponsors').select('id, start_date, end_date, active_status').eq('placement', spot).eq('active_status', true);
  const s = new Date(start || Date.now()); const e = end ? new Date(end) : new Date(s.getTime() + 365 * 86400e3);
  return (data || []).filter((x) => (!x.end_date || new Date(x.end_date) >= s) && (!x.start_date || new Date(x.start_date) <= e)).length;
};

// Turn what the sponsor picked into priced lines (server prices only)
const priceOrder = async (body, config) => {
  const c = config || await readConfig();
  const formats = (Array.isArray(body.formats) ? body.formats : []).map(String);
  const fmtLines = c.formats.filter((f) => f.enabled && formats.includes(f.key)).map((f) => ({ key: f.key, label: f.label, price: f.price }));
  const start = body.startDate && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate) ? body.startDate : new Date().toISOString().slice(0, 10);
  const lines = [];
  for (const sel of (Array.isArray(body.placements) ? body.placements : []).slice(0, 40)) {
    const p = c.placements.find((x) => x.key === sel?.key && x.enabled);
    const pk = c.packages.find((x) => x.key === sel?.package && x.enabled);
    const days = c.durations.includes(Number(sel?.days)) ? Number(sel.days) : null;
    if (!p || !pk || !days) continue;
    const seconds = p.type === 'video' ? ([10, 30, 60].includes(Number(sel.seconds)) ? Number(sel.seconds) : 30) : c.bannerSeconds;
    const end = new Date(new Date(`${start}T00:00:00Z`).getTime() + (days - 1) * 86400e3).toISOString().slice(0, 10);
    const booked = await bookedIn(p.spot, start, end);
    lines.push({
      key: p.key, type: p.type, label: p.label, spot: p.spot, package: pk.key, packageLabel: pk.label, days,
      dailyRotations: pk.dailyRotations, rotations: pk.dailyRotations * days, seconds, multiplier: pk.multiplier,
      basePrice: p.price, price: quote(p.price, pk.multiplier, days), startDate: start, endDate: end,
      available: booked < p.maxActive, slotsLeft: Math.max(0, p.maxActive - booked),
    });
  }
  const adTotal = money(fmtLines.reduce((s, f) => s + f.price, 0));
  const placementTotal = money(lines.reduce((s, l) => s + l.price, 0));
  const subtotal = money(adTotal + placementTotal);
  const tax = money(subtotal * c.taxRate / 100);
  return { formats: fmtLines, placements: lines, adTotal, placementTotal, subtotal, taxRate: c.taxRate, tax, total: money(subtotal + tax), startDate: start };
};

// ---------------------------------------------------------------- public
const getConfig = async (req, res) => {
  try { res.json(publicConfig(await readConfig())); } catch (e) { res.status(500).json({ message: 'Could not load the sponsorship prices' }); }
};
const getQuote = async (req, res) => {
  try { res.json(await priceOrder(req.body || {})); } catch (e) { res.status(500).json({ message: 'Could not price the order', error: e.message }); }
};

const EMAIL_RE = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[a-z]{2,}$/i;
const safeUrl = (u) => { const s = text(u, 500); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
// only files uploaded to our own storage (or a YouTube / Vimeo link) are accepted
const cleanFiles = (files) => (Array.isArray(files) ? files : []).slice(0, 10).map((f) => {
  const url = safeUrl(f?.url);
  const ours = url && (url.includes('.supabase.co/storage/') || /youtube\.com|youtu\.be|vimeo\.com/.test(url));
  return ours ? { url, name: text(f.name, 120) || 'file', type: /^video\//.test(f.type) || /youtube|youtu\.be|vimeo|\.(mp4|mov|webm)(\?|$)/i.test(url) ? 'video' : 'image' } : null;
}).filter(Boolean);

// POST /api/sponsorship/apply (signed in) → saves the order and returns the Stripe payment page
const apply = async (req, res) => {
  const b = req.body || {};
  const company = text(b.company, 160);
  const contactName = text(b.contactName, 120);
  const address = text(b.email, 200).toLowerCase();
  if (!company) return res.status(400).json({ message: 'Please enter your company name.' });
  if (!EMAIL_RE.test(address)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  const captcha = await captchaProblem(req);
  if (captcha) return res.status(400).json({ message: captcha, code: 'captcha_failed' });
  try {
    const order = await priceOrder(b);
    if (!order.placements.length) return res.status(400).json({ message: 'Choose at least one placement, with a package and campaign length.' });
    const full = order.placements.filter((l) => !l.available);
    if (full.length) return res.status(409).json({ message: `Sold out for those dates: ${full.map((l) => l.label).join(', ')}. Choose another start date or placement.` });
    const files = cleanFiles(b.files);
    if (!files.length) return res.status(400).json({ message: 'Please upload your banner, logo or video (or paste a YouTube / Vimeo link).' });
    if (order.total < 0.5) return res.status(400).json({ message: 'The order total is too small to pay by card.' });
    const { data: app, error } = await supabase.from('sponsorship_applications').insert({
      user_id: req.user.id, company, contact_name: contactName || null, email: address, phone: text(b.phone, 40) || null, website: safeUrl(b.website) || text(b.website, 200) || null,
      formats: order.formats, placements: order.placements, ad_total: order.adTotal, placement_total: order.placementTotal,
      subtotal: order.subtotal, tax_rate: order.taxRate, tax: order.tax, total: order.total,
      start_date: order.startDate, end_date: order.placements.reduce((m, l) => (l.endDate > m ? l.endDate : m), order.startDate),
      preferred_time: text(b.preferredTime, 10) || null, time_zone: text(b.timeZone, 40) || null,
      destination_url: safeUrl(b.destinationUrl) || null, instructions: text(b.instructions, 3000) || null, files, status: 'pending_payment',
    }).select('*').single();
    if (error) {
      if (/sponsorship_applications/.test(error.message || '')) return res.status(503).json({ message: 'Sponsorship orders open after the Dec 3 database update.' });
      throw error;
    }
    const lines = [
      ...order.formats.map((f) => ({ name: f.label, description: 'Advertisement format (one-time)', amount: f.price, qty: 1 })),
      ...order.placements.map((l) => ({ name: `${l.label} · ${l.packageLabel}`, description: `${l.days} day${l.days > 1 ? 's' : ''} from ${l.startDate} · ${l.rotations.toLocaleString('en-US')} rotations · ${l.seconds} s each`, amount: l.price, qty: 1 })),
      ...(order.tax > 0 ? [{ name: `Tax (${order.taxRate}%)`, amount: order.tax, qty: 1 }] : []),
    ].filter((l) => l.amount > 0);
    const checkout = await stripe.createCheckout({
      req, kind: 'sponsorship', referenceId: app.id, userId: req.user.id, email: address,
      description: `AMPEX sponsorship: ${company}`, lines, successPath: '/advertise', cancelPath: '/advertise', metadata: { application_id: app.id },
    });
    await supabase.from('sponsorship_applications').update({ payment_id: checkout.paymentId, updated_at: new Date() }).eq('id', app.id);
    res.status(201).json({ id: app.id, checkoutUrl: checkout.url });
  } catch (e) {
    console.error('[Sponsorship] apply error:', e.message);
    res.status(e.status || 500).json({ message: e.status ? e.message : 'Could not start the payment. Please try again.' });
  }
};

// Stripe tells us the order was paid / failed / refunded
const paymentHooks = {
  onPaid: async (payment) => {
    const { data: app } = await supabase.from('sponsorship_applications').select('*').eq('id', payment.reference_id).maybeSingle();
    if (!app || app.status !== 'pending_payment') return;
    await supabase.from('sponsorship_applications').update({ status: 'paid', updated_at: new Date() }).eq('id', app.id);
    const body = [
      `${app.company} paid $${Number(app.total).toFixed(2)} for a sponsorship. Please review it and approve or reject it.`,
      '', ...app.placements.map((l) => `• ${l.label} — ${l.packageLabel}, ${l.days} days from ${l.startDate}, ${Number(l.rotations).toLocaleString('en-US')} rotations × ${l.seconds} s: $${Number(l.price).toFixed(2)}`),
      ...(app.formats || []).map((f) => `• ${f.label}: $${Number(f.price).toFixed(2)}`),
    ].join('\n');
    await notifyAdmins({
      subject: `New paid sponsorship: ${app.company}`, body, link: `${siteUrl()}/admin?tab=sponsorships#applications`, linkText: 'Review the sponsorship',
      team: { name: app.contact_name ? `${app.contact_name} · ${app.company}` : app.company, email: app.email, message: body, boxTitle: 'PAID SPONSORSHIP ORDER', intro: ['A sponsor has paid for advertising on Ampex World Records.', 'Please review the material and approve it to put the ads live.'], outro: [] },
    });
    if (app.user_id) await notifyMember({ userId: app.user_id, subject: 'We received your sponsorship order', body: `Thank you! Your payment of $${Number(app.total).toFixed(2)} for ${app.company} was received. Our team will review your material and put your ads live, usually within 1–2 business days.` });
  },
  onFailed: async (payment) => {
    await supabase.from('sponsorship_applications').update({ status: 'cancelled', updated_at: new Date() }).eq('id', payment.reference_id).eq('status', 'pending_payment');
  },
  onRefund: async (payment, { full } = {}) => {
    if (!full) return;
    const { data: app } = await supabase.from('sponsorship_applications').select('id, status, sponsor_ids').eq('id', payment.reference_id).maybeSingle();
    if (!app) return;
    const ids = Array.isArray(app.sponsor_ids) ? app.sponsor_ids : [];
    if (ids.length) await supabase.from('sponsors').update({ active_status: false, updated_at: new Date() }).in('id', ids);
    await supabase.from('sponsorship_applications').update({ status: app.status === 'rejected' ? 'rejected' : 'refunded', updated_at: new Date() }).eq('id', app.id);
  },
};

// GET /api/sponsorship/mine (signed in): the sponsor's own orders (shown on the page after paying)
const mine = async (req, res) => {
  const { data } = await supabase.from('sponsorship_applications').select('id, company, total, status, start_date, end_date, created_at, placements').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(20);
  res.json(data || []);
};

// ---------------------------------------------------------------- admin
const getConfigAdmin = async (req, res) => { try { res.json({ ...(await readConfig()), spots: SPOTS, allDurations: DURATIONS }); } catch (e) { res.status(500).json({ message: 'Could not load the setup' }); } };
const saveConfig = async (req, res) => {
  try {
    const value = cleanConfig(req.body || {});
    const { error } = await supabase.from('system_settings').upsert({ key: KEY, value: JSON.stringify(value), updated_at: new Date() }, { onConflict: 'key' });
    if (error) throw error;
    await supabase.from('audit_logs').insert({ actor_id: req.user.id, action_type: 'update_sponsorship_config', metadata: { placements: value.placements.length } });
    res.json({ ...value, spots: SPOTS, allDurations: DURATIONS, message: 'Sponsorship prices and settings saved.' });
  } catch (e) { res.status(500).json({ message: 'Could not save', error: e.message }); }
};

const listApplications = async (req, res) => {
  try {
    const { data, error } = await supabase.from('sponsorship_applications').select('*').order('created_at', { ascending: false }).limit(300);
    if (error) throw error;
    // delivered rotations (impressions counted on the site) for approved orders
    const ids = (data || []).flatMap((a) => (Array.isArray(a.sponsor_ids) ? a.sponsor_ids : []));
    const { data: sp } = ids.length ? await supabase.from('sponsors').select('id, views_count, clicks_count, active_status, start_date, end_date').in('id', ids) : { data: [] };
    const byId = Object.fromEntries((sp || []).map((s) => [s.id, s]));
    const today = new Date().toISOString().slice(0, 10);
    res.json((data || []).map((a) => {
      const ads = (a.sponsor_ids || []).map((id) => byId[id]).filter(Boolean);
      const scheduled = (a.placements || []).reduce((s, l) => s + Number(l.rotations || 0), 0);
      const live = a.status === 'approved' && a.end_date && a.end_date < today ? 'expired' : a.status === 'approved' && a.start_date > today ? 'scheduled' : a.status === 'approved' ? 'active' : a.status;
      return { ...a, phase: live, scheduledRotations: scheduled, deliveredRotations: ads.reduce((s, x) => s + (x.views_count || 0), 0), clicks: ads.reduce((s, x) => s + (x.clicks_count || 0), 0) };
    }));
  } catch (e) {
    const missing = /sponsorship_applications/.test(e.message || '');
    res.status(missing ? 400 : 500).json({ message: missing ? 'Sponsorship orders need the Dec 3 database update first (2026-12-03_sponsorship_recruitment.sql).' : 'Could not load the sponsorship orders', error: e.message });
  }
};

// PUT /api/admin/sponsorship/applications/:id/approve  → the ads go live for the booked dates
const approve = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Order not found' });
  try {
    const { data: app } = await supabase.from('sponsorship_applications').select('*').eq('id', req.params.id).maybeSingle();
    if (!app) return res.status(404).json({ message: 'Order not found' });
    if (app.status !== 'paid') return res.status(400).json({ message: app.status === 'approved' ? 'This order is already live.' : 'Only paid orders can be approved.' });
    const config = await readConfig();
    // still room in each placement for these dates?
    for (const l of app.placements || []) {
      const p = config.placements.find((x) => x.key === l.key);
      if (p && await bookedIn(l.spot, l.startDate, l.endDate) >= p.maxActive) return res.status(409).json({ message: `${l.label} is full for ${l.startDate} – ${l.endDate}. Raise its limit in Sponsorship setup, or reject and refund.` });
    }
    const files = app.files || [];
    const image = files.find((f) => f.type === 'image')?.url || null;
    const video = files.find((f) => f.type === 'video')?.url || null;
    const ids = [];
    for (const l of app.placements || []) {
      const isVideo = l.type === 'video' && !!video;
      const row = {
        company_name: app.company, link_url: app.destination_url || app.website || null, placement: l.spot,
        package_type: 'standard', start_date: l.startDate, end_date: l.endDate, description: `${l.label} · ${l.packageLabel}`,
        notes: `Sponsorship order ${String(app.id).slice(0, 8).toUpperCase()} · ${l.rotations} rotations × ${l.seconds} s`,
        active_status: true, banner_url: isVideo ? null : image, logo_url: l.spot === 'footer_sponsor' || l.spot === 'video_overlay' ? image : null,
        video_url: isVideo ? video : null, content_type: isVideo ? 'video' : 'banner',
        price: l.price, price_period: 'one_time', ad_seconds: isVideo && [10, 30, 60].includes(l.seconds) ? l.seconds : null,
        daily_rotations: l.dailyRotations, display_seconds: l.seconds, application_id: app.id, views_count: 0, clicks_count: 0,
      };
      const { data: s, error } = await supabase.from('sponsors').insert(row).select('id').single();
      if (error) throw error;
      ids.push(s.id);
    }
    await supabase.from('sponsorship_applications').update({ status: 'approved', sponsor_ids: ids, reviewed_by: req.user.id, reviewed_at: new Date(), admin_note: text(req.body?.note, 1000) || null, updated_at: new Date() }).eq('id', app.id);
    await supabase.from('audit_logs').insert({ actor_id: req.user.id, action_type: 'approve_sponsorship', metadata: { application: app.id, ads: ids.length } });
    if (app.user_id) await notifyMember({ userId: app.user_id, subject: 'Your sponsorship is approved', body: `Great news! Your ads for ${app.company} are approved and will run from ${app.start_date} to ${app.end_date}. Thank you for supporting Ampex World Records.` });
    if (email.emailEnabled()) {
      const m = email.buildEmail({ subject: 'Your Ampex World Records sponsorship is approved', body: `Your ads for ${app.company} are approved and will run from ${app.start_date} to ${app.end_date}.\n\nThank you for sponsoring Ampex World Records!`, buttonText: 'Visit Ampex World Records', buttonUrl: siteUrl(), member: { name: app.contact_name || app.company }, kind: 'account' });
      await email.send({ to: app.email, subject: m.subject, html: m.html, text: m.text }).catch(() => {});
    }
    res.json({ message: `Approved. ${ids.length} ad${ids.length === 1 ? ' is' : 's are'} now scheduled. You can adjust them under Sponsors & Ads.`, sponsorIds: ids });
  } catch (e) {
    console.error('[Sponsorship] approve error:', e.message);
    res.status(500).json({ message: 'Could not approve the order', error: e.message });
  }
};

// PUT /api/admin/sponsorship/applications/:id/reject { reason }  → refunds the payment in full
const reject = async (req, res) => {
  if (!isUUID(req.params.id)) return res.status(404).json({ message: 'Order not found' });
  const reason = text(req.body?.reason, 1000);
  if (reason.length < 3) return res.status(400).json({ message: 'Please write a short reason for the sponsor.' });
  try {
    const { data: app } = await supabase.from('sponsorship_applications').select('*').eq('id', req.params.id).maybeSingle();
    if (!app) return res.status(404).json({ message: 'Order not found' });
    if (!['paid', 'pending_payment'].includes(app.status)) return res.status(400).json({ message: 'This order can no longer be rejected here. Deactivate its ads under Sponsors & Ads.' });
    let refunded = false;
    if (app.status === 'paid' && app.payment_id) {
      const { data: pay } = await supabase.from('payments').select('stripe_payment_intent_id, status').eq('id', app.payment_id).maybeSingle();
      if (pay?.stripe_payment_intent_id && pay.status === 'paid') {
        await stripe.getStripe().refunds.create({ payment_intent: pay.stripe_payment_intent_id, metadata: { reason: 'sponsorship rejected' } }, { idempotencyKey: `sponsorship-reject-${app.id}` });
        refunded = true;
      }
    }
    await supabase.from('sponsorship_applications').update({ status: 'rejected', admin_note: reason, reviewed_by: req.user.id, reviewed_at: new Date(), updated_at: new Date() }).eq('id', app.id);
    await supabase.from('audit_logs').insert({ actor_id: req.user.id, action_type: 'reject_sponsorship', metadata: { application: app.id, refunded } });
    if (email.emailEnabled()) {
      const m = email.buildEmail({ subject: 'About your Ampex World Records sponsorship', body: `Thank you for your interest in sponsoring Ampex World Records. Unfortunately we can't run this order:\n\n${reason}${refunded ? `\n\nYour payment of $${Number(app.total).toFixed(2)} has been refunded in full; it usually shows on your statement within 5–10 business days.` : ''}\n\nYou're welcome to send a new order at ${siteUrl()}/advertise.`, member: { name: app.contact_name || app.company }, kind: 'account' });
      await email.send({ to: app.email, subject: m.subject, html: m.html, text: m.text }).catch(() => {});
    }
    res.json({ message: refunded ? 'Rejected and refunded in full. The sponsor was emailed.' : 'Rejected. The sponsor was emailed.' });
  } catch (e) {
    console.error('[Sponsorship] reject error:', e.message);
    res.status(500).json({ message: 'Could not reject the order', error: e.message });
  }
};

module.exports = { getConfig, getQuote, apply, mine, paymentHooks, getConfigAdmin, saveConfig, listApplications, approve, reject, cleanConfig, priceOrder, DEFAULT };
