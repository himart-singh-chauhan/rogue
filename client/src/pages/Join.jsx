// Recruitment & Email Registration (Curtis, Dec 3): "Join the Ampex Community". A free sign-up (no membership)
// that builds AMPEX's own email list. Shareable link: ampexworldrecords.com/join (add ?src=facebook, ?src=instagram…
// to see where people came from). After signing up, people confirm their email from the link we send
// (/join?confirm=…); only confirmed addresses get our emails, and every email has an unsubscribe link.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, CheckCircle2, MailCheck } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Captcha, { captchaOn, captchaMessage } from "../components/Captcha";
import { apiCall } from "../utils/api";
import { COUNTRIES_US_FIRST } from "../utils/countries";

const CATEGORIES = [
  "Athletes", "Fitness influencers", "Sports clubs and organizations", "Coaches and personal trainers",
  "Sports associations and athletic commissions", "College athletes", "High school coaches and athletic directors",
  "Individuals with unique skills and talents", "Other",
];
const field = { width: "100%", boxSizing: "border-box", padding: "13px 14px", background: "#0d0d0d", color: "white", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 10, font: "inherit", fontSize: 15, outline: "none" };
const label = { display: "block", margin: "16px 0 6px", fontSize: 13, fontWeight: 800, color: "rgba(255,255,255,0.85)" };

export default function Join() {
  const params = new URLSearchParams(window.location.search);
  const confirmToken = params.get("confirm");
  const source = params.get("src") || params.get("utm_source") || "";
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", country: "", category: "", ageConfirmed: false, consent: false });
  const [state, setState] = useState({ busy: false, error: "", done: "" });
  const [confirmState, setConfirmState] = useState(confirmToken ? { busy: true } : null);
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  useEffect(() => {
    if (!confirmToken) return;
    apiCall("/recruitment/confirm", "POST", { token: confirmToken })
      .then((r) => setConfirmState({ ok: true, text: r.message }))
      .catch((e) => setConfirmState({ ok: false, text: e.message }));
  }, [confirmToken]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.ageConfirmed || !form.consent) { setState({ busy: false, error: "Please tick both boxes to join the list.", done: "" }); return; }
    setState({ busy: true, error: "", done: "" });
    const token = captchaOn ? (captchaToken || await captchaRef.current?.getToken(15000)) : "";
    if (captchaOn && !token) { setState({ busy: false, error: captchaMessage(captchaRef.current?.status(), "press Join again"), done: "" }); return; }
    try {
      const r = await apiCall("/recruitment", "POST", { ...form, source, captchaToken: token || undefined });
      setState({ busy: false, error: "", done: r.message });
    } catch (err) {
      setState({ busy: false, error: err.message, done: "" });
      captchaRef.current?.reset();
    }
  };

  return (
    <div style={{ background: "#0A0A0A", color: "white", minHeight: "100vh" }}>
      <Navbar />
      <style>{`.join-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; align-items: center; }
        @media (max-width: 860px) { .join-grid { grid-template-columns: 1fr; gap: 24px; } }`}</style>
      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "130px 5% 70px" }}>
        <div className="join-grid">
          <section>
            <div style={{ color: "#FF6A00", fontSize: 12, fontWeight: 900, letterSpacing: "0.2em" }}>ATHLETES • CREATORS • COMPETITORS</div>
            <h1 style={{ fontSize: "clamp(40px, 6.5vw, 76px)", fontWeight: 950, lineHeight: 0.98, margin: "16px 0 20px", textTransform: "uppercase", letterSpacing: "-0.02em" }}>
              Set a Record.<br />Break a Record.<br /><span style={{ color: "#FF6A00" }}>Make History.</span>
            </h1>
            <p style={{ color: "rgba(255,255,255,0.75)", fontSize: 17, lineHeight: 1.65, margin: "0 0 14px" }}>
              Think you have what it takes? Join the Ampex community to hear first about record challenges, live events, competitions and opportunities to make your mark.
            </p>
            <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, margin: "0 0 18px" }}>Strength • Endurance • Sports • Unique talents</p>
            <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, margin: 0 }}>Free email updates. This is not a paid membership. <Link to="/signup" style={{ color: "#FF6A00", fontWeight: 800 }}>Want to compete now? Create your free account →</Link></p>
          </section>

          <section style={{ background: "#151515", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 20, padding: "28px 26px" }}>
            {confirmState ? (
              <div role="status" style={{ textAlign: "center", padding: "20px 0" }}>
                {confirmState.busy ? <Loader2 className="animate-spin" size={34} color="#FF6A00" /> : confirmState.ok ? <CheckCircle2 size={44} color="#22c55e" /> : <MailCheck size={44} color="#FF6A00" />}
                <h2 style={{ fontSize: 24, fontWeight: 950, margin: "14px 0 8px" }}>{confirmState.busy ? "Confirming…" : confirmState.ok ? "You're on the list!" : "We couldn't confirm that link"}</h2>
                {!confirmState.busy && <p style={{ color: "rgba(255,255,255,0.75)", lineHeight: 1.6 }}>{confirmState.text}</p>}
                {!confirmState.busy && <Link to="/try-these-records" style={{ display: "inline-block", marginTop: 12, background: "#FF6A00", color: "white", borderRadius: 100, padding: "12px 22px", fontWeight: 900, textDecoration: "none" }}>Find your first challenge</Link>}
              </div>
            ) : state.done ? (
              <div role="status" style={{ textAlign: "center", padding: "20px 0" }}>
                <MailCheck size={44} color="#FF6A00" />
                <h2 style={{ fontSize: 24, fontWeight: 950, margin: "14px 0 8px" }}>Check your email</h2>
                <p style={{ color: "rgba(255,255,255,0.8)", lineHeight: 1.6 }}>{state.done}</p>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 style={{ fontSize: 24, fontWeight: 950, margin: "0 0 4px" }}>Join the Ampex Community</h2>
                <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 13 }}>Free. No membership needed.</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 12px" }}>
                  <div><label style={label} htmlFor="j-first">First name</label><input id="j-first" style={field} autoComplete="given-name" required maxLength={80} value={form.firstName} onChange={set("firstName")} /></div>
                  <div><label style={label} htmlFor="j-last">Last name</label><input id="j-last" style={field} autoComplete="family-name" required maxLength={80} value={form.lastName} onChange={set("lastName")} /></div>
                </div>
                <label style={label} htmlFor="j-email">Email address</label>
                <input id="j-email" type="email" style={field} autoComplete="email" required maxLength={200} value={form.email} onChange={set("email")} />
                <label style={label} htmlFor="j-country">Country</label>
                <select id="j-country" style={field} required value={form.country} onChange={set("country")}>
                  <option value="">Select your country</option>
                  {COUNTRIES_US_FIRST.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <label style={label} htmlFor="j-cat">Which describes you best?</label>
                <select id="j-cat" style={field} required value={form.category} onChange={set("category")}>
                  <option value="">Select a category</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "18px 0 8px", fontSize: 14, lineHeight: 1.5, cursor: "pointer" }}>
                  <input type="checkbox" checked={form.ageConfirmed} onChange={set("ageConfirmed")} style={{ marginTop: 3, accentColor: "#FF6A00", width: 18, height: 18, flexShrink: 0 }} />
                  <span>I am 18 or older.</span>
                </label>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "0 0 16px", fontSize: 14, lineHeight: 1.5, cursor: "pointer" }}>
                  <input type="checkbox" checked={form.consent} onChange={set("consent")} style={{ marginTop: 3, accentColor: "#FF6A00", width: 18, height: 18, flexShrink: 0 }} />
                  <span>I agree to receive Ampex World Records recruitment, promotional and challenge emails. I can unsubscribe at any time. See our <Link to="/privacy" style={{ color: "#FF6A00" }}>Privacy Policy</Link>.</span>
                </label>
                <Captcha ref={captchaRef} onToken={setCaptchaToken} />
                {state.error && <div role="alert" style={{ color: "#f87171", fontWeight: 700, fontSize: 13, marginTop: 10 }}>{state.error}</div>}
                <button type="submit" disabled={state.busy} style={{ width: "100%", marginTop: 16, padding: 15, background: "#FF6A00", color: "white", border: "none", borderRadius: 100, fontWeight: 900, fontSize: 16, cursor: state.busy ? "wait" : "pointer", textTransform: "uppercase", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  {state.busy && <Loader2 size={16} className="animate-spin" />} {state.busy ? "Joining…" : "Join the list"}
                </button>
                <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, marginTop: 10, textAlign: "center" }}>We'll email you a link to confirm your address. Check your Junk, Spam or Promotions folder if you don't see it.</div>
              </form>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
