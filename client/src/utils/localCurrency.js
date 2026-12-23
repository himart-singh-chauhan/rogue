// Prices in the visitor's own currency (Curtis, Dec 24). Prices are set in US dollars; next to each one the site
// shows roughly what it is in the visitor's currency ("≈ €45.20"). The currency comes from the one they picked
// (footer), else their profile country, else where they are browsing from. Stripe charges in that currency at
// checkout (Adaptive Pricing) and pays it out in US dollars.
import { useEffect, useState } from "react";
import { apiCall } from "./api";

const PICK_KEY = "ampex_currency";
const CACHE_KEY = "ampex_local_currency";
const listeners = new Set();
let current = null; // { currency, rate, currencies, source }
let loading = null;

const readCache = () => { try { const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null"); return c && Date.now() - c.at < 30 * 60e3 ? c.data : null; } catch { return null; } };
const tokenOf = () => { try { return JSON.parse(localStorage.getItem("userInfo") || "null")?.token || null; } catch { return null; } };

const load = (force = false) => {
  if (!force) {
    if (current) return Promise.resolve(current);
    const cached = readCache();
    if (cached) { current = cached; return Promise.resolve(current); }
    if (loading) return loading;
  }
  let picked = "";
  try { picked = localStorage.getItem(PICK_KEY) || ""; } catch { /* storage blocked */ }
  loading = apiCall(`/payments/local-currency${picked ? `?currency=${encodeURIComponent(picked)}` : ""}`, "GET", null, tokenOf())
    .then((d) => {
      current = d && d.currency ? d : { currency: "USD", rate: 1, currencies: ["USD"] };
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: current })); } catch { /* storage blocked */ }
      listeners.forEach((fn) => fn(current));
      return current;
    })
    .catch(() => (current = { currency: "USD", rate: 1, currencies: ["USD"] }))
    .finally(() => { loading = null; });
  return loading;
};

export const chooseCurrency = (code) => {
  try { localStorage.setItem(PICK_KEY, code); sessionStorage.removeItem(CACHE_KEY); } catch { /* storage blocked */ }
  return load(true);
};

export const useLocalCurrency = () => {
  const [state, setState] = useState(current || readCache());
  useEffect(() => {
    listeners.add(setState);
    load().then(setState);
    return () => listeners.delete(setState);
  }, []);
  return state;
};

const ZERO = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF", "HUF", "TWD", "ISK"]);
export const formatMoney = (amount, code) => {
  const c = String(code || "USD").toUpperCase();
  const digits = ZERO.has(c) ? 0 : 2;
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: c, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount); }
  catch { return `${c} ${Number(amount).toFixed(digits)}`; }
};

/** "≈ €45.20" for a US dollar amount, or "" when the visitor's currency is US dollars */
export const localText = (usd, lc) => {
  const n = Number(usd);
  if (!lc || !lc.currency || lc.currency === "USD" || !lc.rate || !Number.isFinite(n) || n <= 0) return "";
  return `≈ ${formatMoney(n * lc.rate, lc.currency)}`;
};
