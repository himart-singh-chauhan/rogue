// Admin → Payments: shows whether card payments run on Stripe LIVE (real money) or TEST (sandbox), whether the
// webhook signing secret is set, and whether Mux live streaming is connected, so each setup step can be checked
// without anyone opening the keys.
import { useEffect, useState } from "react";
import { CreditCard, Radio } from "lucide-react";
import { useAdminApi } from "./adminUi";

const LOOK = {
  live: ["LIVE: real card payments", "#22c55e"],
  test: ["TEST mode: sandbox, no real money", "#F59E0B"],
  off: ["OFF: card payments are not connected", "#ef4444"],
};

const box = (color) => ({ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", border: `1px solid ${color}55`, background: `${color}12`, borderRadius: 14, padding: "12px 16px" });

function MuxLine({ m }) {
  const ok = m.enabled && m.signedPlayback && m.webhook;
  const color = !m.enabled ? "#ef4444" : ok ? "#22c55e" : "#F59E0B";
  const missing = [
    !m.enabled && "access token",
    !m.signedPlayback && "signing key (paid streams stay locked)",
    !m.webhook && "webhook secret (LIVE badge and replays will not update)",
  ].filter(Boolean);
  return (
    <div data-testid="mux-status" style={box(color)}>
      <Radio size={18} color={color} />
      <span style={{ color: "white", fontWeight: 800 }}>Mux live streaming: <span style={{ color }}>{!m.enabled ? "NOT CONNECTED" : ok ? "CONNECTED" : "PARTLY SET UP"}</span></span>
      <span style={{ color: missing.length ? color : "#aaa", fontSize: 13 }}>
        {missing.length ? `Missing: ${missing.join(", ")}` : "Token, signing key and webhook all set"}
      </span>
    </div>
  );
}

export default function StripeStatus() {
  const api = useAdminApi();
  const [cfg, setCfg] = useState(null);
  useEffect(() => { api("/payments/config").then((r) => setCfg(r || null)).catch(() => setCfg(null)); }, [api]);
  const s = cfg?.stripe;
  if (!s) return null;
  const [text, color] = LOOK[s.mode] || LOOK.off;
  return (
    <div style={{ display: "grid", gap: 10, marginBottom: 28 }}>
      <div data-testid="stripe-status" style={box(color)}>
        <CreditCard size={18} color={color} />
        <span style={{ color: "white", fontWeight: 800 }}>Stripe: <span style={{ color }}>{text}</span></span>
        <span style={{ color: s.webhook ? "#aaa" : "#ef4444", fontSize: 13 }}>
          {s.webhook ? "Webhook connected (payments and refunds update here automatically)" : "Webhook secret missing: payments will not update here"}
        </span>
        {s.account?.id && (
          <span data-testid="stripe-account" style={{ color: "#aaa", fontSize: 13, flexBasis: "100%", overflowWrap: "anywhere" }}>
            Payments go to the Stripe account <strong style={{ color: "white" }}>{s.account.name || "(no name)"}</strong> ({s.account.id})
          </span>
        )}
      </div>
      {cfg.mux && <MuxLine m={cfg.mux} />}
    </div>
  );
}
