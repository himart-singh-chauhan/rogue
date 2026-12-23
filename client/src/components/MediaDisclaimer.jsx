// Media Consent and Release (Curtis, Dec 23; replaces the Dec 10 Record Media Use Disclaimer). Shown on the record
// submission and record challenge applications, in the look Curtis sent: white card, gold banner, one required box
// that starts unticked. The application can't be sent until it's ticked; the server keeps the wording with the record.
export const MEDIA_DISCLAIMER = "By checking this box and submitting my application, I give Ampex World Records permission to use my name, likeness, image, photographs, voice, audio, video, and other materials I submit or create in connection with my record attempt for Ampex World Records\u2019 advertising, marketing, website, social media, and promotional purposes. Ampex World Records may use these materials without asking me for additional permission or providing additional compensation.";

const GOLD = "linear-gradient(90deg, #8a5a12 0%, #c9952b 18%, #f6dc8a 40%, #d8a23b 60%, #f3d27a 80%, #9c6a18 100%)";
const ORANGE = "#F26B1D";

export default function MediaDisclaimer({ checked, onChange, style }) {
  return (
    <div data-testid="media-disclaimer" className="mcr-card" style={{ position: "relative", background: "#fff", color: "#111", borderRadius: 14, border: `3px solid ${checked ? "#22c55e" : "#111"}`, overflow: "hidden", textAlign: "left", boxShadow: "0 18px 40px rgba(0,0,0,0.35)", ...style }}>
      <style>{`
        .mcr-card .mcr-corner { position: absolute; top: 0; width: 120px; height: 120px; pointer-events: none; }
        .mcr-card .mcr-box:focus-within { outline: 3px solid ${ORANGE}; outline-offset: 2px; }
        @media (max-width: 560px) { .mcr-card .mcr-corner { width: 70px; height: 70px; } .mcr-card .mcr-body { font-size: 14px !important; } .mcr-card .mcr-agree { font-size: 15px !important; } }
      `}</style>
      {/* gold and orange corner ribbons */}
      <svg className="mcr-corner" style={{ left: 0 }} viewBox="0 0 120 120" aria-hidden="true"><path d="M0 0H92L0 92Z" fill="#111" /><path d="M78 0H100L0 100V78Z" fill="url(#mcrGoldL)" /><path d="M104 0H110L0 110V104Z" fill={ORANGE} /><defs><linearGradient id="mcrGoldL" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#9c6a18" /><stop offset="0.5" stopColor="#f6dc8a" /><stop offset="1" stopColor="#c9952b" /></linearGradient></defs></svg>
      <svg className="mcr-corner" style={{ right: 0, transform: "scaleX(-1)" }} viewBox="0 0 120 120" aria-hidden="true"><path d="M0 0H92L0 92Z" fill="#111" /><path d="M78 0H100L0 100V78Z" fill="url(#mcrGoldR)" /><path d="M104 0H110L0 110V104Z" fill={ORANGE} /><defs><linearGradient id="mcrGoldR" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#9c6a18" /><stop offset="0.5" stopColor="#f6dc8a" /><stop offset="1" stopColor="#c9952b" /></linearGradient></defs></svg>

      <div style={{ position: "relative", padding: "22px clamp(16px, 4vw, 34px) 18px" }}>
        {/* AMPEX World Records wordmark */}
        <div aria-hidden="true" style={{ textAlign: "center", lineHeight: 1, marginBottom: 14 }}>
          <div style={{ display: "inline-block", position: "relative", fontSize: "clamp(34px, 6vw, 52px)", fontWeight: 950, fontStyle: "italic", letterSpacing: "-0.02em", color: "#111" }}>
            AMPEX
            <span style={{ position: "absolute", left: "-6%", right: "18%", top: "46%", height: 5, borderRadius: 6, background: GOLD, transform: "rotate(-8deg)" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 6 }}>
            <span style={{ height: 3, width: "clamp(30px, 10vw, 90px)", background: "#999", borderRadius: 2 }} />
            <span style={{ fontSize: "clamp(14px, 2.6vw, 22px)", fontWeight: 900, letterSpacing: "0.08em", color: "#111" }}>WORLD RECORDS</span>
            <span style={{ height: 3, width: "clamp(30px, 10vw, 90px)", background: "#999", borderRadius: 2 }} />
          </div>
        </div>

        {/* gold banner */}
        <div style={{ height: 3, background: "#b8b8b8", margin: "0 4%" }} />
        <div style={{ margin: "6px 0", background: GOLD, clipPath: "polygon(0 0, 100% 0, 96% 100%, 4% 100%)", padding: "10px 6%", textAlign: "center" }}>
          <h3 style={{ margin: 0, color: "#fff", fontSize: "clamp(17px, 3.4vw, 30px)", fontWeight: 950, letterSpacing: "0.02em", textTransform: "uppercase", textShadow: "0 2px 3px rgba(0,0,0,0.45)" }}>Media Consent and Release</h3>
        </div>
        <div style={{ height: 3, background: ORANGE, margin: "0 7%" }} />

        <p className="mcr-body" style={{ margin: "16px 0 18px", fontSize: "clamp(14px, 1.6vw, 17px)", fontWeight: 800, lineHeight: 1.5, color: "#111" }}>{MEDIA_DISCLAIMER}</p>

        {/* the required box */}
        <div className="mcr-box" style={{ padding: 3, borderRadius: 14, background: checked ? "#22c55e" : GOLD }}>
          <label style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer", background: "#fff", borderRadius: 11, border: `2px solid ${checked ? "#16a34a" : ORANGE}`, padding: "12px 16px" }}>
            <input
              type="checkbox"
              required
              checked={!!checked}
              onChange={(e) => onChange(e.target.checked)}
              aria-label="I agree to the Media Consent and Release above"
              style={{ width: 28, height: 28, flexShrink: 0, accentColor: "#16a34a", cursor: "pointer", margin: 0 }}
            />
            <span className="mcr-agree" style={{ fontSize: "clamp(15px, 2vw, 20px)", fontWeight: 900, color: "#111", lineHeight: 1.25 }}>I agree to the Media Consent and Release above.</span>
          </label>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
          <span style={{ flex: 1, height: 2, background: "#c4c4c4" }} />
          <span style={{ fontSize: 12, fontWeight: 800, color: checked ? "#15803d" : "#333", textAlign: "center" }}>
            {checked ? "Thank you. You can submit your application." : "Required: tick the box to submit your application."}
          </span>
          <span style={{ flex: 1, height: 2, background: "#c4c4c4" }} />
        </div>
      </div>
    </div>
  );
}
