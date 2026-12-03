// Admin → Promotions & Recruitment: everyone who joined at ampexworldrecords.com/join. Totals, filters by category /
// country / status, export to CSV (opens in Excel), resend the confirmation email, delete, and a button to email them
// (Admin → Email → "Recruitment list", up to 500 per send).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, Download, Mail, Search, Copy, Trash2, RefreshCw } from "lucide-react";
import { ui, useAdminApi, Notice, Empty } from "./adminUi";
import { useAuth } from "../../context/AuthContext";
import { API_URL } from "../../utils/api";

const STATUS = { confirmed: ["Confirmed", "#22c55e"], unconfirmed: ["Waiting for confirmation", "#F59E0B"], unsubscribed: ["Unsubscribed", "#888"] };
const day = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—");

export default function AdminRecruitment() {
  const api = useAdminApi();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ category: "", country: "", status: "", q: "" });
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();

  const load = useCallback(() => api(`/admin/recruitment${query ? `?${query}` : ""}`).then(setData).catch((e) => { setData({ contacts: [], totals: null, categories: [] }); setNotice({ type: "error", text: e.message }); }), [api, query]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const shareUrl = `${window.location.origin}/join`;
  const copy = async () => { try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } };
  const exportCsv = async () => {
    try {
      const r = await fetch(`${API_URL}/admin/recruitment/export${query ? `?${query}` : ""}`, { headers: { Authorization: `Bearer ${user.token}` } });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Export failed");
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ampex-recruitment-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { setNotice({ type: "error", text: e.message }); }
  };
  const resend = async (c) => { try { const r = await api(`/admin/recruitment/${c.id}/resend`, "POST"); setNotice({ type: "success", text: r.message }); } catch (e) { setNotice({ type: "error", text: e.message }); } };
  const remove = async (c) => {
    if (!window.confirm(`Delete ${c.first_name} ${c.last_name} (${c.email}) from the list?`)) return;
    try { await api(`/admin/recruitment/${c.id}`, "DELETE"); load(); } catch (e) { setNotice({ type: "error", text: e.message }); }
  };

  const t = data?.totals;
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={ui.eyebrow}>Join the Ampex Community · Promotions &amp; Recruitment</div>
        <h1 style={{ ...ui.h2, display: "flex", alignItems: "center", gap: 12 }}><Users size={28} color="#FF5500" /> Community email list</h1>
        <p style={ui.sub}>Everyone who joined the Ampex community for free email updates. Share the link on Facebook, Instagram, TikTok and other platforms; only people who confirm their email (and agreed to emails) are sent anything, and every email has an unsubscribe link.</p>
      </div>
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      <div style={{ ...ui.card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <span style={{ ...ui.muted, fontWeight: 800 }}>Shareable link:</span>
        <code style={{ color: "white", background: "#0b0b0b", padding: "8px 12px", borderRadius: 8, fontSize: 13 }}>{shareUrl}</code>
        <button type="button" style={ui.btnGhost} onClick={copy}><Copy size={14} /> {copied ? "Copied!" : "Copy"}</button>
        <span style={{ ...ui.muted, fontSize: 12 }}>Tip: add <code>?src=facebook</code> or <code>?src=instagram</code> to see where people came from.</span>
      </div>

      {t && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
          {[["Total sign-ups", t.all, "white"], ["Confirmed", t.confirmed, "#22c55e"], ["Waiting for confirmation", t.unconfirmed, "#F59E0B"], ["Unsubscribed", t.unsubscribed, "#888"], ["New this week", t.thisWeek, "#FF5500"]].map(([l, n, c]) => (
            <div key={l} style={{ ...ui.card, padding: 16 }}><div style={{ fontSize: 26, fontWeight: 950, color: c }}>{Number(n || 0).toLocaleString()}</div><div style={ui.muted}>{l}</div></div>
          ))}
        </div>
      )}
      {t && (t.byCategory?.length > 0) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12, marginBottom: 16 }}>
          {[["By category", t.byCategory], ["By country", t.byCountry]].map(([title, rows]) => (
            <div key={title} style={ui.card}>
              <div style={{ ...ui.label, marginBottom: 10 }}>{title}</div>
              {rows.slice(0, 8).map((r) => (
                <div key={r.name} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", borderBottom: "1px solid rgba(255,255,255,0.04)", fontSize: 13 }}>
                  <span style={{ color: "#ddd" }}>{r.name}</span><strong style={{ color: "white" }}>{r.count}</strong>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        <select aria-label="Category" style={{ ...ui.input, width: "auto" }} value={filters.category} onChange={set("category")}>
          <option value="">All categories</option>
          {(data?.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Country" style={{ ...ui.input, width: "auto" }} value={filters.country} onChange={set("country")}>
          <option value="">All countries</option>
          {(t?.byCountry || []).filter((c) => c.name !== "—").map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
        <select aria-label="Status" style={{ ...ui.input, width: "auto" }} value={filters.status} onChange={set("status")}>
          <option value="">Any status</option>
          <option value="confirmed">Confirmed</option>
          <option value="unconfirmed">Waiting for confirmation</option>
          <option value="unsubscribed">Unsubscribed</option>
        </select>
        <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 320 }}>
          <Search size={14} color="#777" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
          <input aria-label="Search" style={{ ...ui.input, paddingLeft: 34 }} placeholder="Search name or email" value={filters.q} onChange={set("q")} />
        </div>
        <div style={{ display: "flex", gap: 8, marginLeft: "auto", flexWrap: "wrap" }}>
          <button type="button" style={ui.btnGhost} onClick={exportCsv}><Download size={14} /> Export CSV (Excel)</button>
          <Link to="/admin?tab=emails&audience=recruitment" style={{ ...ui.btn, textDecoration: "none" }}><Mail size={14} /> Email the list</Link>
        </div>
      </div>

      {!data ? <div style={ui.muted}>Loading…</div> : data.contacts.length === 0 ? <Empty>No sign-ups here yet. Share {shareUrl} to start growing the list.</Empty> : (
        <div style={{ ...ui.card, padding: 0, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
            <thead><tr>{["Name", "Email", "Country", "Category", "Status", "Signed up", "From", ""].map((h) => <th key={h} style={ui.th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.contacts.map((c) => {
                const [label, color] = STATUS[c.status] || STATUS.unconfirmed;
                return (
                  <tr key={c.id}>
                    <td style={ui.td}>{c.first_name} {c.last_name}</td>
                    <td style={ui.td}><a href={`mailto:${c.email}`} style={{ color: "#FF5500" }}>{c.email}</a></td>
                    <td style={ui.td}>{c.country || "—"}</td>
                    <td style={ui.td}>{c.category}</td>
                    <td style={{ ...ui.td, color, fontWeight: 800, fontSize: 12 }}>{label}</td>
                    <td style={ui.td}>{day(c.created_at)}</td>
                    <td style={{ ...ui.td, color: "#888" }}>{c.source || "—"}</td>
                    <td style={{ ...ui.td, whiteSpace: "nowrap" }}>
                      {c.status === "unconfirmed" && <button type="button" title="Send the confirmation email again" style={ui.iconBtn} onClick={() => resend(c)}><RefreshCw size={14} /></button>}{" "}
                      <button type="button" title="Delete" style={{ ...ui.iconBtn, color: "#ef4444" }} onClick={() => remove(c)}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
