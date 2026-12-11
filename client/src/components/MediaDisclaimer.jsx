// Record Media Use Disclaimer (Curtis, Dec 10): shown in full next to an unticked box on every record submission
// form; the record can't be submitted until the member ticks it. The server keeps the agreement with the record.
export const MEDIA_DISCLAIMER = "I have read and understand that any images, sound or audio recordings, videos, or posters I submit with my record may be used by Ampex World Records at a later date for Ampex World Records purposes without requesting additional permission.";

export default function MediaDisclaimer({ checked, onChange, style }) {
  return (
    <div data-testid="media-disclaimer" style={{ background: "rgba(255,106,0,0.04)", border: `1px solid ${checked ? "#4ADE80" : "rgba(255,106,0,0.35)"}`, borderRadius: "16px", padding: "18px 20px", ...style }}>
      <div style={{ fontSize: "11px", fontWeight: 900, color: "#FF6A00", textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: "10px" }}>Record Media Use Disclaimer</div>
      <label style={{ display: "flex", alignItems: "flex-start", gap: "14px", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={!!checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-label="I agree to the Record Media Use Disclaimer"
          style={{ width: "20px", height: "20px", marginTop: "2px", flexShrink: 0, accentColor: "#4ADE80", cursor: "pointer" }}
        />
        <span style={{ fontSize: "13px", fontWeight: 700, lineHeight: 1.55, color: checked ? "white" : "rgba(255,255,255,0.75)" }}>“{MEDIA_DISCLAIMER}”</span>
      </label>
      {!checked && <div style={{ marginTop: "10px", fontSize: "12px", fontWeight: 700, color: "rgba(255,255,255,0.5)" }}>Tick the box to agree. Your record can't be submitted until you do.</div>}
    </div>
  );
}
