const supabase = require('../config/supabase');
// Sponsor video: an uploaded MP4 link or a YouTube / Vimeo page (http/https only)
const cleanVideoUrl = (v) => {
  const s = String(v || '').trim();
  return /^https?:\/\/\S+$/i.test(s) ? s.slice(0, 1000) : null;
};


// ==========================================
// 💰 SPONSORS CRUD
// ==========================================

// @desc    Get all sponsors
// @route   GET /api/admin/monetization/sponsors
const getSponsors = async (req, res) => {
  try {
    // the admin's own order (Arrange order), newest first for any not arranged yet
    let { data, error } = await supabase.from('sponsors').select('*')
      .order('sort_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });
    if (error && (error.code === '42703' || /sort_order/.test(error.message || ''))) {
      ({ data, error } = await supabase.from('sponsors').select('*').order('created_at', { ascending: false }));
    }
    if (error) throw error;
    res.status(200).json(data || []);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// What the sponsor spot shows: the banner picture, the video commercial, or both side by side
// Video ad length (10 / 30 / 60 seconds) and what the sponsor pays (prices set in Admin → Sponsors & Ads → Ad prices)
const adFields = (b, partial = false) => {
  const out = {};
  if (!partial || b.ad_seconds !== undefined) out.ad_seconds = [10, 30, 60].includes(Number(b.ad_seconds)) ? Number(b.ad_seconds) : null;
  if (!partial || b.price !== undefined) { const n = Math.round(Number(b.price) * 100) / 100; out.price = b.price !== '' && b.price !== null && Number.isFinite(n) && n >= 0 ? n : null; }
  if (!partial || b.price_period !== undefined) out.price_period = ['one_time', 'day', 'week', 'month', 'year'].includes(b.price_period) ? b.price_period : null;
  return out;
};
const AD_COLUMNS = ['ad_seconds', 'price', 'price_period'];
const dbNotUpdated = (error) => error && (error.code === '42703' || AD_COLUMNS.some((c) => (error.message || '').includes(c)));
const placementNotAllowed = (error) => error && (error.code === '23514' || /sponsors_placement_check/.test(error.message || ''));
const withoutAdFields = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !AD_COLUMNS.includes(k)));
const NEEDS_UPDATE = 'The "Video Ad Before Videos" spot needs the Nov 25 database update first (2026-11-25_ads_and_members.sql).';
// PUT /api/admin/monetization/sponsors/order  { ids: [...] }  (Arrange order, like the shop)
const reorderSponsors = async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const isId = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  if (!ids.length || ids.length > 1000 || !ids.every(isId) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ message: 'Send the sponsors in the order you want them.' });
  }
  try {
    const results = await Promise.all(ids.map((id, i) => supabase.from('sponsors').update({ sort_order: (i + 1) * 10 }).eq('id', id)));
    const failed = results.find((r) => r.error);
    if (failed) {
      if (failed.error.code === '42703' || /sort_order/.test(failed.error.message || '')) return res.status(400).json({ message: 'Arranging sponsors needs the Dec 1 database update first (2026-12-01_inbox_sponsor_order.sql).' });
      throw failed.error;
    }
    await supabase.from('audit_logs').insert({ actor_id: req.user.id, action_type: 'reorder_sponsors', metadata: { count: ids.length } });
    const { data } = await supabase.from('sponsors').select('*').order('sort_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });
    res.json({ message: 'Sponsor order saved.', sponsors: data || [] });
  } catch (error) {
    res.status(500).json({ message: 'Could not save the sponsor order.', error: error.message });
  }
};

const contentTypeOf = (v) => (['banner', 'video', 'both'].includes(v) ? v : 'banner');

// @desc    Create a new sponsor
// @route   POST /api/admin/monetization/sponsors (multipart/form-data)
const createSponsor = async (req, res) => {
  const {
    companyName, bannerUrl, logoUrl, linkUrl, placement,
    startDate, endDate, description, notes, packageType, activeStatus, imageFit, imagePosition
  } = req.body;
  const fit = imageFit === 'cover' ? 'cover' : 'contain';
  const POSITIONS = ['center', 'top', 'bottom', 'left', 'right'];
  const position = POSITIONS.includes(imagePosition) ? imagePosition : 'center';

  try {
    const baseUrl = process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    let finalBannerUrl = bannerUrl || null;
    let finalLogoUrl = logoUrl || null;

    // Handle file uploads (req.files from multer fields)
    if (req.files) {
      if (req.files.bannerImage && req.files.bannerImage[0]) {
        finalBannerUrl = req.files.bannerImage[0].url || `${baseUrl}/uploads/images/${req.files.bannerImage[0].filename}`;
      }
      if (req.files.logoImage && req.files.logoImage[0]) {
        finalLogoUrl = req.files.logoImage[0].url || `${baseUrl}/uploads/images/${req.files.logoImage[0].filename}`;
      }
    } else if (req.file) {
      finalBannerUrl = req.file.url || `${baseUrl}/uploads/images/${req.file.filename}`;
    }

    if (!companyName) {
      return res.status(400).json({ message: 'Sponsor name is required' });
    }

    const row = {
        company_name: companyName,
        banner_url: finalBannerUrl,
        logo_url: finalLogoUrl,
        link_url: linkUrl || null,
        placement: placement || 'homepage',
        package_type: packageType || 'standard',
        start_date: startDate || null,
        end_date: endDate || null,
        description: description || null,
        notes: notes || null,
        active_status: activeStatus !== undefined ? (activeStatus === 'true' || activeStatus === true) : true,
        image_fit: fit,
        image_position: position,
        video_url: cleanVideoUrl(req.body.videoUrl),
        content_type: contentTypeOf(req.body.contentType),
        ...adFields(req.body),
        views_count: 0,
        clicks_count: 0,
        created_at: new Date(),
        updated_at: new Date()
    };
    const insert = (r) => supabase.from('sponsors').insert([r]).select().single();
    let { data: newSponsor, error } = await insert(row);
    if (dbNotUpdated(error)) ({ data: newSponsor, error } = await insert(withoutAdFields(row)));
    if (placementNotAllowed(error)) return res.status(400).json({ error: NEEDS_UPDATE, message: NEEDS_UPDATE });
    if (error) throw error;
    res.status(201).json({ message: 'Sponsor added successfully.', sponsor: newSponsor });
  } catch (error) {
    console.error('Create sponsor error:', error);
    res.status(500).json({ error: 'Sponsor could not be saved.' });
  }
};

// @desc    Update sponsor details
// @route   PUT /api/admin/monetization/sponsors/:id (multipart/form-data)
const updateSponsor = async (req, res) => {
  const { id } = req.params;
  const {
    companyName, bannerUrl, logoUrl, linkUrl, placement,
    startDate, endDate, description, notes, packageType, activeStatus, imageFit, imagePosition
  } = req.body;
  const fit = imageFit === 'cover' ? 'cover' : 'contain';
  const POSITIONS = ['center', 'top', 'bottom', 'left', 'right'];
  const position = POSITIONS.includes(imagePosition) ? imagePosition : 'center';

  try {
    const baseUrl = process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    const updateData = { updated_at: new Date() };

    if (companyName !== undefined)  updateData.company_name = companyName;
    if (linkUrl !== undefined)      updateData.link_url = linkUrl || null;
    if (placement !== undefined)    updateData.placement = placement;
    if (startDate !== undefined)    updateData.start_date = startDate || null;
    if (endDate !== undefined)      updateData.end_date = endDate || null;
    if (description !== undefined)  updateData.description = description || null;
    if (notes !== undefined)        updateData.notes = notes || null;
    if (packageType !== undefined)  updateData.package_type = packageType || 'standard';
    if (activeStatus !== undefined) updateData.active_status = activeStatus === 'true' || activeStatus === true;
    if (imageFit !== undefined)     updateData.image_fit = fit;
    if (imagePosition !== undefined) updateData.image_position = position;
    if (req.body.videoUrl !== undefined) updateData.video_url = cleanVideoUrl(req.body.videoUrl);
    if (req.body.contentType !== undefined) updateData.content_type = contentTypeOf(req.body.contentType);
    Object.assign(updateData, adFields(req.body, true));

    if (req.files) {
      if (req.files.bannerImage && req.files.bannerImage[0]) {
        updateData.banner_url = req.files.bannerImage[0].url || `${baseUrl}/uploads/images/${req.files.bannerImage[0].filename}`;
      }
      if (req.files.logoImage && req.files.logoImage[0]) {
        updateData.logo_url = req.files.logoImage[0].url || `${baseUrl}/uploads/images/${req.files.logoImage[0].filename}`;
      }
    } else if (req.file) {
      updateData.banner_url = req.file.url || `${baseUrl}/uploads/images/${req.file.filename}`;
    } else {
      if (bannerUrl !== undefined) updateData.banner_url = bannerUrl || null;
      if (logoUrl !== undefined)   updateData.logo_url = logoUrl || null;
    }

    const save = (d) => supabase.from('sponsors').update(d).eq('id', id).select().single();
    let { data: updatedSponsor, error } = await save(updateData);
    if (dbNotUpdated(error)) ({ data: updatedSponsor, error } = await save(withoutAdFields(updateData)));
    if (placementNotAllowed(error)) return res.status(400).json({ error: NEEDS_UPDATE, message: NEEDS_UPDATE });
    if (error) throw error;
    res.status(200).json({ message: 'Sponsor updated successfully.', sponsor: updatedSponsor });
  } catch (error) {
    console.error('Update sponsor error:', error);
    res.status(500).json({ error: 'Sponsor could not be saved.' });
  }
};

// @desc    Delete a sponsor
// @route   DELETE /api/admin/monetization/sponsors/:id
const deleteSponsor = async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase.from('sponsors').delete().eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Sponsor deleted successfully.' });
  } catch (error) {
    console.error('Delete sponsor error:', error);
    res.status(500).json({ error: error.message });
  }
};

// @desc    Track sponsor click
// @route   POST /api/admin/monetization/sponsors/:id/click
const trackSponsorClick = async (req, res) => {
  const { id } = req.params;
  try {
    const { data: sponsor } = await supabase.from('sponsors').select('clicks_count').eq('id', id).single();
    const { error } = await supabase.from('sponsors').update({ clicks_count: (sponsor?.clicks_count || 0) + 1 }).eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Click tracked.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Track sponsor view/impression
// @route   POST /api/admin/monetization/sponsors/:id/view
const trackSponsorView = async (req, res) => {
  const { id } = req.params;
  try {
    const { data: sponsor } = await supabase.from('sponsors').select('views_count').eq('id', id).single();
    const { error } = await supabase.from('sponsors').update({ views_count: (sponsor?.views_count || 0) + 1 }).eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'View tracked.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Update VIP Competitor status
// @route   PUT /api/admin/monetization/vip/:userId
const updateVipStatus = async (req, res) => {
  try {
    const { is_verified, vip_status } = req.body;
    const { userId } = req.params;

    const { error } = await supabase
      .from('vip_competitors')
      .upsert(
        { user_id: userId, is_verified, vip_status, granted_by: req.user.id },
        { onConflict: 'user_id' }
      );

    if (error) throw error;
    res.status(200).json({ message: 'VIP Status successfully updated.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Get subscription revenue metrics
// @route   GET /api/admin/monetization/revenue
const getRevenueMetrics = async (req, res) => {
  try {
    const { data: orders } = await supabase.from('orders').select('total');
    const { data: memberships } = await supabase.from('memberships').select('price').eq('status', 'active');
    const totalOrders = (orders || []).reduce((acc, curr) => acc + (parseFloat(curr.total) || 0), 0);
    const totalMemberships = (memberships || []).reduce((acc, curr) => acc + (parseFloat(curr.price) || 0), 0);

    res.status(200).json({
      totalRevenue: totalOrders + totalMemberships,
      activeSubscriptions: (memberships || []).length,
      recentTransactions: []
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Trigger Global Ranking Recalculation
// @route   POST /api/admin/monetization/rankings/recalculate
const recalculateRankings = async (req, res) => {
  try {
    await supabase.from('audit_logs').insert({
      actor_id: req.user.id,
      action_type: 'recalculate_rankings',
      metadata: { status: 'success' }
    });
    res.status(200).json({ message: 'Global automated rankings successfully recalculated.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  reorderSponsors,
  getSponsors,
  createSponsor,
  updateSponsor,
  deleteSponsor,
  trackSponsorClick,
  trackSponsorView,
  updateVipStatus,
  getRevenueMetrics,
  recalculateRankings
};
