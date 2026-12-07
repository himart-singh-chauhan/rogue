// Admin → Payments: shows whether card payments run on Stripe LIVE (real money) or TEST (sandbox), and whether the
// webhook signing secret is set, so the switch to live can be checked without anyone opening the keys.
import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { useAdminApi } from "./adminUi";

const LOOK = {
  live: ["LIVE: real card payments", "#22c55e"],
  test: ["TEST mode: sandbox, no real money", "#F59E0B"],
  off: ["OFF: card payments are not connected", "#ef4444"],
};

export default function StripeStatus() {
  const api = useAdminApi();
  const [s, setS] = useState(null);
  useEffect(() => { api("/payments/config").then((r) => setS(r?.stripe || null)).catch(() => setS(null)); }, [api]);
  if (!s) return null;
  const [text, color] = LOOK[s.mode] || LOOK.off;
  return (
    <div data-testid="stripe-status" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", border: `1px solid ${color}55`, background: `${color}12`, borderRadius: 14, padding: "12px 16px", marginBottom: 28 }}>
      <CreditCard size={18} color={color} />
      <span style={{ color: "white", fontWeight: 800 }}>Stripe: <span style={{ color }}>{text}</span></span>
      <span style={{ color: s.webhook ? "#aaa" : "#ef4444", fontSize: 13 }}>
        {s.webhook ? "Webhook connected (payments and refunds update here automatically)" : "Webhook secret missing: payments will not update here"}
      </span>
    </div>
  );
}
