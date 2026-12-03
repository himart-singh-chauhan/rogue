import { useEffect, useMemo, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { API_URL, apiCall, formatProductImage } from "../utils/api";
import { embedUrlFor } from "./EvidencePreview";

// Sponsor video commercial: YouTube / Vimeo page (embedded) or an uploaded video.
// Browsers only start video by itself with the sound off, so a button turns the sound on, without restarting the ad.
// With several commercials in the spot each one plays ONCE and then the next starts (Curtis, Nov 30); after the
// last one it goes back to the first. YouTube and Vimeo players tell the page when the video ends (and when
// someone skips to the end) through their postMessage interface, so no timer guesses the length.
const PLAYER_ORIGINS = /^https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)$/;
const embedFor = (url, loop) => {
  const e = embedUrlFor(url);
  if (!e) return null;
  let src = loop ? e : e.replace(/loop=1&playlist=[^&]*&?/, "").replace(/([?&])loop=1&?/, "$1");
  if (/youtube/.test(src)) src += `${src.includes("?") ? "&" : "?"}enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
  return src.replace(/[?&]$/, "");
};
const SponsorVideo = ({ url, title, loop = true, onEnded }) => {
  const [sound, setSound] = useState(false);
  const ref = useRef(null);
  const frameRef = useRef(null);
  const endedRef = useRef(onEnded);
  useEffect(() => { endedRef.current = onEnded; }, [onEnded]);
  const embed = embedFor(url, loop);
  const isVimeo = !!embed && /vimeo/.test(embed);
  const box = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", border: 0, objectFit: "contain", background: "#000" };

  // Talk to the YouTube / Vimeo player: listen for "ended", and turn the sound on in place
  const post = (msg) => { try { frameRef.current?.contentWindow?.postMessage(JSON.stringify(msg), "*"); } catch { /* player not ready */ } };
  useEffect(() => {
    if (!embed) return undefined;
    let heard = false;
    let done = false;
    const finish = () => { if (done) return; done = true; endedRef.current?.(); };
    const onMessage = (e) => {
      if (!PLAYER_ORIGINS.test(e.origin) || e.source !== frameRef.current?.contentWindow) return;
      let d = e.data;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch { return; } }
      if (!d || typeof d !== "object") return;
      heard = true;
      // YouTube: state 0 = ended. Vimeo: an "ended" event.
      if ((d.event === "onStateChange" && Number(d.info) === 0) || (d.event === "infoDelivery" && d.info && d.info.playerState === 0) || d.event === "ended") finish();
    };
    window.addEventListener("message", onMessage);
    // keep saying hello until the player answers (it may still be loading)
    let tries = 0;
    const hello = setInterval(() => {
      if (heard || tries++ > 40) { clearInterval(hello); return; }
      if (isVimeo) post({ method: "addEventListener", value: "ended" });
      else { post({ event: "listening", id: 1, channel: "widget" }); post({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" }); }
    }, 500);
    return () => { window.removeEventListener("message", onMessage); clearInterval(hello); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embed]);

  const toggle = () => {
    const next = !sound;
    setSound(next);
    if (embed) {
      if (isVimeo) { post({ method: "setMuted", value: !next }); if (next) post({ method: "setVolume", value: 1 }); }
      else { post({ event: "command", func: next ? "unMute" : "mute", args: [], id: 1, channel: "widget" }); if (next) post({ event: "command", func: "setVolume", args: [100], id: 1, channel: "widget" }); }
      return;
    }
    if (ref.current) { ref.current.muted = !next; if (next) { ref.current.volume = 1; ref.current.play?.().catch(() => {}); } }
  };
  return (
    <>
      {embed
        ? <iframe ref={frameRef} src={embed} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" style={box} />
        : <video ref={ref} src={formatProductImage(url)} muted autoPlay loop={loop} playsInline preload="metadata" onEnded={onEnded} onError={onEnded} style={box} />}
      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(); }} aria-label={sound ? "Sound off" : "Sound on"}
        style={{ position: "absolute", right: 12, bottom: 12, zIndex: 3, display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(0,0,0,0.7)", color: "white", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 100, padding: "8px 14px", fontSize: 12, fontWeight: 900, cursor: "pointer" }}>
        {sound ? <VolumeX size={14} /> : <Volume2 size={14} />} {sound ? "Sound off" : "Sound on"}
      </button>
    </>
  );
};

// banner | video | both (older sponsors without a choice: whatever they have)
const modeOf = (s) => {
  const has = { banner: !!s.banner_url, video: !!s.video_url };
  const m = ["banner", "video", "both"].includes(s.content_type) ? s.content_type : has.video && has.banner ? "both" : has.video ? "video" : "banner";
  if (m === "video" && !has.video) return "banner";
  if (m === "both" && !has.video) return "banner";
  if (m === "both" && !has.banner) return "video";
  if (m === "banner" && !has.banner && has.video) return "video";
  return m;
};

/**
 * Shows active sponsors managed in Admin → Sponsorships.
 * Renders nothing when no sponsor is live for the given placements.
 *
 * placements: array of placement values from the admin form (e.g. ["homepage_top_banner", "homepage"])
 * variant:    "banner" (full-width image card) | "compact" (small "Sponsored by" row, used in the footer)
 *             | "overlay" (small card in the corner of a video player; the parent must be position: relative)
 *
 * Each sponsor can set image_fit ("contain" = whole banner always visible, the default; "cover" = fill
 * the strip and crop) and image_position (center/top/bottom/left/right) in Admin → Sponsorships.
 */
const tracked = new Set(); // one impression per sponsor per page load

const track = (id, kind) => {
  try {
    fetch(`${API_URL}/sponsors/${id}/${kind}`, { method: "POST", keepalive: true }).catch(() => {});
  } catch {
    /* tracking must never break the page */
  }
};

// Admins type the link by hand: accept full URLs, bare domains and emails; anything else = no link.
const safeHref = (raw) => {
  const v = String(raw || "").trim();
  if (!v) return null;
  if (/^https?:\/\/\S+$/i.test(v)) return v;
  const email = v.replace(/\s+/g, "");
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return `mailto:${email}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v)) return `https://${v}`;
  return null;
};

const POSITIONS = ["center", "top", "bottom", "left", "right"];
const fitOf = (s) => (s?.image_fit === "cover" ? "cover" : "contain");
const positionOf = (s) => (POSITIONS.includes(s?.image_position) ? s.image_position : "center");

/**
 * Extra options:
 *   slim            wide and short (about 1920 × 380) box; off by default: banners fill the full width at their own shape (Curtis, Dec 3)
 *   videoMaxHeight  cap for a commercial's height (the homepage top banner stays compact)
 *   variant "sidebar"  a small card for a side column (homepage sidebar)
 */
const SponsorBanner = ({ placements = [], variant = "banner", style, slim = false, videoMaxHeight }) => {
  const [sponsors, setSponsors] = useState([]);
  const [pos, setPos] = useState(0); // position in the rotation below
  const [overlayClosed, setOverlayClosed] = useState(false);
  const rootRef = useRef(null);
  const key = placements.join(",");

  useEffect(() => {
    let cancelled = false;
    // Admin preview (Admin → Sponsorships → Preview): show this sponsor first, even if it isn't live yet
    let previewId = "";
    let token = "";
    try {
      previewId = new URLSearchParams(window.location.search).get("sponsorPreview") || "";
      const u = JSON.parse(localStorage.getItem("userInfo") || "null");
      token = u?.isAdmin ? u.token : "";
    } catch { /* ignore */ }
    const preview = previewId && token
      ? apiCall(`/sponsors/preview/${encodeURIComponent(previewId)}`, "GET", null, token).catch(() => null)
      : Promise.resolve(null);
    const loadList = (attempt = 1) => apiCall(`/sponsors?placement=${encodeURIComponent(key)}`, "GET")
      .catch(() => (attempt < 4 && !cancelled ? new Promise((r) => setTimeout(r, 1200 * attempt)).then(() => loadList(attempt + 1)) : []));
    Promise.all([loadList(), preview])
      .then(([data, p]) => {
        if (cancelled) return;
        const live = Array.isArray(data) ? data.filter((s) => s.banner_url || s.logo_url || s.video_url) : [];
        const mine = p && placements.includes(p.placement) ? [{ ...p, _preview: true }] : [];
        setSponsors([...mine, ...live.filter((s) => !mine.some((m) => m.id === s.id))]);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  // Rotate when several sponsors share the spot. A commercial plays to its end before the next sponsor shows.
  // Rotation by package (Sponsorship & Advertising): a sponsor with more rotations per day is shown more often
  // (Basic 25/day = 1 turn, Bronze 75 = 3, Silver 150 = 6…), spread out evenly; equal sponsors simply take turns.
  const order = useMemo(() => {
    const weights = sponsors.map((s) => Math.max(1, Math.min(16, Math.round((Number(s.daily_rotations) || 25) / 25))));
    const total = weights.reduce((a, b) => a + b, 0);
    const current = weights.map(() => 0);
    const out = [];
    for (let k = 0; k < Math.min(total, 64); k++) { // smooth weighted round-robin
      let best = 0;
      weights.forEach((w, i) => { current[i] += w; if (current[i] > current[best]) best = i; });
      current[best] -= total;
      out.push(best);
    }
    return out.length ? out : [0];
  }, [sponsors]);
  const index = order[pos % order.length] || 0;
  const next = () => setPos((p) => p + 1);
  const current = sponsors[index];
  const currentMode = current ? modeOf(current) : "banner";
  const currentIsFile = current?.video_url && !embedUrlFor(current.video_url);
  useEffect(() => {
    if (variant === "compact" || sponsors.length < 2) return undefined;
    const showsVideo = variant === "banner" && currentMode !== "banner";
    if (showsVideo && currentIsFile) return undefined; // an uploaded video moves on when it ends
    // YouTube / Vimeo commercials also move on when they end; this is only a safety net (5 min)
    // a banner stays up for its rotation length (20 seconds by default)
    const t = setTimeout(next, showsVideo ? 300000 : Math.max(5, Number(current?.display_seconds) || 20) * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sponsors.length, variant, pos, currentMode, currentIsFile]);

  const isPreview = !!sponsors[0]?._preview;
  useEffect(() => {
    if (!isPreview) return undefined;
    const t = setTimeout(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 900);
    return () => clearTimeout(t);
  }, [isPreview]);
  const previewRing = isPreview ? { outline: "3px dashed #F59E0B", outlineOffset: 4 } : {};

  const visible = variant === "compact" ? sponsors : sponsors.slice(index, index + 1);
  useEffect(() => {
    visible.forEach((s) => {
      if (!s._preview && !tracked.has(s.id)) { // previews are not counted as views
        tracked.add(s.id);
        track(s.id, "view");
      }
    });
  }, [visible]);

  if (!sponsors.length) return null;

  const linkProps = (s) => {
    const href = safeHref(s.link_url);
    return href
      ? { href, target: href.startsWith("mailto:") ? undefined : "_blank", rel: "noopener noreferrer sponsored", onClick: () => track(s.id, "click") }
      : {};
  };

  if (variant === "compact") {
    return (
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, padding: "20px 0", ...style }}>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1.5px", color: "rgba(255,255,255,0.45)", textTransform: "uppercase" }}>Sponsored by</span>
        {sponsors.map((s) => {
          const Tag = safeHref(s.link_url) ? "a" : "span";
          return (
            <Tag key={s.id} {...linkProps(s)} style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "white", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>
              {s.logo_url ? (
                <img src={formatProductImage(s.logo_url)} alt={s.company_name} loading="lazy" decoding="async" style={{ height: 28, width: "auto", objectFit: "contain" }} />
              ) : (
                s.company_name
              )}
            </Tag>
          );
        })}
      </div>
    );
  }

  const s = visible[0];
  const Tag = safeHref(s.link_url) ? "a" : "div";

  if (variant === "overlay") {
    const img = s.logo_url || s.banner_url;
    if (!img && s.video_url) {
      if (overlayClosed) return null;
      return (
        <div ref={rootRef} aria-label={`Sponsored by ${s.company_name}`}
          style={{ position: "absolute", right: 16, bottom: 16, zIndex: 11, width: "min(280px, 45%)", borderRadius: 12, overflow: "hidden", background: "#000", border: "1px solid rgba(255,255,255,0.18)", boxShadow: "0 10px 30px rgba(0,0,0,0.5)", ...previewRing, ...style }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "5px 8px", background: "rgba(0,0,0,0.85)" }}>
            <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "1.2px", color: "rgba(255,255,255,0.7)", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Sponsored by {s.company_name}</span>
            <button type="button" aria-label="Close sponsor video" onClick={() => setOverlayClosed(true)} style={{ background: "none", border: "none", color: "white", cursor: "pointer", fontSize: 16, lineHeight: 1, padding: 0 }}>×</button>
          </div>
          <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9" }}>
            <SponsorVideo key={`${s.id}-${pos}`} url={s.video_url} title={`${s.company_name} commercial`} loop={sponsors.length < 2} onEnded={sponsors.length > 1 ? next : undefined} />
          </div>
        </div>
      );
    }
    return (
      <Tag
        ref={rootRef}
        {...linkProps(s)}
        aria-label={`Sponsored by ${s.company_name}`}
        style={{ position: "absolute", right: 16, bottom: 16, zIndex: 11, display: "flex", alignItems: "center", gap: 10, maxWidth: "min(260px, 60%)", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: "8px 12px", textDecoration: "none", color: "white", ...previewRing, ...style }}
      >
        <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "1.2px", color: "rgba(255,255,255,0.6)", textTransform: "uppercase", whiteSpace: "nowrap" }}>Sponsored by</span>
        {img ? (
          <img src={formatProductImage(img)} alt={s.company_name} loading="lazy" decoding="async" style={{ height: 28, maxWidth: 140, width: "auto", objectFit: "contain", display: "block" }} />
        ) : (
          <span style={{ fontWeight: 800, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.company_name}</span>
        )}
      </Tag>
    );
  }

  const fit = fitOf(s);
  const position = positionOf(s);
  const mode = modeOf(s);

  if (variant === "sidebar") {
    const img = s.banner_url || s.logo_url;
    const sideVideo = mode !== "banner" ? s.video_url : null;
    const href = safeHref(s.link_url);
    return (
      <div ref={rootRef} style={{ borderRadius: 12, overflow: "hidden", background: "#111", boxShadow: "0 4px 12px rgba(0,0,0,0.15)", ...previewRing, ...style }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, padding: "6px 10px", background: "#000" }}>
          <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "1.2px", color: "rgba(255,255,255,0.6)", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Sponsored{s.company_name ? ` · ${s.company_name}` : ""}</span>
          {href && <a {...linkProps(s)} style={{ fontSize: 10, fontWeight: 900, color: "#FF6A00", textDecoration: "none", whiteSpace: "nowrap" }}>Visit →</a>}
        </div>
        {sideVideo ? (
          <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9" }}>
            <SponsorVideo key={`${s.id}-${pos}`} url={sideVideo} title={`${s.company_name} commercial`} loop={sponsors.length < 2} onEnded={sponsors.length > 1 ? next : undefined} />
          </div>
        ) : img ? (
          <a {...linkProps(s)} style={{ display: "block", background: "#111" }}>
            <img src={formatProductImage(img)} alt={s.company_name} loading="lazy" decoding="async" style={{ display: "block", width: "100%", height: "auto", maxHeight: 220, objectFit: "contain" }} />
          </a>
        ) : (
          <div style={{ padding: 12, color: "white", fontWeight: 900 }}>{s.company_name}</div>
        )}
      </div>
    );
  }
  const bannerSrc = s.banner_url && mode !== "video" ? formatProductImage(s.banner_url) : null;
  const video = mode !== "banner" ? s.video_url : null;
  const href = safeHref(s.link_url);

  if (video) {
    // A commercial: the video can't sit inside a link (its buttons would open the sponsor's site)
    return (
      <section ref={rootRef} style={{ padding: "32px 0", ...style }}>
        <div className="container" style={previewRing}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1.5px", color: "#888", textTransform: "uppercase" }}>Sponsored{s.company_name ? ` · ${s.company_name}` : ""}{s._preview && <span style={{ color: "#F59E0B", marginLeft: 8 }}>· PREVIEW (only admins see this)</span>}</span>
            {href && <a {...linkProps(s)} style={{ fontSize: 12, fontWeight: 900, color: "#FF5500", textDecoration: "none" }}>Visit {s.company_name || "sponsor"} →</a>}
          </div>
          <div style={videoMaxHeight && !bannerSrc
            ? { display: "flex", justifyContent: "center" } /* a compact commercial: centred, no black bars beside it */
            : { display: "flex", flexWrap: "wrap", alignItems: "stretch", borderRadius: 16, overflow: "hidden", background: "#000", boxShadow: "0 10px 30px rgba(0,0,0,0.15)" }}>
            {bannerSrc && (
              <a {...(href ? linkProps(s) : {})} style={{ position: "relative", flex: "1 1 50%", minWidth: "min(100%, 320px)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", background: "#111" }}>
                <img src={bannerSrc} alt={s.company_name} loading="lazy" decoding="async" style={{ display: "block", width: "100%", height: "100%", maxHeight: "min(420px, 70vw)", objectFit: fit, objectPosition: position }} />
              </a>
            )}
            <div style={{ position: "relative", flex: bannerSrc ? "1 1 46%" : "1 1 100%", minWidth: "min(100%, 280px)", aspectRatio: "16 / 9", maxHeight: videoMaxHeight || (bannerSrc ? "min(420px, 70vw)" : "min(620px, 56vw)"), ...(videoMaxHeight && !bannerSrc ? { maxWidth: `calc(${videoMaxHeight} * 16 / 9)`, width: "100%", borderRadius: 16, overflow: "hidden", background: "#000", boxShadow: "0 10px 30px rgba(0,0,0,0.15)" } : {}) }}>
              <SponsorVideo key={`${s.id}-${pos}`} url={video} title={`${s.company_name} commercial`} loop={sponsors.length < 2} onEnded={sponsors.length > 1 ? next : undefined} />
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section ref={rootRef} style={{ padding: slim ? "20px 0" : "32px 0", ...style }}>
      <div className="container" style={previewRing}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1.5px", color: "#888", textTransform: "uppercase", marginBottom: 10 }}>Sponsored{s._preview && <span style={{ color: "#F59E0B", marginLeft: 8 }}>· PREVIEW (only admins see this)</span>}</div>
        <Tag
          {...linkProps(s)}
          style={{ display: "block", borderRadius: 16, overflow: "hidden", background: "#111", boxShadow: "0 10px 30px rgba(0,0,0,0.15)", textDecoration: "none" }}
        >
          {bannerSrc || video ? (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "stretch" }}>
              {bannerSrc && (
                <div style={{ position: "relative", flex: video ? "1 1 58%" : "1 1 100%", minWidth: "min(100%, 320px)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", ...(slim ? { aspectRatio: "1920 / 380", maxHeight: 230 } : {}) }}>
                  {/* "Show the whole banner": the space beside a narrower banner is filled with a blurred copy of it, not black */}
                  {fit === "contain" && (
                    <img src={bannerSrc} alt="" aria-hidden="true" loading="lazy" decoding="async"
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(28px) brightness(0.55) saturate(1.2)", transform: "scale(1.2)" }} />
                  )}
                  <img
                    src={bannerSrc}
                    alt={s.company_name}
                    loading="lazy"
                    decoding="async"
                    style={slim
                      ? { position: "relative", display: "block", width: "100%", height: "100%", objectFit: fit === "cover" ? "cover" : "contain", objectPosition: position }
                      : fit === "cover"
                      ? { position: "relative", display: "block", width: "100%", height: "clamp(110px, 22vw, 260px)", objectFit: "cover", objectPosition: position }
                      : { position: "relative", display: "block", width: "100%", height: "auto", maxHeight: video ? "min(360px, 70vw)" : "min(80vh, 900px)", objectFit: "contain", objectPosition: position, margin: "0 auto" }}
                  />
                </div>
              )}
              {video && (
                <div style={{ flex: bannerSrc ? "1 1 38%" : "1 1 100%", minWidth: "min(100%, 280px)", aspectRatio: "16 / 9", maxHeight: bannerSrc ? "min(360px, 70vw)" : undefined, background: "#000" }}>
                  <SponsorVideo url={video} title={`${s.company_name} video`} />
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "clamp(16px, 3vw, 24px) clamp(16px, 3vw, 28px)", flexWrap: "wrap" }}>
              <img src={formatProductImage(s.logo_url)} alt={s.company_name} loading="lazy" decoding="async" style={{ height: 56, width: "auto", maxWidth: "40%", objectFit: "contain", flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: "white", fontWeight: 900, fontSize: 20 }}>{s.company_name}</div>
                {s.description && <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, marginTop: 4 }}>{s.description}</div>}
              </div>
            </div>
          )}
        </Tag>
      </div>
    </section>
  );
};

export default SponsorBanner;
