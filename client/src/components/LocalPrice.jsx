// "≈ €45.20" next to a US dollar price, in the visitor's own currency. Shows nothing for US dollar visitors.
import { useLocalCurrency, localText, chooseCurrency } from "../utils/localCurrency";

export default function LocalPrice({ usd, style, prefix = "", suffix = "", block = false }) {
  const lc = useLocalCurrency();
  const text = localText(usd, lc);
  if (!text) return null;
  const Tag = block ? "div" : "span";
  return (
    <Tag data-testid="local-price" title={`About ${text.slice(2)} in ${lc.currency} at today's rate. Stripe shows the exact amount in your currency at checkout.`}
      style={{ fontSize: "0.8em", fontWeight: 700, opacity: 0.75, whiteSpace: "nowrap", ...(block ? {} : { marginLeft: 6 }), ...style }}>
      {prefix}{text}{suffix}
    </Tag>
  );
}

// Footer: lets anyone pick the currency the "≈" prices are shown in
export function CurrencyPicker({ style }) {
  const lc = useLocalCurrency();
  if (!lc || !(lc.currencies || []).length) return null;
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "rgba(255,255,255,0.6)", ...style }}>
      Show prices in
      <select data-testid="currency-picker" value={lc.currency} onChange={(e) => chooseCurrency(e.target.value)}
        style={{ background: "#111", color: "white", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, padding: "4px 8px", fontSize: 12, fontWeight: 700 }}>
        {lc.currencies.map((c) => <option key={c} value={c}>{c === "USD" ? "USD (US dollar)" : c}</option>)}
      </select>
    </label>
  );
}
