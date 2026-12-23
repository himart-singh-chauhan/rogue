const supabase = require('../config/supabase');

// Paid events only reveal their stream/video URL to admins and active ticket holders.
const ticketedEventIds = async (user) => {
  if (!user) return new Set();
  const { data } = await supabase
    .from('tickets')
    .select('event_id, status, expires_at')
    .eq('user_id', user.id)
    .in('status', ['active', 'used']);
  const now = new Date();
  return new Set((data || []).filter((t) => !t.expires_at || new Date(t.expires_at) > now).map((t) => t.event_id));
};

const gateMedia = (formatted, raw, user, tickets) => {
  if (!raw.is_paid || (user && user.is_admin) || tickets.has(raw.id)) return formatted;
  return { ...formatted, streamUrl: '', videoUrl: '', locked: true };
};

// "Live" only while an event is really on: an event left live for more than 12 hours (and not broadcasting on
// Mux right now), or still "upcoming" a day after its date without ever starting, is moved to the past.
// Admins can always change it back. Runs at most once a minute.
let lastTidy = 0;
const tidyStaleEvents = async () => {
  if (Date.now() - lastTidy < 60 * 1000) return;
  lastTidy = Date.now();
  try {
    const now = Date.now();
    const { data } = await supabase.from('events').select('id, status, date, started_at, mux_status').in('status', ['live', 'upcoming']);
    const staleLive = (data || []).filter((e) => e.status === 'live' && e.mux_status !== 'active' && new Date(e.started_at || e.date).getTime() < now - 12 * 3600 * 1000).map((e) => e.id);
    const neverHeld = (data || []).filter((e) => e.status === 'upcoming' && !e.started_at && e.date && new Date(e.date).getTime() < now - 24 * 3600 * 1000).map((e) => e.id);
    const at = new Date().toISOString();
    if (staleLive.length) await supabase.from('events').update({ status: 'completed', is_live: false, ended_at: at, updated_at: at }).in('id', staleLive);
    if (neverHeld.length) await supabase.from('events').update({ status: 'completed', is_live: false, updated_at: at }).in('id', neverHeld);
  } catch (e) {
    console.warn('[Events] tidy failed:', e.message);
  }
};
const isFinished = (e) => ['completed', 'past'].includes(String(e.status || '').toLowerCase());

// @desc    Get all events
// @route   GET /api/events
// @access  Public
const getEvents = async (req, res) => {
  try {
    await tidyStaleEvents();
    const { data: all, error } = await supabase
      .from('events')
      .select('*')
      .order('date', { ascending: true });

    if (error) throw error;
    // Finished events appear in the public Past list only once an admin approves them
    const events = req.user?.is_admin ? (all || []) : (all || []).filter((e) => !isFinished(e) || e.replay_approved === true);
    const tickets = await ticketedEventIds(req.user);

    // Map camelCase fields to match previous Mongoose models for frontend compatibility
    const formattedEvents = (events || []).map(e => gateMedia({
      _id: e.id,
      id: e.id,
      title: e.title,
      description: e.description,
      date: e.date,
      location: e.location,
      image: e.image_url,
      imageUrl: e.image_url,
      isLive: e.is_live,
      streamUrl: e.stream_url,
      isPaid: e.is_paid,
      ticketPrice: e.ticket_price,
      competitors: e.competitors,
      judges: e.judges,
      isFeatured: e.is_featured,
      videoUrl: e.video_url || '',
      ticketLink: e.ticket_link || '',
      sponsors: e.sponsors || '',
      rules: e.rules || '',
      status: e.status || 'upcoming',
      category: e.category || 'WORLD RECORD',
      hasMuxStream: !!e.mux_playback_id,
      muxStatus: e.mux_status || null,
      hasRecording: !!e.mux_recording_playback_id,
      chatEnabled: e.chat_enabled !== false,
      replayEnabled: e.replay_enabled !== false,
      startedAt: e.started_at || null,
      endedAt: e.ended_at || null,
      replayApproved: e.replay_approved === true,
      createdAt: e.created_at,
      updatedAt: e.updated_at
    }, e, req.user, tickets));

    res.json(formattedEvents);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Get single event
// @route   GET /api/events/:id
// @access  Public
const getEventById = async (req, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
      return res.status(404).json({ message: 'Event not found' });
    }
    const { data: event, error } = await supabase
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();

    if (error || !event) {
      return res.status(404).json({ message: 'Event not found' });
    }
    const tickets = await ticketedEventIds(req.user);

    const formattedEvent = {
      _id: event.id,
      id: event.id,
      title: event.title,
      description: event.description,
      date: event.date,
      location: event.location,
      image: event.image_url,
      imageUrl: event.image_url,
      isLive: event.is_live,
      streamUrl: event.stream_url,
      isPaid: event.is_paid,
      ticketPrice: event.ticket_price,
      competitors: event.competitors,
      judges: event.judges,
      isFeatured: event.is_featured,
      videoUrl: event.video_url || '',
      ticketLink: event.ticket_link || '',
      sponsors: event.sponsors || '',
      rules: event.rules || '',
      status: event.status || 'upcoming',
      category: event.category || 'WORLD RECORD',
      hasMuxStream: !!event.mux_playback_id,
      muxStatus: event.mux_status || null,
      hasRecording: !!event.mux_recording_playback_id,
      chatEnabled: event.chat_enabled !== false,
      replayEnabled: event.replay_enabled !== false,
      replayApproved: event.replay_approved === true,
      startedAt: event.started_at || null,
      endedAt: event.ended_at || null,
      createdAt: event.created_at,
      updatedAt: event.updated_at
    };

    res.json(gateMedia(formattedEvent, event, req.user, tickets));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Create new event
// @route   POST /api/events
// @access  Private/Admin
const createEvent = async (req, res) => {
  const { title, description, date, location, image, imageUrl, isLive, streamUrl, isPaid, ticketPrice, competitors, judges, isFeatured, videoUrl, ticketLink, sponsors, rules, status, category } = req.body;

  try {
    if (!title || !description || !date || !location) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    if (isPaid && !ticketPrice) {
      return res.status(400).json({ message: 'Ticket price is required for paid events' });
    }

    const { data: event, error } = await supabase
      .from('events')
      .insert([{
        title,
        description,
        date,
        location,
        image_url: imageUrl || image || '',
        is_live: isLive || false,
        stream_url: streamUrl || '',
        is_paid: isPaid || false,
        ticket_price: isPaid ? parseFloat(ticketPrice) : 0.00,
        competitors: competitors || '',
        judges: judges || '',
        is_featured: isFeatured || false,
        video_url: videoUrl || '',
        ticket_link: ticketLink || '',
        sponsors: sponsors || '',
        rules: rules || '',
        status: status || 'upcoming',
        category: category || 'WORLD RECORD'
      }])
      .select()
      .single();

    if (error) throw error;

    const formattedEvent = {
      _id: event.id,
      id: event.id,
      title: event.title,
      description: event.description,
      date: event.date,
      location: event.location,
      image: event.image_url,
      imageUrl: event.image_url,
      isLive: event.is_live,
      streamUrl: event.stream_url,
      isPaid: event.is_paid,
      ticketPrice: event.ticket_price,
      competitors: event.competitors,
      judges: event.judges,
      isFeatured: event.is_featured,
      videoUrl: event.video_url || '',
      ticketLink: event.ticket_link || '',
      sponsors: event.sponsors || '',
      rules: event.rules || '',
      status: event.status || 'upcoming',
      category: event.category || 'WORLD RECORD',
      hasMuxStream: !!event.mux_playback_id,
      muxStatus: event.mux_status || null,
      hasRecording: !!event.mux_recording_playback_id,
      chatEnabled: event.chat_enabled !== false,
      replayEnabled: event.replay_enabled !== false,
      replayApproved: event.replay_approved === true,
      startedAt: event.started_at || null,
      endedAt: event.ended_at || null,
      createdAt: event.created_at,
      updatedAt: event.updated_at
    };

    res.status(201).json({ message: 'Event created successfully', event: formattedEvent });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Update event
// @route   PUT /api/events/:id
// @access  Private/Admin
const updateEvent = async (req, res) => {
  const { title, description, date, location, image, imageUrl, isLive, streamUrl, isPaid, ticketPrice, competitors, judges, isFeatured, videoUrl, ticketLink, sponsors, rules, status, category } = req.body;

  try {
    // Check if event exists
    const { data: existingEvent, error: findError } = await supabase
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (findError || !existingEvent) {
      return res.status(404).json({ message: 'Event not found' });
    }

    if (isPaid && !ticketPrice) {
      return res.status(400).json({ message: 'Ticket price is required for paid events' });
    }

    const updates = {
      title: title !== undefined ? title : existingEvent.title,
      description: description !== undefined ? description : existingEvent.description,
      date: date !== undefined ? date : existingEvent.date,
      location: location !== undefined ? location : existingEvent.location,
      image_url: imageUrl !== undefined ? imageUrl : (image !== undefined ? image : existingEvent.image_url),
      is_live: isLive !== undefined ? isLive : existingEvent.is_live,
      stream_url: streamUrl !== undefined ? streamUrl : existingEvent.stream_url,
      is_paid: isPaid !== undefined ? isPaid : existingEvent.is_paid,
      ticket_price: isPaid !== undefined ? (isPaid ? parseFloat(ticketPrice) : 0.00) : existingEvent.ticket_price,
      competitors: competitors !== undefined ? competitors : existingEvent.competitors,
      judges: judges !== undefined ? judges : existingEvent.judges,
      is_featured: isFeatured !== undefined ? isFeatured : existingEvent.is_featured,
      video_url: videoUrl !== undefined ? videoUrl : existingEvent.video_url,
      ticket_link: ticketLink !== undefined ? ticketLink : existingEvent.ticket_link,
      sponsors: sponsors !== undefined ? sponsors : existingEvent.sponsors,
      rules: rules !== undefined ? rules : existingEvent.rules,
      status: status !== undefined ? status : existingEvent.status,
      category: category !== undefined ? category : existingEvent.category,
      updated_at: new Date()
    };

    const { data: event, error } = await supabase
      .from('events')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) throw error;

    const formattedEvent = {
      _id: event.id,
      id: event.id,
      title: event.title,
      description: event.description,
      date: event.date,
      location: event.location,
      image: event.image_url,
      imageUrl: event.image_url,
      isLive: event.is_live,
      streamUrl: event.stream_url,
      isPaid: event.is_paid,
      ticketPrice: event.ticket_price,
      competitors: event.competitors,
      judges: event.judges,
      isFeatured: event.is_featured,
      videoUrl: event.video_url || '',
      ticketLink: event.ticket_link || '',
      sponsors: event.sponsors || '',
      rules: event.rules || '',
      status: event.status || 'upcoming',
      category: event.category || 'WORLD RECORD',
      hasMuxStream: !!event.mux_playback_id,
      muxStatus: event.mux_status || null,
      hasRecording: !!event.mux_recording_playback_id,
      chatEnabled: event.chat_enabled !== false,
      replayEnabled: event.replay_enabled !== false,
      replayApproved: event.replay_approved === true,
      startedAt: event.started_at || null,
      endedAt: event.ended_at || null,
      createdAt: event.created_at,
      updatedAt: event.updated_at
    };

    res.json({ message: 'Event updated successfully', event: formattedEvent });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Delete event
// @route   DELETE /api/events/:id
// @access  Private/Admin
const deleteEvent = async (req, res) => {
  try {
    const { data: event, error: findError } = await supabase
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (findError || !event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', req.params.id);

    if (error) throw error;

    const formattedEvent = {
      _id: event.id,
      id: event.id,
      title: event.title,
      description: event.description
    };

    res.json({ message: 'Event deleted successfully', event: formattedEvent });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Toggle event between paid and free
// @route   PUT /api/events/:id/toggle-paid
// @access  Private/Admin
const toggleEventPaid = async (req, res) => {
  const { ticketPrice } = req.body;

  try {
    const { data: event, error: findError } = await supabase
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (findError || !event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const newIsPaid = !event.is_paid;
    let newPrice = 0.00;

    if (newIsPaid && ticketPrice) {
      newPrice = parseFloat(ticketPrice);
    }

    const { data: updatedEvent, error } = await supabase
      .from('events')
      .update({
        is_paid: newIsPaid,
        ticket_price: newPrice,
        updated_at: new Date()
      })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) throw error;

    const formattedEvent = {
      _id: updatedEvent.id,
      id: updatedEvent.id,
      title: updatedEvent.title,
      isPaid: updatedEvent.is_paid,
      ticketPrice: updatedEvent.ticket_price
    };

    res.json({
      message: `Event is now a ${updatedEvent.is_paid ? 'paid' : 'free'} event`,
      event: formattedEvent
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// ---------------------------------------------------------------------------
// Mux live streams (Admin) and playback (viewers with access)
// ---------------------------------------------------------------------------
const mux = require('../utils/mux');

const adminStreamView = (e) => ({
  enabled: mux.muxEnabled(),
  signedPlayback: mux.signingEnabled(),
  liveStreamId: e.mux_live_stream_id || null,
  playbackId: e.mux_playback_id || null,
  recordingPlaybackId: e.mux_recording_playback_id || null,
  status: e.mux_status || null,
  isLive: !!e.is_live,
  eventStatus: e.status || 'upcoming',
  chatEnabled: e.chat_enabled !== false,
  replayEnabled: e.replay_enabled !== false,
  replayApproved: e.replay_approved === true,
  startedAt: e.started_at || null,
  endedAt: e.ended_at || null,
  rtmpUrl: mux.RTMP_URL,
  streamKey: e.mux_stream_key || null,
});

const loadEvent = async (id) => {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null;
  const { data } = await supabase.from('events').select('*').eq('id', id).maybeSingle();
  return data || null;
};

// @route GET /api/events/:id/mux   (admin) — stream key and current status
const getMuxStream = async (req, res) => {
  try {
    const event = await loadEvent(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    if (event.mux_live_stream_id && mux.muxEnabled()) {
      try {
        const ls = await mux.getLiveStream(event.mux_live_stream_id);
        if (ls && ls.status !== event.mux_status) {
          await supabase.from('events').update({ mux_status: ls.status, is_live: ls.status === 'active', updated_at: new Date() }).eq('id', event.id);
          Object.assign(event, { mux_status: ls.status, is_live: ls.status === 'active' });
        }
      } catch (e) {
        if (e.status === 404) {
          await supabase.from('events').update({ mux_live_stream_id: null, mux_playback_id: null, mux_stream_key: null, mux_status: null, updated_at: new Date() }).eq('id', event.id);
          Object.assign(event, { mux_live_stream_id: null, mux_playback_id: null, mux_stream_key: null, mux_status: null });
        }
      }
    }
    res.json(adminStreamView(event));
  } catch (error) {
    res.status(500).json({ message: 'Could not load the live stream', error: error.message });
  }
};

// @route POST /api/events/:id/mux   (admin) — create the event's live stream
const createMuxStream = async (req, res) => {
  try {
    const event = await loadEvent(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    if (event.mux_live_stream_id) return res.json(adminStreamView(event));
    const ls = await mux.createLiveStream(event.id);
    const playbackId = (ls.playback_ids || [])[0]?.id || null;
    const { data: updated, error } = await supabase
      .from('events')
      .update({ mux_live_stream_id: ls.id, mux_playback_id: playbackId, mux_stream_key: ls.stream_key, mux_status: ls.status || 'idle', updated_at: new Date() })
      .eq('id', event.id)
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(adminStreamView(updated));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not create the live stream' });
  }
};

// @route POST /api/events/:id/mux/reset-key   (admin) — new stream key (the old one stops working)
const resetMuxKey = async (req, res) => {
  try {
    const event = await loadEvent(req.params.id);
    if (!event?.mux_live_stream_id) return res.status(404).json({ message: 'This event has no live stream yet' });
    const ls = await mux.resetStreamKey(event.mux_live_stream_id);
    const { data: updated } = await supabase.from('events').update({ mux_stream_key: ls.stream_key, updated_at: new Date() }).eq('id', event.id).select().single();
    res.json(adminStreamView(updated));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not reset the stream key' });
  }
};

// @route DELETE /api/events/:id/mux   (admin) — remove the live stream (its recording stays in Mux)
const deleteMuxStream = async (req, res) => {
  try {
    const event = await loadEvent(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    if (event.mux_live_stream_id) {
      try {
        await mux.deleteLiveStream(event.mux_live_stream_id);
      } catch (e) {
        if (e.status !== 404) throw e;
      }
    }
    const { data: updated } = await supabase
      .from('events')
      .update({ mux_live_stream_id: null, mux_playback_id: null, mux_stream_key: null, mux_status: null, is_live: false, updated_at: new Date() })
      .eq('id', event.id)
      .select()
      .single();
    res.json(adminStreamView(updated));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not delete the live stream' });
  }
};

// @route GET /api/events/:id/playback   (optionalAuth) — what the player needs, only for viewers with access
const getPlayback = async (req, res) => {
  try {
    const event = await loadEvent(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    // Free events are public (visitors included). Pay-per-view: passes belong to an account, so visitors sign in first.
    if (!req.user && event.is_paid) return res.status(401).json({ message: 'Create a free account or sign in to get a spectator pass for this pay-per-view event.', locked: true, reason: 'login' });
    const tickets = await ticketedEventIds(req.user);
    const live = require('./eventLiveController');
    const access = live.accessFor(event, req.user, tickets.has(event.id));
    if (!access.allowed) return res.status(403).json({ message: access.message, locked: access.reason === 'locked', reason: access.reason, replayUntil: access.replayUntil || null });

    // Live while the stream is on; afterwards the recording (if Mux has finished it), else the live id.
    const isLiveNow = !!event.mux_playback_id && (event.mux_status === 'active' || (event.is_live && !event.mux_status));
    const playbackId = isLiveNow ? event.mux_playback_id : (event.replay_enabled === false && !req.user?.is_admin ? null : event.mux_recording_playback_id);
    if (!playbackId && event.mux_playback_id) {
      // A Mux stream is set up but not broadcasting yet (and there is no replay): the player waits.
      return res.json({ source: 'mux', waiting: true, isLive: false, ended: live.isEnded(event), status: event.mux_status || 'idle' });
    }
    if (!playbackId) {
      return res.json({ source: 'external', streamUrl: event.stream_url || '', videoUrl: event.video_url || '', isLive: !!event.is_live, ended: live.isEnded(event), replayUntil: access.replayUntil || null });
    }
    const tokens = mux.playbackTokens(playbackId);
    res.json({ source: 'mux', playbackId, tokens, isLive: isLiveNow, ended: live.isEnded(event), replayUntil: access.replayUntil || null, status: event.mux_status || null, title: event.title });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not load the stream' });
  }
};

// @route POST /api/streams/mux/webhook   (Mux only: checked with the webhook signing secret)
const muxWebhook = async (req, res) => {
  if (!String(process.env.MUX_WEBHOOK_SECRET || '').trim()) return res.status(503).json({ message: 'Mux webhook is not configured' });
  if (!mux.verifyWebhook(req.rawBody, req.get('mux-signature'))) return res.status(400).json({ message: 'Webhook signature check failed' });
  try {
    const { type, data = {} } = req.body || {};
    const now = new Date();
    if (type && type.startsWith('video.live_stream.')) {
      const status = type.split('.').pop(); // active | idle | connected | disconnected | recording | deleted …
      const updates = { updated_at: now };
      if (status === 'deleted') Object.assign(updates, { mux_live_stream_id: null, mux_playback_id: null, mux_stream_key: null, mux_status: null, is_live: false });
      else if (['active', 'idle', 'disconnected', 'connected', 'recording'].includes(status)) {
        updates.mux_status = status;
        if (status === 'active') updates.is_live = true;
        if (status === 'idle') updates.is_live = false;
      }
      if (Object.keys(updates).length > 1) await supabase.from('events').update(updates).eq('mux_live_stream_id', data.id);
    } else if ((type === 'video.asset.ready' || type === 'video.asset.live_stream_completed') && data.live_stream_id) {
      const playbackId = (data.playback_ids || [])[0]?.id;
      if (playbackId) {
        await supabase.from('events').update({ mux_recording_playback_id: playbackId, updated_at: now }).eq('mux_live_stream_id', data.live_stream_id);
      }
    }
    res.json({ received: true });
  } catch (error) {
    console.error('[Mux] webhook failed:', error.message);
    res.status(500).json({ message: 'Webhook handling failed' });
  }
};

module.exports = {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  toggleEventPaid,
  getMuxStream,
  createMuxStream,
  resetMuxKey,
  deleteMuxStream,
  getPlayback,
  muxWebhook
};
