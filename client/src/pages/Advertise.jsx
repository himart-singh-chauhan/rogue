// Become a Sponsor (Curtis's Sponsorship & Advertising template, Dec 3). Sponsors choose ad formats, banner / logo
// and video placements with a rotation package (Basic … Platinum) and campaign length, schedule, upload their
// material, see the price (with tax) update live, and pay with Stripe. AMPEX then reviews the order and puts it live.
// Prices come from Admin → Sponsors & Ads → Sponsorship setup; the server prices every order again before payment.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Upload, X, CheckCircle2, AlertTriangle } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Captcha, { captchaOn, captchaMessage } from "../components/Captcha";
import { apiCall, uploadDirect } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { goToCheckout, readPaymentReturn, clearPaymentReturn, checkPayment } from "../utils/payments";

const O = "#FF7900";
const money = (n) => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
const quote = (base, mult, days) => Math.round(base * mult * days / 7 * 100) / 100;
const input = { font: "inherit", background: "#252525", color: "white", border: "1px solid #666", borderRadius: 6, padding: "9px 10px", maxWidth: "100%", boxSizing: "border-box" };
const th = { textAlign: "left", padding: "8px", borderBottom: "1px solid #444", fontSize: 13, color: "#ddd" };
const td = { padding: "8px", borderBottom: "1px solid #333", fontSize: 13 };
const lbl = { display: "block", margin: "10px 0" };

function Section({ n, title, badge, open, onToggle, children }) {
  return (
    <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)} style={{ background: "#181818", border: "1px solid #393939", borderRadius: 10, margin: "14px 0", padding: 16 }}>
      <summary style={{ cursor: "pointer", fontWeight: 800, fontSize: 18 }}>{n} — {title} {badge && <span style={{ color: O, fontSize: 13 }}>{badge}</span>}</summary>
      <div style={{ marginTop: 12 }}>{children}</div>
    </details>
  );
}

export default function Advertise() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [cfg, setCfg] = useState(null);
  const [open, setOpen] = useState({ 1: true, 2: false, 3: true, 4: true, 5: false, 6: false, 7: false, 8: true });
  const [info, setInfo] = useState({ company: "", contactName: user?.name || "", email: user?.email || "", phone: "", website: "" });
  const [formats, setFormats] = useState([]);
  const [sel, setSel] = useState({}); // placement key → { on, package, days, seconds }
  const [schedule, setSchedule] = useState({ startDate: new Date().toISOString().slice(0, 10), preferredTime: "", timeZone: "Eastern" });
  const [material, setMaterial] = useState({ files: [], destinationUrl: "", instructions: "", link: "" });
  const [uploading, setUploading] = useState(null);
  const [compare, setCompare] = useState({ key: "", seconds: 30 });
  const [availability, setAvailability] = useState({});
  const [state, setState] = useState({ busy: false, error: "", paid: null });
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => { apiCall("/sponsorship/config", "GET").then((c) => { setCfg(c); setCompare((x) => ({ ...x, key: c.placements[0]?.key || "" })); }).catch(() => setCfg({ formats: [], packages: [], placements: [], durations: [], taxRate: 0, bannerSeconds: 20 })); }, []);

  // back from Stripe
  useEffect(() => {
    const ret = readPaymentReturn();
    if (ret.status === "success" && ret.sessionId) {
      setState((s) => ({ ...s, paid: "checking" }));
      checkPayment(ret.sessionId, user?.token).then((r) => setState((s) => ({ ...s, paid: r?.payment?.status === "paid" ? "paid" : "pending" }))).catch(() => setState((s) => ({ ...s, paid: "pending" }))).finally(clearPaymentReturn);
    } else if (ret.status === "cancelled") { setState((s) => ({ ...s, error: "Payment cancelled. Nothing was charged; your choices are still here." })); clearPaymentReturn(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pkg = (k) => cfg?.packages.find((p) => p.key === k) || cfg?.packages[0];
  const selFor = (p) => sel[p.key] || { on: false, package: cfg?.packages[0]?.key, days: 7, seconds: 30 };
  const setP = (key, patch) => setSel((s) => ({ ...s, [key]: { ...(s[key] || { on: false, package: cfg?.packages[0]?.key, days: 7, seconds: 30 }), ...patch } }));

  const order = useMemo(() => {
    if (!cfg) return null;
    const fmt = cfg.formats.filter((f) => formats.includes(f.key));
    const lines = cfg.placements.filter((p) => selFor(p).on).map((p) => {
      const s = selFor(p); const k = pkg(s.package);
      const seconds = p.type === "video" ? Number(s.seconds) : cfg.bannerSeconds;
      return { ...p, sel: s, pkg: k, seconds, rotations: (k?.dailyRotations || 0) * s.days, price: quote(p.price, k?.multiplier || 1, s.days) };
    });
    const adTotal = fmt.reduce((a, f) => a + f.price, 0);
    const placementTotal = lines.reduce((a, l) => a + l.price, 0);
    const subtotal = Math.round((adTotal + placementTotal) * 100) / 100;
    const tax = Math.round(subtotal * cfg.taxRate) / 100;
    return { fmt, lines, adTotal, placementTotal, subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, formats, sel]);

  // availability (sold out?) for what is picked, from the server
  const pickedKey = JSON.stringify(order?.lines.map((l) => [l.key, l.sel.package, l.sel.days, l.seconds]) || []) + schedule.startDate;
  useEffect(() => {
    if (!order?.lines.length) { setAvailability({}); return undefined; }
    const t = setTimeout(() => {
      apiCall("/sponsorship/quote", "POST", { startDate: schedule.startDate, placements: order.lines.map((l) => ({ key: l.key, package: l.sel.package, days: l.sel.days, seconds: l.seconds })) })
        .then((q) => setAvailability(Object.fromEntries((q.placements || []).map((l) => [l.key, l])))).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedKey]);

  const pickFiles = async (list) => {
    if (!user) { navigate("/login", { state: { from: "/advertise", message: "Please sign in or create a free account to upload your material and pay." } }); return; }
    for (const file of [...(list || [])].slice(0, 6)) {
      if (!/^(image|video)\//.test(file.type)) { setState((s) => ({ ...s, error: `"${file.name}" isn't a picture or video.` })); continue; }
      if (file.size > 50 * 1048576) { setState((s) => ({ ...s, error: `"${file.name}" is larger than 50 MB. For long videos, paste a YouTube or Vimeo link below.` })); continue; }
      try {
        setUploading(0);
        const url = await uploadDirect(file, "sponsor-media", user.token, setUploading);
        setMaterial((m) => ({ ...m, files: [...m.files, { url, name: file.name, type: file.type }] }));
      } catch (e) { setState((s) => ({ ...s, error: e.message || "Upload failed" })); }
    }
    setUploading(null);
  };

  const pay = async () => {
    setState((s) => ({ ...s, error: "" }));
    if (!user) { navigate("/login", { state: { from: "/advertise", message: "Please sign in or create a free account to send your sponsorship and pay." } }); return; }
    if (!info.company.trim() || !info.email.trim()) { setOpen((o) => ({ ...o, 1: true })); setState((s) => ({ ...s, error: "Please fill in your company and email in section 01." })); return; }
    if (!order?.lines.length) { setState((s) => ({ ...s, error: "Choose at least one placement in section 03 or 04." })); return; }
    const files = [...material.files, ...(material.link.trim() ? [{ url: material.link.trim(), name: "Video link", type: "video/link" }] : [])];
    if (!files.length) { setOpen((o) => ({ ...o, 7: true })); setState((s) => ({ ...s, error: "Please upload your banner, logo or video in section 07 (or paste a YouTube / Vimeo link)." })); return; }
    const full = order.lines.filter((l) => availability[l.key] && !availability[l.key].available);
    if (full.length) { setState((s) => ({ ...s, error: `Sold out for those dates: ${full.map((l) => l.label).join(", ")}. Pick another start date or placement.` })); return; }
    setState((s) => ({ ...s, busy: true }));
    const token = captchaOn ? (captchaToken || await captchaRef.current?.getToken(15000)) : "";
    if (captchaOn && !token) { setState((s) => ({ ...s, busy: false, error: captchaMessage(captchaRef.current?.status(), "press Review & pay again") })); return; }
    try {
      const r = await apiCall("/sponsorship/apply", "POST", {
        ...info, formats, ...schedule, destinationUrl: material.destinationUrl, instructions: material.instructions, files,
        placements: order.lines.map((l) => ({ key: l.key, package: l.sel.package, days: l.sel.days, seconds: l.seconds })), captchaToken: token || undefined,
      }, user.token);
      goToCheckout(r.checkoutUrl);
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: e.message }));
      captchaRef.current?.reset();
    }
  };

  if (!cfg) return <div style={{ background: "#090909", minHeight: "100vh" }}><Navbar /></div>;
  const banners = cfg.placements.filter((p) => p.type === "banner");
  const videos = cfg.placements.filter((p) => p.type === "video");
  const cmp = cfg.placements.find((p) => p.key === compare.key);
  const allOpen = (v) => setOpen(Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((k) => [k, v])));

  const placementBlock = (p) => {
    const s = selFor(p); const k = pkg(s.package);
    const seconds = p.type === "video" ? Number(s.seconds) : cfg.bannerSeconds;
    const n = (k?.dailyRotations || 0) * s.days;
    const av = availability[p.key];
    return (
      <article key={p.key} style={{ borderBottom: "1px solid #444", padding: "12px 0" }}>
        <label style={{ ...lbl, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input type="checkbox" checked={!!s.on} onChange={(e) => setP(p.key, { on: e.target.checked })} style={{ accentColor: O, width: 18, height: 18 }} />
          <strong style={{ color: "white" }}>{p.label}</strong> — <strong style={{ color: O }}>{money(p.price)}</strong> <small style={{ color: "#bbb" }}>Basic / week</small>
          {av && s.on && (av.available ? <small style={{ color: "#4ade80" }}>· {av.slotsLeft} spot{av.slotsLeft === 1 ? "" : "s"} left for these dates</small> : <small style={{ color: "#f87171", fontWeight: 800 }}>· Sold out for these dates</small>)}
        </label>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label>Package <select aria-label={`${p.label} package`} style={input} value={s.package} onChange={(e) => setP(p.key, { package: e.target.value, on: true })}>{cfg.packages.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
          <label>Campaign <select aria-label={`${p.label} campaign`} style={input} value={s.days} onChange={(e) => setP(p.key, { days: Number(e.target.value), on: true })}>{cfg.durations.map((d) => <option key={d.days} value={d.days}>{d.label}</option>)}</select></label>
          {p.type === "video" && <label>Video runtime <select aria-label={`${p.label} runtime`} style={input} value={s.seconds} onChange={(e) => setP(p.key, { seconds: Number(e.target.value), on: true })}>{cfg.videoRuntimes.map((x) => <option key={x} value={x}>{x}</option>)}</select> seconds</label>}
        </div>
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 380 }}>
            <thead><tr><th style={th}>Campaign</th><th style={th}>Rotations</th><th style={th}>Seconds/ad</th><th style={th}>Price</th></tr></thead>
            <tbody>{cfg.durations.map((d) => (
              <tr key={d.days} style={d.days === s.days ? { background: "#3b240e" } : undefined}>
                <td style={td}>{d.label}</td><td style={td}>{((k?.dailyRotations || 0) * d.days).toLocaleString()}</td><td style={td}>{seconds}</td><td style={td}>{money(quote(p.price, k?.multiplier || 1, d.days))}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p style={{ margin: "8px 0 0" }}><strong style={{ color: O }}>{money(quote(p.price, k?.multiplier || 1, s.days))} • {n.toLocaleString()} rotations • {seconds} seconds each • {(n * seconds / 60).toFixed(2)} total minutes</strong></p>
      </article>
    );
  };

  return (
    <div style={{ background: "#090909", color: "#eee", minHeight: "100vh" }}>
      <Navbar />
      <main style={{ maxWidth: 950, margin: "0 auto", padding: "110px 16px 24px" }}>
        <header style={{ textAlign: "center", borderBottom: `2px solid ${O}`, padding: 20 }}>
          <h2 style={{ color: O, margin: 0, fontSize: 20, letterSpacing: "0.08em" }}>AMPEX WORLD RECORDS</h2>
          <h1 style={{ color: O, margin: "6px 0", fontSize: "clamp(30px, 6vw, 48px)", fontWeight: 950 }}>BECOME A SPONSOR</h1>
          Official Sponsorship &amp; Advertising Application
        </header>

        {state.paid && (
          <div role="status" style={{ margin: "16px 0", padding: 16, borderRadius: 10, background: state.paid === "paid" ? "rgba(34,197,94,0.1)" : "rgba(255,121,0,0.1)", border: `1px solid ${state.paid === "paid" ? "rgba(34,197,94,0.4)" : "rgba(255,121,0,0.4)"}`, display: "flex", gap: 10, alignItems: "center" }}>
            {state.paid === "checking" ? <Loader2 className="animate-spin" size={20} /> : <CheckCircle2 size={22} color="#22c55e" />}
            <span>{state.paid === "checking" ? "Confirming your payment…" : state.paid === "paid" ? "Thank you! Your payment was received. Our team will review your material and email you when your ads go live, usually within 1–2 business days." : "Thank you! We're confirming your payment with Stripe; we'll email you as soon as it's through."}</span>
          </div>
        )}

        <div style={{ margin: "14px 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => allOpen(true)} style={{ ...input, background: O, color: "#111", fontWeight: 800, border: 0, cursor: "pointer" }}>Expand all</button>
          <button type="button" onClick={() => allOpen(false)} style={{ ...input, background: O, color: "#111", fontWeight: 800, border: 0, cursor: "pointer" }}>Collapse all</button>
          {!user && <span style={{ alignSelf: "center", fontSize: 13, color: "#bbb" }}>You'll need a free account to upload and pay. <Link to="/login" state={{ from: "/advertise" }} style={{ color: O, fontWeight: 800 }}>Sign in</Link></span>}
        </div>

        <Section n="01" title="Sponsor information" open={open[1]} onToggle={(v) => setOpen((o) => ({ ...o, 1: v }))}>
          {[["company", "Company *"], ["contactName", "Contact name"], ["email", "Email *"], ["phone", "Phone"], ["website", "Website"]].map(([k, l]) => (
            <label key={k} style={lbl}>{l} <input style={{ ...input, width: "100%", marginTop: 4 }} type={k === "email" ? "email" : "text"} value={info[k]} onChange={(e) => setInfo({ ...info, [k]: e.target.value })} /></label>
          ))}
        </Section>

        <Section n="02" title="Advertisement size & duration" open={open[2]} onToggle={(v) => setOpen((o) => ({ ...o, 2: v }))}>
          <p style={{ margin: "0 0 6px", color: "#bbb", fontSize: 14 }}>Format fees are charged once, on top of the placements.</p>
          {cfg.formats.map((f) => (
            <label key={f.key} style={{ ...lbl, display: "flex", gap: 10, alignItems: "center" }}>
              <input type="checkbox" checked={formats.includes(f.key)} onChange={(e) => setFormats((x) => (e.target.checked ? [...x, f.key] : x.filter((y) => y !== f.key)))} style={{ accentColor: O, width: 18, height: 18 }} />
              {f.label} <strong style={{ color: O }}>{money(f.price)}</strong>
            </label>
          ))}
        </Section>

        <Section n="03" title="Banner & logo sponsorship placements" open={open[3]} onToggle={(v) => setOpen((o) => ({ ...o, 3: v }))}>
          <p style={{ margin: 0, color: "#bbb", fontSize: 14 }}>Banners and logos show for {cfg.bannerSeconds} seconds per rotation.</p>
          {banners.map(placementBlock)}
        </Section>

        <Section n="04" title="Video sponsorship placements" badge="NEW" open={open[4]} onToggle={(v) => setOpen((o) => ({ ...o, 4: v }))}>
          <p style={{ margin: 0, color: "#bbb", fontSize: 14 }}>Choose a video location, rotation package, campaign length and video runtime (10, 30 or 60 seconds). Daily, weekly and monthly prices use the same rotation multipliers as banners.</p>
          {videos.map(placementBlock)}
        </Section>

        <Section n="05" title="Rotation packages & pricing" open={open[5]} onToggle={(v) => setOpen((o) => ({ ...o, 5: v }))}>
          <p style={{ margin: "0 0 8px", color: "#bbb", fontSize: 14 }}>Compare every package for one placement.</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <label>Placement <select style={input} value={compare.key} onChange={(e) => setCompare({ ...compare, key: e.target.value })}>{cfg.placements.map((p) => <option key={p.key} value={p.key}>{p.label}{p.type === "video" ? " (video)" : ""}</option>)}</select></label>
            {cmp?.type === "video" && <label>Video runtime <select style={input} value={compare.seconds} onChange={(e) => setCompare({ ...compare, seconds: Number(e.target.value) })}>{cfg.videoRuntimes.map((x) => <option key={x} value={x}>{x}</option>)}</select> seconds</label>}
          </div>
          {cmp && (
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
                <thead><tr><th style={th}>Package</th><th style={th}>Daily rotations / price</th><th style={th}>Weekly rotations / price</th><th style={th}>30-day rotations / price</th><th style={th}>Seconds/ad</th></tr></thead>
                <tbody>{cfg.packages.map((k) => (
                  <tr key={k.key}>
                    <td style={td}><strong>{k.label}</strong></td>
                    <td style={td}>{k.dailyRotations} / {money(quote(cmp.price, k.multiplier, 1))}</td>
                    <td style={td}>{(k.dailyRotations * 7).toLocaleString()} / {money(quote(cmp.price, k.multiplier, 7))}</td>
                    <td style={td}>{(k.dailyRotations * 30).toLocaleString()} / {money(quote(cmp.price, k.multiplier, 30))}</td>
                    <td style={td}>{cmp.type === "video" ? compare.seconds : cfg.bannerSeconds}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Section>

        <Section n="06" title="Advertisement schedule" open={open[6]} onToggle={(v) => setOpen((o) => ({ ...o, 6: v }))}>
          <label style={lbl}>Start date <input type="date" style={input} min={new Date().toISOString().slice(0, 10)} value={schedule.startDate} onChange={(e) => setSchedule({ ...schedule, startDate: e.target.value })} /></label>
          <label style={lbl}>Preferred time <input type="time" style={input} value={schedule.preferredTime} onChange={(e) => setSchedule({ ...schedule, preferredTime: e.target.value })} /></label>
          <label style={lbl}>Time zone <select style={input} value={schedule.timeZone} onChange={(e) => setSchedule({ ...schedule, timeZone: e.target.value })}>{["Eastern", "Central", "Mountain", "Pacific"].map((z) => <option key={z}>{z}</option>)}</select></label>
          <small style={{ color: "#bbb" }}>Each placement runs for its campaign length from the start date. Dates and live-event airtime are confirmed when we approve your order.</small>
        </Section>

        <Section n="07" title="Advertising materials" open={open[7]} onToggle={(v) => setOpen((o) => ({ ...o, 7: v }))}>
          <input ref={fileRef} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" style={{ display: "none" }} onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
          <button type="button" onClick={() => (user ? fileRef.current?.click() : pickFiles([]))} style={{ ...input, background: O, color: "#111", fontWeight: 800, border: 0, cursor: "pointer", display: "inline-flex", gap: 8, alignItems: "center" }}>
            {uploading !== null ? <><Loader2 size={15} className="animate-spin" /> Uploading {uploading}%</> : <><Upload size={15} /> Choose files (banners, logos, pictures, videos)</>}
          </button>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {material.files.map((f, i) => (
              <span key={f.url} style={{ display: "inline-flex", gap: 8, alignItems: "center", background: "#252525", border: "1px solid #555", borderRadius: 100, padding: "6px 12px", fontSize: 13 }}>
                {f.name}
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setMaterial((m) => ({ ...m, files: m.files.filter((_, j) => j !== i) }))} style={{ background: "none", border: "none", color: O, cursor: "pointer", padding: 0 }}><X size={14} /></button>
              </span>
            ))}
          </div>
          <label style={lbl}>Or a video link (YouTube / Vimeo) <input type="url" style={{ ...input, width: "100%", marginTop: 4 }} placeholder="https://youtube.com/…" value={material.link} onChange={(e) => setMaterial({ ...material, link: e.target.value })} /></label>
          <label style={lbl}>Destination URL (where people go when they click your ad) <input type="url" style={{ ...input, width: "100%", marginTop: 4 }} placeholder="https://" value={material.destinationUrl} onChange={(e) => setMaterial({ ...material, destinationUrl: e.target.value })} /></label>
          <textarea style={{ ...input, width: "100%", minHeight: 90 }} placeholder="Additional instructions" value={material.instructions} onChange={(e) => setMaterial({ ...material, instructions: e.target.value })} />
        </Section>

        <Section n="08" title="Order summary" open={open[8]} onToggle={(v) => setOpen((o) => ({ ...o, 8: v }))}>
          {order && (order.fmt.length + order.lines.length) === 0 && <p style={{ color: "#bbb" }}>Choose a format and at least one placement above.</p>}
          {order?.fmt.map((f) => <p key={f.key} style={{ margin: "6px 0" }}>{f.label}: {money(f.price)}</p>)}
          {order?.lines.map((l) => (
            <p key={l.key} style={{ margin: "6px 0" }}>
              {l.label} — {l.pkg?.label} / {l.sel.days} days / {l.rotations.toLocaleString()} rotations / {l.seconds} seconds each: {money(l.price)}
              {availability[l.key] && !availability[l.key].available && <span style={{ color: "#f87171", fontWeight: 800 }}> · sold out for these dates</span>}
            </p>
          ))}
          {order && <p style={{ borderTop: "1px solid #444", paddingTop: 10 }}>Ads {money(order.adTotal)} | Placements {money(order.placementTotal)} | Subtotal {money(order.subtotal)} | Tax ({cfg.taxRate}%) {money(order.tax)}</p>}
          <Captcha ref={captchaRef} onToken={setCaptchaToken} />
          {state.error && <div role="alert" style={{ color: "#f87171", fontWeight: 700, margin: "10px 0", display: "flex", gap: 8, alignItems: "center" }}><AlertTriangle size={16} /> {state.error}</div>}
          <button type="button" onClick={pay} disabled={state.busy} style={{ ...input, background: O, color: "#111", fontWeight: 900, border: 0, cursor: state.busy ? "wait" : "pointer", padding: "13px 22px", marginTop: 10, display: "inline-flex", gap: 8, alignItems: "center" }}>
            {state.busy && <Loader2 size={16} className="animate-spin" />} {user ? `Review & pay ${order ? money(order.total) : ""}` : "Sign in to send & pay"}
          </button>
          <p style={{ color: "#999", fontSize: 12, marginTop: 10 }}>You pay securely on Stripe's page. AMPEX reviews every order before it goes live; if we can't run it, you get a full refund. Scheduled rotations are not guaranteed impressions. Live streams depend on event inventory.</p>
        </Section>
      </main>
      <div style={{ position: "sticky", bottom: 0, background: "#111", borderTop: `2px solid ${O}`, padding: "14px 16px", textAlign: "center", zIndex: 5 }}>
        Estimated total: <strong style={{ color: O, fontSize: 18 }}>{money(order?.total || 0)}</strong>
      </div>
      <Footer />
    </div>
  );
}
