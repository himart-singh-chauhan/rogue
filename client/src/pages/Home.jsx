import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Play, Check, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Menu, X, Zap, Target, Infinity, Trophy, LayoutGrid, Activity, Settings, Gamepad, Search, Eye, Volume2, Maximize, Globe } from "lucide-react";
import { apiCall, formatProductImage } from "../utils/api";
import SponsorBanner from "../components/SponsorBanner";
import StreamPlayer from "../components/StreamPlayer";
import { embedUrlFor, videoThumbnailFor } from "../components/EvidencePreview";
import PrerollAd from "../components/PrerollAd";
import { MembersGateModal } from "../components/MembersOnly";
import { isRealEventId, eventAccessOf, addTicketToCart } from "../utils/ticketCart";
import { useAuth } from "../context/AuthContext";
import { useCategories, categoryMeta } from "../utils/categoryMeta";
import InfiniteSlider from "../components/InfiniteSlider";
import FlowingMenu from "../components/FlowingMenu";
import StackingSteps from "../components/StackingSteps";
import DecryptedText from "../components/DecryptedText";
import ScrollReveal from "../components/ScrollReveal";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import LocalPrice from "../components/LocalPrice";

/* ─────────────────────────────────────────────────────────
   REUSABLE SUB-COMPONENTS
───────────────────────────────────────────────────────── */

const NewestCard = ({ img, cat, title, avatar, name, value, slug }) => {
  const cardSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return (
    <Link to={`/record/${cardSlug}`} style={{ textDecoration: 'none', display: 'block', width: '100%' }}>
      <div
        className="holder-card"
        style={{
          width: '100%',
          height: '360px',
          cursor: 'pointer',
          transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-8px)';
          e.currentTarget.style.boxShadow = '0 20px 40px rgba(255,106,0,0.18)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'none';
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        <img loading="lazy" decoding="async" src={img} alt={title} className="holder-card-img" />
        <div className="holder-card-gradient" />
        <div className="holder-side-strip" />
        <div className="holder-card-top">
          <span className="holder-badge-pill">{cat}</span>
          <span className="holder-rank-num">NEW</span>
        </div>
        <div className="holder-card-bottom">
          <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'white', marginBottom: '12px', lineHeight: '1.2', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{title}</h3>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img loading="lazy" decoding="async" src={avatar} alt={name} style={{ width: '28px', height: '28px', borderRadius: '50%', border: '1.5px solid #FF6A00' }} />
              <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.8)', fontWeight: '600' }}>{name}</span>
            </div>
            <div style={{ color: '#FF6A00', fontWeight: '900', fontSize: '15px' }}>{value}</div>
          </div>
        </div>
      </div>
    </Link>
  );
};

const RecCard = ({ img, cat, title, by }) => (
  <div className="rec-card">
    <img loading="lazy" decoding="async" src={img} alt={title} className="rec-card-img" />
    <div className="rec-card-overlay" />
    <div className="rec-card-top">
      <span className="rec-card-cat">{cat}</span>
      <span className="rec-card-new">NEW</span>
    </div>
    <div className="rec-card-bottom">
      <div className="rec-card-title">{title}</div>
      <div className="rec-card-by">by {by}</div>
    </div>
  </div>
);

const HolderCard = ({ img, badge, name, records, rank, slug, username }) => {
  const recordSlug = slug || "stair-climbing";
  return (
    <div className="holder-card" style={{ position: "relative" }}>
      {/* Full-card background image */}
      <img loading="lazy" decoding="async" src={img} alt={name} className="holder-card-img" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transition: "transform 0.5s ease", zIndex: 0 }} />

      {/* Full-card dark gradient overlay */}
      <div style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 40%, rgba(0,0,0,0.30) 70%, rgba(0,0,0,0.10) 100%)",
        zIndex: 1,
        pointerEvents: "none"
      }} />

      {/* Play button overlay (clickable) */}
      <Link to={`/record/${recordSlug}`} style={{ position: "absolute", inset: 0, zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div
          className="play-icon-circle"
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "rgba(0, 0, 0, 0.65)",
            border: "1.5px solid rgba(255,255,255,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FF6A00",
            transition: "all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
            boxShadow: "0 4px 16px rgba(0,0,0,0.4)"
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "scale(1.15)";
            e.currentTarget.style.boxShadow = "0 0 25px rgba(255,106,0,0.6)";
            e.currentTarget.style.borderColor = "#FF6A00";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "scale(1)";
            e.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,0.4)";
            e.currentTarget.style.borderColor = "rgba(255,255,255,0.5)";
          }}
        >
          <Play size={16} fill="#FF6A00" style={{ marginLeft: "2px" }} />
        </div>
      </Link>

      {/* Side orange accent strip */}
      <div className="holder-side-strip" style={{ zIndex: 3 }} />

      {/* Badge + Rank */}
      <div className="holder-card-top" style={{ zIndex: 3 }}>
        <span className="holder-badge-pill">{badge}</span>
        <span className="holder-rank-num">#{String(rank).padStart(2, "0")}</span>
      </div>

      {/* Bottom text panel with explicit dark background */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          padding: "16px 18px 18px",
          background: "linear-gradient(to top, rgba(0,0,0,0.97) 0%, rgba(0,0,0,0.90) 55%, rgba(0,0,0,0.0) 100%)",
          borderTop: "1.5px solid rgba(255,106,0,0.4)",
          zIndex: 3,
          boxSizing: "border-box"
        }}
      >
        <div style={{ fontSize: "17px", fontWeight: "900", color: "#ffffff", marginBottom: "3px", textShadow: "0 1px 8px rgba(0,0,0,0.9)", letterSpacing: "-0.01em", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{records}</div>
        <div style={{ fontSize: "13px", color: "#FF6A00", marginBottom: "10px", fontWeight: "700" }}>By {name}</div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center", justifyContent: "space-between" }}>
          <Link to={`/profile/${username || name.toLowerCase().replace(/\s+/g, '-')}`} style={{ textDecoration: "none" }}>
            <div
              style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: "800", color: "#FF6A00", textTransform: "uppercase", letterSpacing: "0.08em", transition: "color 0.2s" }}
              onMouseEnter={(e) => e.currentTarget.style.color = "#ffffff"}
              onMouseLeave={(e) => e.currentTarget.style.color = "#FF6A00"}
            >
              Profile <ArrowRight style={{ width: 10, height: 10 }} />
            </div>
          </Link>
          <Link to={`/record/${recordSlug}`} style={{ textDecoration: "none" }}>
            <div
              style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: "800", color: "#FF6A00", textTransform: "uppercase", letterSpacing: "0.08em", transition: "color 0.2s" }}
              onMouseEnter={(e) => e.currentTarget.style.color = "#ffffff"}
              onMouseLeave={(e) => e.currentTarget.style.color = "#FF6A00"}
            >
              Watch Record <Play size={10} fill="#FF6A00" style={{ display: "inline-block" }} />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
};



const AnimatedStat = ({ end, suffix, duration = 2000 }) => {
  const [count, setCount] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const ref = React.useRef(null);

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (!isVisible) return;
    let timer;
    let animationFrame;

    // Check if loading screen is still present to delay the count up
    const checkLoadingAndStart = () => {
      // Find element with zIndex 9999 that App.jsx uses for loading screen
      const isLoading = Array.from(document.querySelectorAll('div')).some(el => el.style.zIndex === '9999');
      if (isLoading) {
        timer = setTimeout(checkLoadingAndStart, 200);
      } else {
        startAnimation();
      }
    };

    const startAnimation = () => {
      let startTime = null;
      const step = (timestamp) => {
        if (!startTime) startTime = timestamp;
        const progress = Math.min((timestamp - startTime) / duration, 1);
        const easeOutQuad = 1 - (1 - progress) * (1 - progress);
        setCount(Math.floor(easeOutQuad * end));

        if (progress < 1) {
          animationFrame = requestAnimationFrame(step);
        }
      };
      animationFrame = requestAnimationFrame(step);
    };

    // A small buffer to avoid jitter right when it unmounts
    timer = setTimeout(checkLoadingAndStart, 100);

    return () => {
      clearTimeout(timer);
      if (animationFrame) cancelAnimationFrame(animationFrame);
    };
  }, [isVisible, end, duration]);

  return (
    <div ref={ref} className="hero-v3-mini-num">
      {count}{suffix}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────── */

// Removed dummy data - only real database records will be shown
const STATIC_NEWEST = [];

const STATIC_FEATURED = [
  { img: "https://images.unsplash.com/photo-1522163182402-834f871fd851?auto=format&fit=crop&w=700&q=80", badge: "Strength", name: "Leo Vance", records: "4", rank: 2, slug: "deadlifts" },
  { img: "https://images.unsplash.com/photo-1594882645126-14020914d58d?auto=format&fit=crop&w=800&q=80", badge: "Speed", name: "Jamal Carter", records: "7", rank: 1, slug: "sprinting" },
  { img: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=700&q=80", badge: "Endurance", name: "Elena Petrov", records: "2", rank: 4, slug: "plank-holds" },
  { img: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=700&q=80", badge: "Gym", name: "Iron K.", records: "5", rank: 3, slug: "bench-press" },
  { img: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=700&q=80", badge: "Track", name: "Marcus S.", records: "3", rank: 5, slug: "stair-climbing" }
];


// "https://youtu.be/ID?si=..", "watch?v=ID", "/embed/ID", "/shorts/ID", "/live/ID" -> ID
const youtubeIdFrom = (url = "") => {
  const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
};

const Home = () => {
  const navigate = useNavigate();
  const [showAllCats, setShowAllCats] = useState(false);
  // Record categories from Admin → Categories (Talent, Funny Talent, ...)
  const { tree: categoryTree } = useCategories();
  const { user } = useAuth();
  // Homepage numbers from the real data (verified records, countries, categories)
  const [siteStats, setSiteStats] = useState(null);
  useEffect(() => {
    apiCall("/stats/public", "GET").then(setSiteStats).catch(() => {});
  }, []);
  const compact = (n) => (n >= 1000 ? { value: Math.floor(n / 100) / 10, suffix: "k" } : { value: n, suffix: "" });
  const [showCats, setShowCats] = useState(true);
  const [homeSearchQuery, setHomeSearchQuery] = useState("");
  const [featuredStream, setFeaturedStream] = useState(null);
  const [heroSetting, setHeroSetting] = useState(null);
  const [allEvents, setAllEvents] = useState([]);
  const [heroSound, setHeroSound] = useState(false);
  const [heroHasPass, setHeroHasPass] = useState(false);
  useEffect(() => { apiCall("/settings/homepage-hero", "GET").then(setHeroSetting).catch(() => {}); }, []);

  // Live homepage data from admin controls
  const [newestRecords, setNewestRecords] = useState(STATIC_NEWEST);
  const [beatenRecords, setBeatenRecords] = useState([]);
  useEffect(() => {
    apiCall("/records/explore/all?filter=beaten&limit=12", "GET")
      .then((d) => setBeatenRecords((d?.records || []).map((r) => ({
        img: r.thumbnail_url && r.thumbnail_url !== "pending_upload" ? formatProductImage(r.thumbnail_url) : "/images/ampex-logo.webp",
        cat: "BEATEN",
        title: r.title,
        avatar: r.user?.profile_image ? (r.user.profile_image.includes("http") ? r.user.profile_image : formatProductImage(`/uploads/${r.user.profile_image}`)) : "https://ui-avatars.com/api/?name=" + encodeURIComponent(r.user?.name || "Athlete") + "&background=444&color=fff",
        name: r.user?.display_name || r.user?.name || "Athlete",
        value: `${r.value} ${r.unit}`,
        slug: r.id,
      }))))
      .catch(() => {});
  }, []);
  const [featuredHolders, setFeaturedHolders] = useState(STATIC_FEATURED);
  // Sidebar: admin "Featured videos" win; otherwise featured records. Kept apart so the two
  // requests can't overwrite each other (the list used to switch depending on which finished last).
  const [adminSidebarVideos, setAdminSidebarVideos] = useState([]);
  const [recordSidebarVideos, setRecordSidebarVideos] = useState([]);
  const sidebarVideos = adminSidebarVideos.length ? adminSidebarVideos : recordSidebarVideos;
  const [playingVideo, setPlayingVideo] = useState(null);
  const [gateTitle, setGateTitle] = useState(null); // visitors: "create a free account or sign in" pop-up

  useEffect(() => {
    // Fetch live homepage records from admin controls
    const fetchHomepageData = async () => {
      try {
        const sections = await apiCall("/records/explore/homepage-sections", "GET");
        if (sections) {
          // Newest / Newly Verified records - limit to 10, sorted by newest
          const newlyVerified = sections.newly_verified || [];
          const recentUploads = sections.recent_uploads || [];
          const combinedNewest = [...newlyVerified, ...recentUploads]
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, 10);
          if (combinedNewest.length > 0) {
            setNewestRecords(combinedNewest.map((r, i) => ({
              img: r.thumbnail_url !== "pending_upload" ? formatProductImage(r.thumbnail_url) : "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80",
              cat: (r.category || "RECORD").toUpperCase(),
              title: r.title,
              avatar: r.user?.profile_image ? (r.user.profile_image.includes('http') ? r.user.profile_image : formatProductImage(`/uploads/${r.user.profile_image}`)) : "https://ui-avatars.com/api/?name=" + encodeURIComponent(r.user?.name || "Athlete") + "&background=FF6A00&color=fff",
              name: r.user?.display_name || r.user?.name || "Verified Athlete",
              username: r.user?.username || r.user?.name,
              value: `${r.value} ${r.unit}`,
              slug: r.id
            })));
          }

          // Featured + Top Ranked records (featured = the records an admin marked Featured, saved in the database)
          let finalFeaturedRecords = [];

          if (finalFeaturedRecords.length === 0) {
            const featuredRecs = sections.featured || [];
            const topRanked = sections.top_ranked || [];
            const seen = new Set();
            finalFeaturedRecords = [...featuredRecs, ...topRanked].filter((r) => {
              if (!r || seen.has(r.id)) return false;
              seen.add(r.id);
              return true;
            });
          }

          if (finalFeaturedRecords.length > 0) {
            setFeaturedHolders(finalFeaturedRecords.map((r, i) => ({
              img: r.thumbnail_url !== "pending_upload" ? formatProductImage(r.thumbnail_url) : (STATIC_FEATURED[i % STATIC_FEATURED.length]?.img || "https://images.unsplash.com/photo-1522163182402-834f871fd851?auto=format&fit=crop&w=700&q=80"),
              badge: r.category || "Record",
              name: r.user?.display_name || r.user?.name || "Athlete",
              username: r.user?.username || r.user?.name,
              records: r.title, // Use title instead of value for display
              rank: i + 1,
              slug: r.id
            })));

            // Sidebar fallback: real records (used only when no admin featured videos exist)
            setRecordSidebarVideos(finalFeaturedRecords.slice(0, 6).map(r => ({
              time: "1:00", // Default time
              img: r.thumbnail_url !== "pending_upload" ? formatProductImage(r.thumbnail_url) : "https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=400&q=80",
              title: r.title || r.name,
              slug: r.id || r.slug
            })));
          }
        }
      } catch (error) {
        // Silently fall back to static data
        console.log("Using static homepage data (admin controls not configured)");
      }
    };

    // Fetch featured videos for sidebar
    const fetchFeaturedVideos = async () => {
      try {
        const videos = await apiCall("/videos/featured", "GET");
        if (videos && videos.length > 0) {
          setAdminSidebarVideos(videos.slice(0, 6).map(v => ({
            isAdminVideo: true,
            source: v.source,
            youtubeId: v.youtube_video_id || youtubeIdFrom(v.video_url),
            time: v.duration ? `${Math.floor(v.duration / 60)}:${String(v.duration % 60).padStart(2, '0')}` : "0:30",
            img: v.thumbnail_url && v.thumbnail_url !== "pending_upload" ? formatProductImage(v.thumbnail_url) : "https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=400&q=80",
            videoUrl: v.video_url,
            title: v.title,
            slug: v.id
          })));
        }
      } catch (error) {
        // Use static sidebar videos
      }
    };

    const fetchFeaturedStream = async () => {
      try {
        const events = await apiCall("/events", "GET");
        if (Array.isArray(events)) setAllEvents(events);
        if (events && events.length > 0) {
          const featured = events.find(e => e.isLive && e.isFeatured);
          const fallbackFeatured = featured || events.find(e => e.isFeatured);
          if (fallbackFeatured) {
            setFeaturedStream(fallbackFeatured);
          }
        }
      } catch (error) {
        console.error("Failed to load featured stream on homepage:", error);
      }
    };

    fetchHomepageData();
    fetchFeaturedVideos(); // public list (route order fixed on the server)
    fetchFeaturedStream();
  }, []);

  // Big video: the admin's choice, or the featured event
  const KIND_LABEL = { past_event: "PAST EVENT", presentation: "PRESENTATION", featured: "FEATURED", advertisement: "ADVERTISEMENT", commercial: "COMMERCIAL", advertiser: "SPONSORED", live: "LIVE NOW" };
  const heroIsVideo = heroSetting?.mode === "video" && heroSetting?.videoUrl;
  const heroEvent = heroSetting?.mode === "event" && heroSetting?.eventId ? (allEvents.find((e) => e.id === heroSetting.eventId) || null) : featuredStream;
  // A paid event's own video never plays straight in the big player: its live stream and replay go through
  // StreamPlayer, where the server checks the spectator pass (and the replay window).
  const heroEventPaid = !heroIsVideo && !!(heroEvent?.isPaid ?? heroEvent?.is_paid);
  const heroLink = heroIsVideo ? heroSetting.videoUrl : (heroEventPaid ? "" : (heroEvent?.videoUrl || ""));
  const heroEmbed = heroLink ? embedUrlFor(heroLink) : null;
  const heroFile = heroLink && !heroEmbed && /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(heroLink) ? formatProductImage(heroLink) : null;
  // Same event status, pass availability and price as the Live Events page and the event page
  const heroAccess = !heroIsVideo && heroEvent ? eventAccessOf(heroEvent, { hasPass: heroHasPass }) : null;
  const heroLive = !heroIsVideo && !!heroEvent && heroAccess?.phase === "live" && heroAccess.action === "watch" && isRealEventId(heroEvent.id);
  const heroTitle = heroIsVideo ? (heroSetting.title || "") : (heroEvent?.title || "");
  const heroSubtitle = heroIsVideo ? (heroSetting.subtitle || "") : (heroEvent?.description || "");
  const heroPoster = heroIsVideo ? (heroSetting.posterUrl ? formatProductImage(heroSetting.posterUrl) : "") : (heroEvent?.imageUrl || heroEvent?.image || "");
  const heroKind = heroIsVideo ? (KIND_LABEL[heroSetting.kind] || "FEATURED") : heroAccess?.phase === "live" ? "LIVE NOW" : heroAccess?.phase === "ended" ? "REPLAY" : heroEvent ? "UPCOMING EVENT" : "FEATURED";
  const heroCta = heroIsVideo
    ? (heroSetting.linkUrl ? { to: heroSetting.linkUrl, label: heroSetting.linkText || "Learn more", external: /^https?:/i.test(heroSetting.linkUrl) } : null)
    : heroEvent ? { to: `/stream/${heroEvent.id || heroEvent._id}`, label: heroAccess.action === "pass" ? `${heroAccess.label} · ${heroAccess.priceText}` : heroAccess.label, muted: heroAccess.action === "none" } : { to: "/verify", label: "Submit a record" };
  const heroEventId = !heroIsVideo && heroEvent && isRealEventId(heroEvent.id) && heroEvent.isPaid ? heroEvent.id : null;
  // Public videos play for everyone, visitors included (Curtis, Dec 23). Paid events still need a pass (above).
  const heroGated = false;
  // Ended event: "Replay" plays the recording here in the big player
  const [heroReplay, setHeroReplay] = useState(false);
  const [heroPressed, setHeroPressed] = useState(null);
  const heroPlayer = heroLive || (heroReplay && !!heroEvent && isRealEventId(heroEvent.id));
  const heroEventPath = heroEvent ? `/stream/${heroEvent.id || heroEvent._id}` : "/events";
  const buyHeroPass = () => {
    setHeroPressed("pass");
    if (!user) { navigate("/login", { state: { from: "/", message: "Please sign in or create a free account to buy a spectator pass. Passes are linked to your account." } }); return; }
    const res = addTicketToCart(heroEvent);
    if (!res.ok) { navigate(heroEventPath); return; }
    navigate("/cart");
  };
  const playHeroReplay = () => {
    setHeroPressed("replay");
    // Free events, pass holders and admins watch it right here; anyone else sees the event page's pass screen
    if (heroAccess && (!heroAccess.isPaid || heroHasPass)) setHeroReplay(true);
    else navigate(heroEventPath);
  };
  useEffect(() => {
    if (!heroEventId || !user?.token) { setHeroHasPass(false); return undefined; }
    let cancelled = false;
    apiCall(`/tickets/verify/${heroEventId}`, "GET", null, user.token)
      .then((r) => { if (!cancelled) setHeroHasPass(!!r?.canWatch); })
      .catch(() => { if (!cancelled) setHeroHasPass(false); });
    return () => { cancelled = true; };
  }, [heroEventId, user?.token]);
  // Sidebar: up to three live / upcoming streams
  const sidebarStreams = allEvents
    .filter((e) => isRealEventId(e.id) && !["completed", "past", "cancelled"].includes(String(e.status || "").toLowerCase()) && (e.isLive || new Date(e.date) > new Date(Date.now() - 6 * 3600e3)))
    .sort((x, y) => (Number(!!y.isLive) - Number(!!x.isLive)) || (new Date(x.date) - new Date(y.date)))
    .slice(0, 3)
    // events without a picture get a stock sports photo (a different one per card) instead of a black box
    .map((e, i) => { const a = eventAccessOf(e); return { eventId: e.id, title: e.title, img: e.imageUrl || e.image ? formatProductImage(e.imageUrl || e.image) : STATIC_FEATURED[(i + 3) % STATIC_FEATURED.length].img, badge: a.phase === "live" ? "LIVE" : "UPCOMING", price: !a.isPaid ? "FREE" : a.onSale ? `PASS ${a.priceText}` : "" }; });

  // Admin → Homepage Control → "Small videos": the admin's own picks win over the automatic list
  const sideCustom = heroSetting?.side?.mode === "custom" ? (heroSetting.side.items || []).map((it, i) => {
    if (it.type === "event") {
      const e = allEvents.find((x) => x.id === it.eventId);
      if (!e) return null;
      const a = eventAccessOf(e);
      return { eventId: e.id, title: e.title, img: e.imageUrl || e.image ? formatProductImage(e.imageUrl || e.image) : STATIC_FEATURED[(i + 3) % STATIC_FEATURED.length].img, badge: a.phase === "live" ? "LIVE" : a.phase === "ended" ? "REPLAY" : "UPCOMING", price: !a.isPaid ? "FREE" : a.onSale ? `PASS ${a.priceText}` : "" };
    }
    const yt = youtubeIdFrom(it.videoUrl);
    return { isAdminVideo: true, slug: `side-${i}`, youtubeId: yt, videoUrl: yt ? it.videoUrl : formatProductImage(it.videoUrl), title: it.title, img: it.posterUrl ? formatProductImage(it.posterUrl) : (videoThumbnailFor(it.videoUrl) || STATIC_FEATURED[(i + 3) % STATIC_FEATURED.length].img) };
  }).filter(Boolean) : [];

  // "Popular" search tags: the categories with the most verified records, so every tag shows records
  const popularTags = (() => {
    const flat = [];
    const walk = (nodes) => (nodes || []).forEach((n) => { flat.push(n); walk(n.children); });
    walk(categoryTree);
    const withRecords = flat.filter((c) => Number(c.verifiedCount) > 0).sort((a, b) => Number(b.verifiedCount) - Number(a.verifiedCount));
    const names = [...new Set(withRecords.map((c) => c.name))].slice(0, 4);
    return (names.length ? names : ["Strength", "Endurance", "Talent", "Fitness"]).map((n) => `#${n}`);
  })();

  const handleHomeSearch = (e) => {
    e.preventDefault();
    if (homeSearchQuery.trim()) {
      navigate(`/explore-records?q=${encodeURIComponent(homeSearchQuery.trim())}`);
    }
  };

  const videoRef = React.useRef(null);
  const videoContainerRef = React.useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState("00:00");
  const [duration, setDuration] = useState("00:00");
  const [isMuted, setIsMuted] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
    }
  };

  const toggleFullscreen = () => {
    if (videoContainerRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else if (videoContainerRef.current.requestFullscreen) {
        videoContainerRef.current.requestFullscreen();
      } else if (videoContainerRef.current.webkitRequestFullscreen) {
        videoContainerRef.current.webkitRequestFullscreen();
      }
    }
  };

  const toggleSpeed = () => {
    if (videoRef.current) {
      const newSpeed = playbackSpeed >= 2 ? 0.5 : playbackSpeed + 0.5;
      videoRef.current.playbackRate = newSpeed;
      setPlaybackSpeed(newSpeed);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const current = videoRef.current.currentTime;
      const total = videoRef.current.duration;
      setProgress((current / total) * 100);

      const formatTime = (time) => {
        if (isNaN(time)) return "00:00";
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      };

      setCurrentTime(formatTime(current));
      setDuration(formatTime(total));
    }
  };

  const handleProgressClick = (e) => {
    if (videoRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const newProgress = clickX / rect.width;
      videoRef.current.currentTime = newProgress * videoRef.current.duration;
      setProgress(newProgress * 100);
    }
  };

  return (
    <div style={{ background: "#EEEAE6", color: "#111", fontFamily: "'Inter', sans-serif", paddingTop: "80px" }}>

      {/* ══════════════════ NAVBAR ══════════════════ */}
      <Navbar />

      {/* 90% width line added just below the navbar */}
      <hr style={{ width: "90%", margin: "0 auto", border: "none", borderTop: "1px solid #ccc" }} />

      {/* ══════════════════ HERO ══════════════════ */}
      <header className="hero hero-v3">
        {/* Dark block behind bottom of image */}
        <div className="hero-v3-bg-block" style={{ background: "#111", height: "320px" }} />

        {/* Sponsor spot 1: "Homepage Top Banner" — at the very top, above the headline */}
        <SponsorBanner placements={["homepage_top_banner"]} videoMaxHeight="min(300px, 52vw)" style={{ position: "relative", zIndex: 2, padding: "4px 0 56px" }} />

        <div className="container hero-v3-inner" style={{ marginTop: "-40px" }}>

          {/* ── LEFT SIDEBAR (Explore Categories) ── */}
          <aside
            className="hero-v3-sidebar-left"
            style={{ display: "flex", flexDirection: "column", position: "relative", marginTop: "80px" }}
          >
            <div
              onClick={() => navigate("/categories")}
              style={{
                background: "white",
                color: "#111",
                padding: "16px",
                borderRadius: "12px",
                fontWeight: "700",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "0 4px 20px rgba(0,0,0,0.05)",
                border: "1px solid #f0f0f0",
                cursor: "pointer"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <LayoutGrid style={{ width: 20, height: 20, color: "#FF6A00" }} />
                <span style={{ fontSize: "15px" }}>Explore Categories</span>
              </div>
            </div>

            {showCats && (
              <div style={{
                background: "white",
                padding: "16px",
                borderRadius: "12px",
                boxShadow: "0 10px 40px rgba(0,0,0,0.1)",
                display: "flex",
                flexDirection: "column",
                marginTop: "12px",
                border: "1px solid #f0f0f0",
                width: "100%",
                zIndex: 10
              }}>
                <nav style={{ display: "flex", flexDirection: "column" }}>
                  {categoryTree.slice(0, 10).map((c) => {
                    const Icon = categoryMeta(c.name).Icon;
                    return { name: c.name, icon: <Icon style={{ width: 18, height: 18, color: "#FF6A00" }} /> };
                  }).map((cat, i, arr) => (
                    <div key={cat.name} onClick={() => navigate("/categories", { state: { category: cat.name } })} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 8px", cursor: "pointer", borderBottom: i === arr.length - 1 ? "none" : "1px solid #f0f0f0", fontSize: "14px", color: "#111", fontWeight: "600", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = "#fff8f5"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        {cat.icon}
                        <span>{cat.name}</span>
                      </div>
                      <ChevronRight style={{ width: 14, height: 14, color: "#ccc" }} />
                    </div>
                  ))}
                  <div style={{ textAlign: "center", marginTop: "16px", paddingBottom: "8px", borderTop: "1px solid #f0f0f0", paddingTop: "12px" }}>
                    <Link to="/categories" style={{ textDecoration: "none" }}>
                      <span style={{ color: "#FF6A00", fontSize: "14px", fontWeight: "800", cursor: "pointer" }}>View All Categories &gt;</span>
                    </Link>
                  </div>
                </nav>
              </div>
            )}
          </aside>

      <MembersGateModal open={gateTitle !== null} title={gateTitle || undefined} onClose={() => setGateTitle(null)} />

      {/* Pop-up player for admin featured videos (YouTube or uploaded file) */}
      {playingVideo && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={playingVideo.title || "Video"}
          onClick={() => setPlayingVideo(null)}
          style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ position: "relative", width: "100%", maxWidth: "960px" }}>
            <button
              onClick={() => setPlayingVideo(null)}
              aria-label="Close video"
              style={{ position: "absolute", top: "-44px", right: 0, background: "transparent", border: "none", color: "white", fontSize: "28px", lineHeight: 1, cursor: "pointer", padding: "4px 8px" }}
            >
              ×
            </button>
            <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#000", borderRadius: "12px", overflow: "hidden" }}>
              <PrerollAd fill contentKey={`home:${playingVideo.slug || playingVideo.videoUrl}`}>
              {playingVideo.youtubeId ? (
                <iframe
                  src={`https://www.youtube.com/embed/${playingVideo.youtubeId}?autoplay=1&rel=0&playsinline=1`}
                  title={playingVideo.title || "Video"}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
                />
              ) : embedUrlFor(playingVideo.videoUrl || "") ? (
                <iframe src={embedUrlFor(playingVideo.videoUrl).replace("muted=1&", "muted=0&")} title={playingVideo.title || "Video"} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
              ) : (
                <video src={playingVideo.videoUrl} controls autoPlay playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} />
              )}
              </PrerollAd>
            </div>
            {playingVideo.title && <div style={{ color: "white", fontWeight: 800, fontSize: "16px", marginTop: "12px" }}>{playingVideo.title}</div>}
          </div>
        </div>,
        document.body
      )}

          {/* ── CENTER HERO CONTENT ── */}
          <main className="hero-v3-center" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>

            {/* Top: Headline Only */}
            <div className="hero-v3-header" style={{ marginBottom: "32px", width: "100%" }}>
              <h1 className="hero-title hero-v3-title" style={{ fontSize: "clamp(16px, 2.4vw, 32px)", margin: "0 auto", lineHeight: 1.1, letterSpacing: "-0.01em", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", fontWeight: "900", textTransform: "uppercase" }}>
                <span style={{ color: "#FF6A00" }}>
                  <DecryptedText text="SET" animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
                <span style={{ color: "#000" }}>
                  <DecryptedText text="RECORD," animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
                <span style={{ color: "#FF6A00", marginLeft: "4px" }}>
                  <DecryptedText text="BREAK" animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
                <span style={{ color: "#000" }}>
                  <DecryptedText text="RECORD," animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
                <span style={{ color: "#FF6A00", marginLeft: "4px" }}>
                  <DecryptedText text="GO" animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
                <span style={{ color: "#000" }}>
                  <DecryptedText text="LIVE." animateOn="inViewHover" speed={75} maxIterations={14} />
                </span>
              </h1>
              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
                <Link to="/verify" style={{ textDecoration: "none" }}>
                  <span className="home-submit-cta" style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#FF6A00", color: "white", borderRadius: 100, padding: "11px 22px", fontSize: 14, fontWeight: 900, boxShadow: "0 10px 24px rgba(255,106,0,0.3)" }}>
                    Submit a Record <ArrowRight style={{ width: 16, height: 16 }} />
                  </span>
                </Link>
                <Link to="/challenge" style={{ textDecoration: "none" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "transparent", color: "#111", border: "1px solid rgba(0,0,0,0.25)", borderRadius: 100, padding: "10px 20px", fontSize: 14, fontWeight: 800 }}>
                    Challenge a Record
                  </span>
                </Link>
                {/* Recruitment & Email Registration (free, no membership) */}
                <Link to="/join" style={{ textDecoration: "none" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#111", color: "white", border: "1px solid #111", borderRadius: 100, padding: "10px 20px", fontSize: 14, fontWeight: 800 }}>
                    Join the Ampex Community
                  </span>
                </Link>
              </div>
            </div>

            {/* Middle: Video Frame — admin's choice (Admin → Homepage Control → Big video) */}
            <article ref={videoContainerRef} className="home-hero-player" style={{ width: "100%", marginBottom: "32px", position: "relative", borderRadius: "20px", overflow: "hidden", boxShadow: "0 32px 80px rgba(0,0,0,0.5)", background: "#000" }}>
              {user?.isAdmin && (
                <Link to="/admin?tab=homepageControl" title="Only admins see this button"
                  style={{ position: "absolute", left: "50%", top: 16, transform: "translateX(-50%)", zIndex: 12, background: "rgba(0,0,0,0.75)", color: "white", border: "1px solid rgba(255,106,0,0.7)", borderRadius: 100, padding: "8px 14px", fontSize: 12, fontWeight: 900, textDecoration: "none", whiteSpace: "nowrap" }}>
                  ✎ Change this video
                </Link>
              )}
              {/* "Video Sponsor Overlay" (Admin → Sponsors & Ads): top right of the big player */}
              <SponsorBanner variant="overlay" placements={["video_overlay"]} style={{ top: 16, bottom: "auto", right: 16 }} />
              {heroFile && !heroGated && (
                <video preload="metadata"
                  ref={videoRef}
                  src={heroFile}
                  poster={heroPoster || undefined}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", cursor: "pointer", opacity: isPlaying ? 1 : 0, transition: "opacity 0.3s ease" }}
                  onTimeUpdate={handleTimeUpdate}
                  onClick={togglePlay}
                  loop
                  muted={isMuted}
                  playsInline
                />
              )}
              {heroPlayer && (
                <div style={{ position: "absolute", inset: 0, zIndex: 1 }}>
                  <StreamPlayer eventId={heroEvent.id} token={user?.token} title={heroEvent.title} poster={heroPoster} />
                </div>
              )}
              {heroEmbed && !heroPlayer && !heroGated && (
                <>
                  <iframe key={heroSound ? "sound" : "muted"} title={heroTitle || "Featured video"} src={heroSound ? heroEmbed.replace("mute=1&", "mute=0&").replace("muted=1&", "muted=0&") : heroEmbed}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 1 }} />
                  {!heroSound && (
                    <button type="button" onClick={() => setHeroSound(true)} style={{ position: "absolute", right: 16, bottom: 16, zIndex: 4, background: "rgba(0,0,0,0.7)", color: "white", border: "1px solid rgba(255,255,255,0.35)", borderRadius: 100, padding: "8px 14px", fontSize: 12, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Volume2 size={14} /> Sound on
                    </button>
                  )}
                </>
              )}

              {((!isPlaying && !heroEmbed && !heroPlayer) || heroGated) && (
                <img loading="lazy" decoding="async"
                  src={heroPoster || (heroEmbed && videoThumbnailFor(heroLink)) || "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1600&q=80"}
                  alt={heroTitle || "Featured"}
                  onClick={heroGated ? () => setGateTitle(heroTitle || "") : heroFile ? togglePlay : undefined}
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", cursor: heroFile || heroGated ? "pointer" : "default", zIndex: 1 }}
                />
              )}
              {((heroFile && !isPlaying) || heroGated) && (
                <button type="button" onClick={heroGated ? () => setGateTitle(heroTitle || "") : togglePlay} aria-label="Play video" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 3, width: 64, height: 64, borderRadius: "50%", background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.4)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                  <Play size={24} fill="white" color="white" style={{ marginLeft: 3 }} />
                </button>
              )}

              {/* Bottom gradient for the title and controls */}
              <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "40%", background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 100%)", pointerEvents: "none", zIndex: 2 }} />

              {/* What it is: top left for featured videos. Events show their status in the button row below. */}
              {(heroIsVideo || !heroEvent) && (
                <div style={{ position: "absolute", top: 20, left: 20, display: "flex", gap: 12, alignItems: "center", zIndex: 3, pointerEvents: "none" }}>
                  <div style={{ background: "#FF6A00", color: "white", padding: "5px 12px", borderRadius: "6px", fontWeight: 800, fontSize: 12, display: "flex", alignItems: "center", gap: 6, letterSpacing: "0.08em" }}>
                    <Play size={10} fill="white" /> {heroKind}
                  </div>
                </div>
              )}

              {/* Title — small, bottom left, never across the video */}
              <div style={{ position: "absolute", left: 24, bottom: heroPlayer ? 64 : heroFile && !heroGated ? 64 : 24, maxWidth: "min(560px, 80%)", textAlign: "left", zIndex: 3 }}>
                {heroTitle && <h2 style={{ fontSize: "clamp(16px, 1.7vw, 22px)", fontWeight: 900, lineHeight: 1.2, color: "white", margin: "0 0 6px", textTransform: "uppercase", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textShadow: "0 1px 6px rgba(0,0,0,0.7)" }}>{heroTitle}</h2>}
                {heroSubtitle && !heroPlayer && <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 13, lineHeight: 1.45, margin: "0 0 12px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{heroSubtitle}</p>}
                {!heroIsVideo && heroEvent && heroAccess ? (
                  /* Event: status · replay / watch · passes, all in one row. The button pressed turns orange. */
                  <div className="hero-event-row" data-testid="hero-event-row" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {heroAccess.phase === "ended" && <>
                      <span className="hero-chip" data-testid="hero-chip-ended">Event Ended</span>
                      <button type="button" className={`hero-btn${heroPressed === "replay" || heroReplay ? " hero-on" : ""}`} onClick={playHeroReplay} data-testid="hero-replay"><Play size={13} fill="currentColor" /> Replay</button>
                      {heroAccess.isPaid ? <span className="hero-chip" data-testid="hero-chip-passes">{heroHasPass ? "You Have a Pass" : "Passes Not On Sale"}</span> : <span className="hero-chip">Free Event</span>}
                    </>}
                    {heroAccess.phase === "live" && <>
                      <button type="button" className={`hero-btn hero-live${heroPressed === "watch" ? " hero-on" : ""}`} data-testid="hero-watch-live" onClick={() => { setHeroPressed("watch"); navigate(heroEventPath); }}><span className="hero-dot" /> Live Event in Progress · Watch Live</button>
                      {heroAccess.isPaid && heroHasPass && <span className="hero-chip">You Have a Pass</span>}
                      {heroAccess.isPaid && !heroHasPass && heroAccess.onSale && <button type="button" className={`hero-btn${heroPressed === "pass" ? " hero-on" : ""}`} data-testid="hero-buy-pass" onClick={buyHeroPass}>Passes On Sale · Buy Passes {heroAccess.priceText}<LocalPrice usd={heroAccess.price} /></button>}
                      {heroAccess.isPaid && !heroHasPass && !heroAccess.onSale && <span className="hero-chip">Passes Not On Sale</span>}
                      {!heroAccess.isPaid && <span className="hero-chip">Free to Watch</span>}
                    </>}
                    {heroAccess.phase === "upcoming" && <>
                      <button type="button" className={`hero-btn${heroPressed === "view" ? " hero-on" : ""}`} data-testid="hero-view-event" onClick={() => { setHeroPressed("view"); navigate(heroEventPath); }}><Play size={13} fill="currentColor" /> Upcoming Event · View Event</button>
                      {heroAccess.isPaid && heroHasPass && <span className="hero-chip">You Have a Pass</span>}
                      {heroAccess.isPaid && !heroHasPass && heroAccess.onSale && <button type="button" className={`hero-btn${heroPressed === "pass" ? " hero-on" : ""}`} data-testid="hero-buy-pass" onClick={buyHeroPass}>Passes On Sale · Buy Passes {heroAccess.priceText}<LocalPrice usd={heroAccess.price} /></button>}
                      {heroAccess.isPaid && !heroHasPass && !heroAccess.onSale && <span className="hero-chip">Passes Not On Sale Yet</span>}
                      {!heroAccess.isPaid && <span className="hero-chip">Free Event</span>}
                    </>}
                    <style>{`
                      .hero-event-row .hero-btn { display: inline-flex; align-items: center; gap: 6px; background: rgba(0,0,0,0.45); color: #fff; border: 1px solid rgba(255,255,255,0.45); border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 800; cursor: pointer; font-family: inherit; transition: background 0.15s, border-color 0.15s; white-space: nowrap; }
                      .hero-event-row .hero-btn:hover, .hero-event-row .hero-btn.hero-on { background: #FF6A00; border-color: #FF6A00; }
                      .hero-event-row .hero-btn:active { background: #e55e00; border-color: #e55e00; }
                      .hero-event-row .hero-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
                      .hero-event-row .hero-chip { display: inline-flex; align-items: center; background: rgba(0,0,0,0.6); color: rgba(255,255,255,0.85); border: 1px solid rgba(255,255,255,0.18); border-radius: 10px; padding: 9px 14px; font-size: 12px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }
                      .hero-event-row .hero-dot { width: 8px; height: 8px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 0 3px rgba(239,68,68,0.3); }
                      @media (max-width: 640px) { .hero-event-row .hero-btn, .hero-event-row .hero-chip { padding: 7px 11px; font-size: 11px; } }
                    `}</style>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {heroCta && (
                      heroCta.external
                        ? <a href={heroCta.to} target="_blank" rel="noopener noreferrer sponsored" style={{ textDecoration: "none" }}><span style={{ background: "#FF6A00", color: "white", borderRadius: "10px", padding: "10px 18px", fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6 }}><Play size={13} fill="white" /> {heroCta.label}</span></a>
                        : <Link to={heroCta.to} style={{ textDecoration: "none" }}><span style={{ background: heroCta.muted ? "rgba(255,255,255,0.18)" : "#FF6A00", color: "white", borderRadius: "10px", padding: "10px 18px", fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6 }}><Play size={13} fill="white" /> {heroCta.label}</span></Link>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Video Controls Bar (uploaded videos) */}
              {heroFile && !heroGated && !heroPlayer && <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "14px 24px", display: "flex", alignItems: "center", gap: 20, color: "white", zIndex: 10 }}>
                <div onClick={togglePlay} style={{ cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center" }}>
                  {isPlaying ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="white" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                  ) : (
                    <Play size={22} fill="white" />
                  )}
                </div>

                <div onClick={toggleMute} style={{ cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center" }}>
                  {isMuted ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>
                  ) : (
                    <Volume2 size={20} />
                  )}
                </div>

                {/* Progress Bar */}
                <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, whiteSpace: "nowrap", width: "40px", textAlign: "right" }}>{currentTime}</span>
                  <div onClick={handleProgressClick} style={{ flex: 1, height: 6, background: "rgba(255,255,255,0.25)", borderRadius: 3, position: "relative", cursor: "pointer" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${progress}%`, background: "#FF6A00", borderRadius: 3, transition: "width 0.1s linear" }} />
                    <div style={{ position: "absolute", left: `${progress}%`, top: "50%", transform: "translate(-50%, -50%)", width: 14, height: 14, background: "#fff", borderRadius: "50%", boxShadow: "0 0 8px rgba(0,0,0,0.5)", transition: "left 0.1s linear" }} />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.5, whiteSpace: "nowrap", width: "40px" }}>{duration}</span>
                </div>

                <div onClick={toggleSpeed} style={{ cursor: "pointer", opacity: 0.9, flexShrink: 0, display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700" }}>
                  {playbackSpeed}x
                </div>

                <Maximize onClick={toggleFullscreen} size={18} style={{ cursor: "pointer", opacity: 0.9, flexShrink: 0 }} />
              </div>}
            </article>

          </main>

          {/* ── RIGHT SIDEBAR (Live Videos) ── */}
          <aside className="hero-v3-sidebar-right" style={{ display: "flex", flexDirection: "column", minHeight: "470px", marginTop: "80px" }}>
            <div style={{ textAlign: "right", marginBottom: "8px", flexShrink: 0 }}>
              <Link to="/streams" style={{ textDecoration: "none" }}>
                <span style={{ color: "#FF6A00", fontSize: "14px", fontWeight: "700", cursor: "pointer" }}>View All Streams &gt;</span>
              </Link>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "15px", flex: 1 }}>
              {(sideCustom.length ? sideCustom : sidebarStreams.length ? sidebarStreams : sidebarVideos.slice(0, 3)).map((video, idx) => {
                const to = video.eventId ? `/stream/${video.eventId}` : `/record/${video.slug || ""}`;
                return (
                  <Link
                    to={to}
                    key={video.eventId || video.slug || idx}
                    onClick={(e) => {
                      if (!video.isAdminVideo) return; // events open their page (members only)
                      e.preventDefault();
                      setPlayingVideo(video); // public videos play for visitors too
                    }}
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{ position: "relative", borderRadius: "12px", overflow: "hidden", height: "96px", boxShadow: "0 4px 12px rgba(0,0,0,0.15)", cursor: "pointer", background: "#111" }}>
                      {video.img && <img loading="lazy" decoding="async" src={video.img} alt={video.title || "Live stream"} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.1))" }} />
                      {video.badge && <div style={{ position: "absolute", top: 6, left: 8, display: "flex", gap: 4 }}><span style={{ background: video.badge === "LIVE" ? "#ef4444" : "#FF6A00", color: "white", fontSize: 9, fontWeight: 900, padding: "2px 7px", borderRadius: 4 }}>{video.badge}</span>{video.price && <span style={{ background: "rgba(0,0,0,0.7)", color: "white", fontSize: 9, fontWeight: 900, padding: "2px 7px", borderRadius: 4 }}>{video.price}</span>}</div>}
                      <div style={{ position: "absolute", bottom: 6, left: 8, right: 40, color: "white", fontSize: 11, fontWeight: 800, lineHeight: 1.25, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{video.title}</div>
                      {/* small play button */}
                      <div style={{ position: "absolute", right: 8, bottom: 8, width: 26, height: 26, borderRadius: "50%", background: "rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.35)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Play size={11} fill="white" color="white" style={{ marginLeft: 1 }} />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
            {/* Sponsor spot 2: "Homepage Sidebar" — under the streams */}
            <SponsorBanner variant="sidebar" placements={["homepage_sidebar"]} style={{ marginTop: 15 }} />
          </aside>

        </div>

        {/* ── FULL-WIDTH FOOTER: Stats + Headline ── */}
        <footer className="home-join-footer" style={{ background: "#111", borderTop: "1px solid rgba(255,255,255,0.08)", marginTop: 40, padding: "50px 5% 50px", position: "relative", display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: "20px", alignItems: "center" }}>

          {/* Left: Headline & Info */}
          <div style={{ textAlign: "left" }}>
            <div style={{ color: "#FF6A00", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 16 }}>
              The Future of Records
            </div>
            <h2 style={{ fontSize: "clamp(40px, 4vw, 68px)", fontWeight: 900, color: "white", lineHeight: 1.0, marginBottom: 20, letterSpacing: "-0.03em" }}>
              Join the global<br />platform.
            </h2>
            <p style={{ color: "#999", fontSize: 16, lineHeight: 1.6, maxWidth: 420, marginBottom: 24 }}>
              For world record creators and challengers. Prove your greatness to the world and claim your place in history.
            </p>
            <Link to="/global-leaderboard" style={{ textDecoration: "none" }}>
              <button className="btn btn-primary" style={{ padding: "12px 24px", fontSize: "13px" }}>
                View Global Rankings <Globe style={{ width: 14, height: 14 }} />
              </button>
            </Link>
          </div>

          {/* Right: Stats Boxes */}
          <div className="home-join-stats" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {[
              { label: "Records Set", ...compact(siteStats?.recordsSet ?? 0), icon: <Trophy style={{ width: 16, height: 16 }} />, bg: "/assets/stats/records_set_bg.webp" },
              { label: siteStats?.countries === 1 ? "Country" : "Countries", ...compact(siteStats?.countries ?? 0), icon: <Target style={{ width: 16, height: 16 }} />, bg: "/assets/stats/countries_bg.webp" },
              { label: "Categories", ...compact(siteStats?.categories ?? 0), icon: <Zap style={{ width: 16, height: 16 }} />, bg: "/assets/stats/categories_bg.webp" }
            ].map((stat, idx) => (
              <div key={idx} style={{
                background: "#222",
                border: "1.5px solid #FF6A00",
                padding: "20px",
                borderRadius: "16px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 4px 15px rgba(255,106,0,0.1)",
                minHeight: 132, // grows to fit the number and label (a fixed square cut them off on tablets)
                position: 'relative',
                overflow: 'hidden'
              }}>
                {/* Background Image with low opacity */}
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundImage: `url(${stat.bg})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  opacity: 0.5,
                  mixBlendMode: 'luminosity',
                  zIndex: 0
                }} />

                {/* Content */}
                <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ background: "#333", width: 32, height: 32, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", color: "#FF6A00" }}>
                    {stat.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: 26, fontWeight: 900, color: "#fff", letterSpacing: "-0.02em" }}>
                      <AnimatedStat end={stat.value} suffix={stat.suffix} />
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#fff", opacity: 1, textTransform: "uppercase", letterSpacing: "0.05em", marginTop: 4 }}>{stat.label}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Global Leaderboard — absolute bottom right */}
          <Link to="/global-leaderboard" style={{ position: "absolute", bottom: 16, right: 16, textDecoration: "none" }}>
            <div style={{ background: "#FF6A00", padding: "8px 16px", borderRadius: "8px", color: "white", fontWeight: 800, fontSize: 12, display: "flex", alignItems: "center", gap: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.3)" }}>
              <Activity style={{ width: 14, height: 14 }} /> Global Leaderboard
            </div>
          </Link>
        </footer>

      </header>

      {/* Sponsor spot 3: "Homepage General" (each placement has its own spot; nothing shows when none is active) */}
      <SponsorBanner placements={["homepage"]} />

      {/* ══════════════════ NEWEST RECORDS ACHIEVERS ══════════════════ */}
      <section className="section newest-section">
        <div className="container">
          <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 40 }}>
            <div className="section-header-left">
              <h2 style={{ fontSize: "36px", fontWeight: "800", color: "#111", letterSpacing: "-0.5px", display: "flex", alignItems: "center" }}>
                <ScrollReveal>Newest Records</ScrollReveal>
                <span style={{ background: "#FF6A00", color: "white", padding: "4px 8px", borderRadius: "6px", fontSize: "12px", marginLeft: "12px", verticalAlign: "middle", fontWeight: "bold" }}>NEW</span>
              </h2>
              <p className="section-subtitle" style={{ marginTop: 8, color: '#555', fontSize: '16px' }}>
                <ScrollReveal>Check out the latest records broken around the world.</ScrollReveal>
              </p>
            </div>
            <Link to="/explore-records" style={{ color: '#FF6A00', fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, fontSize: '15px' }}>
              View All Records <ChevronRight style={{ width: 16, height: 16 }} />
            </Link>
          </div>
        </div>

        <div className="newest-slider-wrap" style={{ marginTop: "20px", position: "relative", width: "100%", overflow: "hidden" }}>
          {/* White gradients at the start and end */}
          <div style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: "150px", background: "linear-gradient(to right, rgba(255,255,255,0.9) 0%, transparent 100%)", zIndex: 5, pointerEvents: "none" }} />
          <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: "150px", background: "linear-gradient(to left, rgba(255,255,255,0.9) 0%, transparent 100%)", zIndex: 5, pointerEvents: "none" }} />

          <InfiniteSlider speed={32} gap={24} cardWidth="300px">
            {newestRecords.map((rec, idx) => (
              <NewestCard key={idx} {...rec} />
            ))}
          </InfiniteSlider>
        </div>
      </section>

      {/* ══════════════════ BEATEN RECORDS ══════════════════ */}
      {beatenRecords.length > 0 && (
        <section className="newest-section beaten-section" style={{ paddingBottom: "60px" }}>
          <div className="container">
            <div className="section-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, gap: 12, flexWrap: "wrap" }}>
              <div className="section-header-left">
                <h2 style={{ fontSize: "36px", fontWeight: "800", color: "#111", letterSpacing: "-0.5px", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                  Beaten Records
                  <span style={{ background: "#EF4444", color: "white", padding: "4px 8px", borderRadius: "6px", fontSize: "12px", fontWeight: "bold" }}>BEATEN</span>
                </h2>
                <p className="section-subtitle" style={{ marginTop: 8, color: "#555", fontSize: "16px" }}>Records that were broken by a winning challenge. Open one to watch the new record that beat it.</p>
              </div>
              <Link to="/explore-records" onClick={() => { try { sessionStorage.setItem("explore_tab", "beaten"); } catch { /* ignore */ } }} style={{ color: "#FF6A00", fontWeight: 600, textDecoration: "none", display: "flex", alignItems: "center", gap: 4, fontSize: "15px" }}>
                View all <ChevronRight style={{ width: 16, height: 16 }} />
              </Link>
            </div>
          </div>
          <div style={{ position: "relative", width: "100%", overflow: "hidden" }}>
            <InfiniteSlider speed={36} gap={24} cardWidth="300px" reverse>
              {beatenRecords.map((rec, idx) => <NewestCard key={idx} {...rec} />)}
            </InfiniteSlider>
          </div>
        </section>
      )}

      {/* ══════════════════ CATEGORIES ══════════════════ */}
      <section className="cat-section" style={{ paddingBottom: "80px" }}>
        <div className="container">
          <div className="section-header" style={{ marginBottom: 40, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div className="section-header-left">
              <h2 className="section-title" style={{ color: "#FF6A00", marginBottom: 8, textAlign: "left" }}><ScrollReveal>Record Categories</ScrollReveal></h2>
              <p className="section-subtitle" style={{ color: "white", textAlign: "left" }}><ScrollReveal>Find your niche. Dominate your field.</ScrollReveal></p>
            </div>
            <span
              onClick={() => setShowAllCats(!showAllCats)}
              style={{
                color: "white",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                textTransform: "uppercase",
                transition: "color 0.2s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.color = "#FF6A00"}
              onMouseLeave={(e) => e.currentTarget.style.color = "white"}
            >
              {showAllCats ? "Show Fewer" : "See All Categories"} {showAllCats ? <ChevronUp size={14} /> : <ArrowRight size={14} />}
            </span>
          </div>
        </div>

        <div className="container cat-grid-wrap">
          <div className="cat-grid">
            {categoryTree.map((c) => {
              const meta = categoryMeta(c.name);
              const Icon = meta.Icon;
              return { i: <Icon />, n: c.name, d: c.description || meta.desc || `Official ${c.name} world records.`, subs: (c.children || []).map((ch) => ch.name) };
            }).slice(0, showAllCats ? categoryTree.length : 8).map((cat, i) => (
              <div
                key={i}
                className="cat-cell"
                role="button"
                tabIndex={0}
                onClick={() => navigate('/categories', { state: { category: cat.n } })}
                onKeyDown={(e) => { if (e.key === "Enter") navigate('/categories', { state: { category: cat.n } }); }}
                style={{ cursor: "pointer" }}
              >
                <div className="cat-cell-top">
                  <div className="cat-cell-icon">{cat.i}</div>
                  <h3 className="cat-cell-name">{cat.n}</h3>
                </div>
                <p className="cat-cell-desc" style={{ marginBottom: cat.subs.length ? "10px" : "20px" }}>{cat.d}</p>
                {cat.subs.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "16px" }}>
                    {cat.subs.map((sub) => (
                      <span
                        key={sub}
                        onClick={(e) => { e.stopPropagation(); navigate(`/explore-records?category=${encodeURIComponent(sub)}`); }}
                        style={{ fontSize: "11px", fontWeight: 700, color: "#FF6A00", border: "1px solid rgba(255,106,0,0.35)", borderRadius: "100px", padding: "3px 10px", cursor: "pointer" }}
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                )}
                <div style={{
                  color: "#FF6A00",
                  fontSize: "12px",
                  fontWeight: "800",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  marginTop: "auto"
                }}>
                  Learn More <ArrowRight size={14} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sponsor spot 4: "Featured Sponsor" — beside the Featured Record Holders */}
      <SponsorBanner placements={["featured"]} />

      {/* ══════════════════ FEATURED RECORD HOLDERS ══════════════════ */}
      <section className="section holders-section">
        <div className="holders-bg-word"><ScrollReveal>CHAMPIONS</ScrollReveal></div>
        <div className="container">
          <div className="holders-header">
            <div className="holders-header-left">
              <span className="holders-label"><Trophy style={{ width: 14, height: 14 }} /> Top Athletes</span>
              <h2 className="holders-title"><ScrollReveal>Featured Record Holders</ScrollReveal></h2>
              <p className="holders-subtitle"><ScrollReveal>The athletes rewriting history, one record at a time.</ScrollReveal></p>
            </div>
            <Link to="/leaderboard" className="holders-cta">
              View Leaderboard <ArrowRight style={{ width: 15, height: 15 }} />
            </Link>
          </div>
        </div>
        <div className="slider-wrapper holders-slider-wrapper">
          <InfiniteSlider gap={12} speed={32} reverse={true} cardWidth="260px">
            {featuredHolders.map((holder, idx) => (
              <HolderCard key={idx} {...holder} />
            ))}
          </InfiniteSlider>
        </div>
      </section>

      {/* ══════════════════ COMPETE IN YOUR DIVISION ══════════════════ */}
      <section className="division-flowing">
        <div className="container">
          <div className="section-header center" style={{ marginBottom: 0, paddingBottom: 56 }}>
            <h2 className="section-title" style={{ color: "white" }}><ScrollReveal>Compete in Your Division</ScrollReveal></h2>
            <p className="section-subtitle" style={{ color: "white" }}><ScrollReveal>Age is just a number. But divisions keep it fair.</ScrollReveal></p>
          </div>
        </div>
        <div style={{ height: 600 }}>
          <FlowingMenu
            speed={12}
            items={[
              {
                link: "/leaderboard", text: "2–9", label: "Youth",
                images: [
                  "https://static.vecteezy.com/system/resources/thumbnails/076/981/260/small/young-asian-boy-with-glasses-studying-at-his-desk-for-back-to-school-free-photo.jpeg",
                  "https://images.unsplash.com/photo-1471286174890-9c112ffca5b4?auto=format&fit=crop&w=400&q=80",
                  {
                    backgroundImage: "url('https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&q=80')",
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }
                ]
              },
              {
                link: "/leaderboard", text: "10–12", label: "Pre-Teen",
                images: [
                  "https://media.istockphoto.com/id/498211233/photo/young-children-with-bikes-and-scooters-in-park.jpg?s=612x612&w=0&k=20&c=3XXhIYQ3-BeBbcpGLyoWz6JugQUrrR6LmTDisAM78sM=",
                  "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=400&q=80"
                ]
              },
              {
                link: "/leaderboard", text: "13–17", label: "Teen",
                images: [
                  "https://media.istockphoto.com/id/2165383037/photo/diverse-group-of-friends-enjoying-summer-outdoors-multicultural-family-bonding-on-wooden.jpg?s=612x612&w=0&k=20&c=yjTbwaD6NBGw30-Gw5sxlKQmFAMswEgs4reo-mY-uDA=",
                  "https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1523301343968-6a6ebf63c672?auto=format&fit=crop&w=400&q=80"
                ]
              },
              {
                link: "/leaderboard", text: "18–35", label: "Young Adult",
                images: [
                  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1526506118085-60ce8714f8c5?auto=format&fit=crop&w=400&q=80"
                ]
              },
              {
                link: "/leaderboard", text: "36–50", label: "Adult",
                images: [
                  "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1594882645126-14020914d58d?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=400&q=80"
                ]
              },
              {
                link: "/leaderboard", text: "51+", label: "Senior",
                images: [
                  "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1441123100240-f9f3f77ed41b?auto=format&fit=crop&w=400&q=80",
                  "https://images.unsplash.com/photo-1447005497901-b3e9ee359928?auto=format&fit=crop&w=400&q=80"
                ]
              },
            ]}
          />
        </div>
      </section>

      {/* ══════════════════ PATH TO GLORY — Stacking Cards ══════════════════ */}
      <StackingSteps />

      {/* ══════════════════ DARK CTA ══════════════════ */}
      <section className="section" style={{ background: "#EEEAE6" }}>
        <div className="container">
          <div className="dark-cta">
            <div className="dark-cta-bg">
              <img loading="lazy" decoding="async" src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1600&q=80" alt="" />
            </div>
            <div className="dark-cta-overlay" />

            {/* Left */}
            <div className="dark-cta-left">
              <div style={{ color: "#FF6A00", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 20 }}>
                Challenge a Record
              </div>
              <h2 style={{ fontSize: "clamp(36px, 4vw, 56px)", fontWeight: 900, color: "white", lineHeight: 1, marginBottom: 24 }}>
                Think you have<br />what it takes?
              </h2>
              <p style={{ color: "#999", fontSize: 17, lineHeight: 1.7, maxWidth: 380, marginBottom: 36 }}>
                <ScrollReveal>{`Browse our current active records across ${siteStats?.categories || "all our"} categories. Find your niche, submit your evidence, and claim your place in history.`}</ScrollReveal>
              </p>
              <Link to="/verify" style={{ textDecoration: "none" }}>
                <button className="btn btn-primary" style={{ fontSize: 15, padding: "16px 32px" }}>
                  Submit a Record <ArrowRight style={{ width: 16, height: 16 }} />
                </button>
              </Link>
            </div>

            {/* Right: Search Bar */}
            <div className="dark-cta-right" style={{ flex: "1" }}>
              <form onSubmit={handleHomeSearch} style={{ position: "relative", maxWidth: "500px" }}>
                <p style={{ color: "#FF6A00", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 20 }}>
                  Search Trending Topics
                </p>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <Search style={{ position: "absolute", left: 20, color: "#888", width: 20, height: 20 }} />
                  <input
                    type="text"
                    placeholder="Search records, categories, or athletes..."
                    value={homeSearchQuery}
                    onChange={(e) => setHomeSearchQuery(e.target.value)}
                    style={{
                      width: "100%",
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "16px",
                      padding: "20px 20px 20px 60px",
                      color: "white",
                      fontSize: "16px",
                      outline: "none",
                      transition: "all 0.3s ease",
                      boxShadow: "0 10px 30px rgba(0,0,0,0.2)"
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = "#FF6A00";
                      e.currentTarget.style.background = "rgba(255,255,255,0.06)";
                      e.currentTarget.style.boxShadow = "0 10px 40px rgba(255,106,0,0.15)";
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)";
                      e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                      e.currentTarget.style.boxShadow = "0 10px 30px rgba(0,0,0,0.2)";
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      position: "absolute",
                      right: 10,
                      background: "#FF6A00",
                      border: "none",
                      borderRadius: "10px",
                      padding: "10px 20px",
                      color: "white",
                      fontWeight: "700",
                      fontSize: "14px",
                      cursor: "pointer",
                      transition: "all 0.3s ease"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = "#e65f00"}
                    onMouseLeave={(e) => e.currentTarget.style.background = "#FF6A00"}
                  >
                    Find
                  </button>
                </div>
              </form>
              <div style={{ marginTop: 24, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span style={{ color: "#666", fontSize: 13 }}>Popular:</span>
                {popularTags.map(tag => (
                  <span
                    key={tag}
                    onClick={() => navigate(`/explore-records?q=${encodeURIComponent(tag.replace("#", ""))}`)}
                    style={{ color: "#aaa", fontSize: 13, cursor: "pointer", transition: "color 0.2s" }}
                    onMouseEnter={(e) => e.currentTarget.style.color = "#FF6A00"}
                    onMouseLeave={(e) => e.currentTarget.style.color = "#aaa"}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ══════════════════ ENHANCED ORANGE CTA ══════════════════ */}
      <section className="orange-cta-section">
        <div className="orange-cta">
          {/* Dynamic backgrounds */}
          <div className="orange-cta-bg" />
          <div className="orange-cta-grid" />
          <div className="orange-cta-glow" />

          <div className="orange-cta-content">
            <span className="orange-cta-badge">Join the Elite</span>
            <h2 className="orange-cta-title">
              <ScrollReveal>Ready to make </ScrollReveal><span className="orange-cta-highlight"><ScrollReveal>history?</ScrollReveal></span>
            </h2>
            <p className="orange-cta-subtitle">
              <ScrollReveal>Step up, pass the official verification process, break a record, and prove you belong among the best.</ScrollReveal>
            </p>
            <div className="orange-cta-btns">
              <Link to="/verify" style={{ textDecoration: "none" }}>
                <button className="btn-v2 btn-v2-dark" style={{ background: "#111", color: "white", padding: "14px 28px", borderRadius: "100px", fontSize: "15px", fontWeight: "700", display: "flex", alignItems: "center", gap: "10px", border: "none", cursor: "pointer", boxShadow: "0 10px 30px rgba(0,0,0,0.15)" }}>
                  Submit a Record <ArrowRight style={{ width: 16, height: 16 }} />
                </button>
              </Link>
              <Link to="/categories" style={{ textDecoration: "none" }}>
                <button
                  className="btn-v2"
                  style={{
                    background: "#FFFFFF",
                    color: "#FF6A00",
                    border: "1px solid #FFFFFF",
                    padding: "14px 28px",
                    borderRadius: "100px",
                    fontSize: "15px",
                    fontWeight: "700",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    cursor: "pointer",
                    transition: "all 0.3s ease",
                    boxShadow: "0 10px 20px rgba(0,0,0,0.1)"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.1)";
                    e.currentTarget.style.color = "#FFFFFF";
                    e.currentTarget.style.backdropFilter = "blur(10px)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "#FFFFFF";
                    e.currentTarget.style.color = "#FF6A00";
                    e.currentTarget.style.backdropFilter = "none";
                    e.currentTarget.style.borderColor = "#FFFFFF";
                  }}
                >
                  Explore Categories
                </button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════ FOOTER ══════════════════ */}
      <Footer />

    </div>
  );
};

export default Home;
