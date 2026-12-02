// Admin → Sponsors & Ads → Sponsorship orders (from the "Become a Sponsor" page). Paid orders wait for review:
// Approve puts the ads live for the booked dates (as sponsors in the chosen placements, rotating by package);
// Reject refunds the payment in full and emails the sponsor. Shows active / scheduled / expired orders and the
// scheduled vs delivered rotations (impressions counted on the site) and clicks.
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";
import { ui, useAdminApi, Notice, Empty } from "./adminUi";

const PHASE = {
  paid: ["Waiting for review", "#F59E0B"], active: ["Live", "#22c55e"], scheduled: ["Scheduled", "#3b82f6"], expired: ["Finished", "#888"],
  rejected: ["Rejected (refunded)", "#ef4444"], refunded: ["Refunded", "#ef4444"], pending_payment: ["Not paid yet", "#666"], cancelled: ["Payment not finished", "#666"],
};
const FILTERS = [["review", "Waiting for review"], ["live", "Live & scheduled"], ["expired", "Finished"], ["rejected", "Rejected"], ["unpaid", "Not paid"], ["all", "All"]];
const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;

export default function AdminSponsorshipOrders() {
  const api = useAdminApi();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("review");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const load = useCallback(() => api("/admin/sponsorship/applications").then((r) => setRows(Array.isArray(r) ? r : [])).catch((e) => { setRows([]); setNotice({ type: "error", text: e.message }); }), [api]);
  useEffect(() => { load(); }, [load]);

  const shown = (rows || []).filter((a) => filter === "all" ? true
    : filter === "review" ? a.phase === "paid"
    : filter === "live" ? ["active", "scheduled"].includes(a.phase)
    : filter === "expired" ? a.phase === "expired"
    : filter === "rejected" ? ["rejected", "refunded"].includes(a.phase)
    : ["pending_payment", "cancelled"].includes(a.phase));
  const waiting = (rows || []).filter((a) => a.phase === "paid").length;

  const act = async (a, kind) => {
    if (kind === "reject" && reason.trim().length < 3) { setNotice({ type: "error", text: "Write a short reason for the sponsor first." }); return; }
    if (kind === "reject" && !window.confirm(`Reject ${a.company}'s order${a.status === "paid" ? ` and refund ${money(a.total)}` : ""}?`)) return;
    setBusy(a.id);
    try {
      const r = await api(`/admin/sponsorship/applications/${a.id}/${kind}`, "PUT", kind === "reject" ? { reason } : {});
      setNotice({ type: "success", text: r.message }); setReason(""); load();
    } catch (e) { setNotice({ type: "error", text: e.message }); } finally { setBusy(null); }
  };

  return (
    <div id="applications" style={{ ...ui.card, marginBottom: 24, scrollMarginTop: 100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <h3 style={{ ...ui.h3, marginBottom: 4 }}>Sponsorship orders {waiting > 0 && <span style={{ fontSize: 12, background: "#F59E0B", color: "#111", borderRadius: 100, padding: "2px 9px", marginLeft: 6 }}>{waiting} to review</span>}</h3>
          <p style={{ ...ui.muted, margin: 0 }}>Orders paid on the Become a Sponsor page. Approve to put the ads live for the booked dates; reject to refund in full.</p>
        </div>
        <button type="button" style={ui.btnGhost} onClick={() => setCollapsed((v) => !v)}>{collapsed ? <><ChevronDown size={14} /> Show</> : <><ChevronUp size={14} /> Hide</>}</button>
      </div>
      {notice && <div style={{ marginTop: 12 }}><Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice></div>}
      {!collapsed && (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "14px 0" }}>
            {FILTERS.map(([k, l]) => <button key={k} type="button" onClick={() => setFilter(k)} style={{ ...ui.btnGhost, padding: "6px 12px", fontSize: 12, borderColor: filter === k ? "#FF5500" : undefined }}>{l}</button>)}
          </div>
          {!rows ? <div style={ui.muted}>Loading…</div> : shown.length === 0 ? <Empty>No orders here.</Empty> : (
            <div style={{ display: "grid", gap: 10 }}>
              {shown.map((a) => {
                const [label, color] = PHASE[a.phase] || PHASE.pending_payment;
                const isOpen = openId === a.id;
                return (
                  <div key={a.id} style={{ border: `1px solid ${isOpen ? "#FF5500" : "rgba(255,255,255,0.08)"}`, borderRadius: 12, padding: 14 }}>
                    <button type="button" onClick={() => setOpenId(isOpen ? null : a.id)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", width: "100%", flexWrap: "wrap" }}>
                      <span style={{ flex: "1 1 240px", minWidth: 0 }}>
                        <strong style={{ color: "white" }}>{a.company}</strong> <span style={{ color: "#888", fontSize: 12 }}>{a.email}</span>
                        <span style={{ display: "block", color: "#aaa", fontSize: 12 }}>{(a.placements || []).map((l) => l.label).join(" · ")}</span>
                      </span>
                      <span style={{ color: "white", fontWeight: 900 }}>{money(a.total)}</span>
                      <span style={{ fontSize: 11, fontWeight: 900, color }}>{label}</span>
                      <span style={{ color: "#777", fontSize: 12 }}>{a.start_date} → {a.end_date}</span>
                    </button>
                    {isOpen && (
                      <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8, fontSize: 13, color: "#ccc" }}>
                          <div>Contact: <strong style={{ color: "white" }}>{a.contact_name || "—"}</strong></div>
                          <div>Phone: {a.phone || "—"}</div>
                          <div>Website: {a.website ? <a href={/^https?:/.test(a.website) ? a.website : `https://${a.website}`} target="_blank" rel="noopener noreferrer" style={{ color: "#FF5500" }}>{a.website}</a> : "—"}</div>
                          <div>Clicks go to: {a.destination_url ? <a href={a.destination_url} target="_blank" rel="noopener noreferrer" style={{ color: "#FF5500" }}>{a.destination_url}</a> : "their website"}</div>
                          <div>Preferred time: {a.preferred_time || "—"} {a.time_zone || ""}</div>
                          {["active", "scheduled", "expired"].includes(a.phase) && <div>Rotations: <strong style={{ color: "white" }}>{Number(a.deliveredRotations).toLocaleString()}</strong> shown of {Number(a.scheduledRotations).toLocaleString()} scheduled · {a.clicks} clicks</div>}
                        </div>
                        <table style={{ width: "100%", borderCollapse: "collapse" }}>
                          <thead><tr>{["Item", "Package", "Dates", "Rotations", "Seconds", "Price"].map((h) => <th key={h} style={ui.th}>{h}</th>)}</tr></thead>
                          <tbody>
                            {(a.placements || []).map((l, i) => <tr key={i}><td style={ui.td}>{l.label}</td><td style={ui.td}>{l.packageLabel}</td><td style={ui.td}>{l.startDate} → {l.endDate}</td><td style={ui.td}>{Number(l.rotations).toLocaleString()} ({l.dailyRotations}/day)</td><td style={ui.td}>{l.seconds}</td><td style={ui.td}>{money(l.price)}</td></tr>)}
                            {(a.formats || []).map((f, i) => <tr key={`f${i}`}><td style={ui.td}>{f.label}</td><td style={ui.td} colSpan={4}>format fee (once)</td><td style={ui.td}>{money(f.price)}</td></tr>)}
                            <tr><td style={ui.td} colSpan={5}>Subtotal · tax ({Number(a.tax_rate)}%)</td><td style={ui.td}>{money(a.subtotal)} · {money(a.tax)}</td></tr>
                            <tr><td style={{ ...ui.td, fontWeight: 900, color: "white" }} colSpan={5}>Total paid</td><td style={{ ...ui.td, fontWeight: 900, color: "white" }}>{money(a.total)}</td></tr>
                          </tbody>
                        </table>
                        <div>
                          <div style={ui.label}>Their material</div>
                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            {(a.files || []).map((f, i) => (
                              <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" style={{ width: 180, textDecoration: "none", color: "white", background: "#0b0b0b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, overflow: "hidden" }}>
                                {f.type === "image" ? <img src={f.url} alt={f.name} style={{ width: "100%", height: 100, objectFit: "cover", display: "block" }} /> : <div style={{ height: 100, display: "flex", alignItems: "center", justifyContent: "center", color: "#FF5500", fontWeight: 900 }}>VIDEO</div>}
                                <div style={{ padding: "6px 8px", fontSize: 12, display: "flex", gap: 6, alignItems: "center" }}><ExternalLink size={12} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span></div>
                              </a>
                            ))}
                          </div>
                          {a.instructions && <div style={{ marginTop: 10, whiteSpace: "pre-wrap", color: "#ccc", fontSize: 13 }}><strong style={{ color: "white" }}>Instructions:</strong> {a.instructions}</div>}
                        </div>
                        {a.admin_note && <div style={{ color: "#aaa", fontSize: 13 }}>Note: {a.admin_note}</div>}
                        {["paid", "pending_payment"].includes(a.status) && (
                          <div style={{ display: "grid", gap: 8 }}>
                            {a.status === "paid" && <button type="button" style={{ ...ui.btn, justifySelf: "start", background: "#16a34a" }} disabled={busy === a.id} onClick={() => act(a, "approve")}><CheckCircle2 size={15} /> {busy === a.id ? "Working…" : "Approve & put the ads live"}</button>}
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <input style={{ ...ui.input, flex: "1 1 280px" }} placeholder="Reason for the sponsor (if rejecting)" value={reason} onChange={(e) => setReason(e.target.value)} />
                              <button type="button" style={ui.btnDanger} disabled={busy === a.id} onClick={() => act(a, "reject")}><XCircle size={15} /> {a.status === "paid" ? "Reject & refund" : "Reject"}</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
