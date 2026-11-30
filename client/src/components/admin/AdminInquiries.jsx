// Admin → Inquiries: every Contact Us message (and advertising request) in one inbox. Open a message, see the
// pictures and files they attached, reply (the reply is emailed to them from AMPEX), or mark / archive / delete it.
// The "Open Inquiries" button in the team email opens this page on that message (?tab=inquiries&id=…).
import { useEffect, useMemo, useState } from "react";
import { Mail, Paperclip, Reply, Archive, Trash2, Inbox, Search, CheckCircle2, ExternalLink } from "lucide-react";
import { ui, useAdminApi, Notice, Empty } from "./adminUi";

const STATUS = { new: ["New", "#FF5500"], read: ["Read", "#888"], replied: ["Replied", "#22c55e"], archived: ["Archived", "#666"] };
const when = (d) => (d ? new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const FILTERS = [["inbox", "Inbox"], ["new", "New"], ["replied", "Replied"], ["archived", "Archived"], ["all", "All"]];

export default function AdminInquiries() {
  const api = useAdminApi();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("inbox");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState(() => { try { return new URLSearchParams(window.location.search).get("id") || null; } catch { return null; } });
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = () => api("/admin/contacts").then((r) => setRows(Array.isArray(r) ? r : [])).catch((e) => { setRows([]); setNotice({ type: "error", text: e.message }); });
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter((m) => (
      filter === "all" ? true : filter === "inbox" ? m.status !== "archived" : m.status === filter
    ) && (!q || [m.name, m.email, m.subject, m.message].some((v) => String(v || "").toLowerCase().includes(q))));
  }, [rows, filter, search]);
  const open = (rows || []).find((m) => m.id === openId) || null;
  const newCount = (rows || []).filter((m) => m.status === "new").length;

  const setStatus = async (m, status, quiet) => {
    try {
      await api(`/admin/contacts/${m.id}`, "PUT", { status });
      setRows((list) => list.map((x) => (x.id === m.id ? { ...x, status } : x)));
    } catch (e) { if (!quiet) setNotice({ type: "error", text: e.message }); }
  };
  const openMessage = (m) => {
    setOpenId(m.id); setReply(""); setNotice(null);
    if (m.status === "new") setStatus(m, "read", true);
    setTimeout(() => document.getElementById("inquiry-open")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const sendReply = async () => {
    if (!open || reply.trim().length < 2) return;
    setBusy(true);
    try {
      const r = await api(`/admin/contacts/${open.id}/reply`, "POST", { message: reply.trim() });
      setRows((list) => list.map((x) => (x.id === open.id ? { ...x, status: "replied", reply: reply.trim(), replied_at: new Date().toISOString() } : x)));
      setReply("");
      setNotice({ type: "success", text: r.message || "Reply sent." });
    } catch (e) { setNotice({ type: "error", text: e.message }); } finally { setBusy(false); }
  };
  const remove = async (m) => {
    if (!window.confirm(`Delete the message from ${m.name}? This cannot be undone.`)) return;
    try { await api(`/admin/contacts/${m.id}`, "DELETE"); setRows((list) => list.filter((x) => x.id !== m.id)); if (openId === m.id) setOpenId(null); }
    catch (e) { setNotice({ type: "error", text: e.message }); }
  };

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={ui.eyebrow}>Contact Us</div>
        <h1 style={{ ...ui.h2, display: "flex", alignItems: "center", gap: 12 }}><Inbox size={28} color="#FF5500" /> Inquiries {newCount > 0 && <span style={{ fontSize: 14, background: "#FF5500", color: "white", borderRadius: 100, padding: "3px 10px" }}>{newCount} new</span>}</h1>
        <p style={ui.sub}>Every message sent through the Contact Us page (and advertising requests). Open one to read it, see what they attached, and reply. Your reply is emailed to them from AMPEX.</p>
      </div>
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      {open && (
        <div id="inquiry-open" style={{ ...ui.card, marginBottom: 20, borderColor: "rgba(255,85,0,0.35)", scrollMarginTop: 100 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#aaa", fontSize: 12, fontWeight: 700 }}>{when(open.created_at)} · {open.subject || "Message"}</div>
              <h3 style={{ ...ui.h3, fontSize: 20, margin: "4px 0" }}>{open.name}</h3>
              <a href={`mailto:${open.email}`} style={{ color: "#FF5500", fontWeight: 800, fontSize: 14 }}>{open.email}</a>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {open.status !== "archived"
                ? <button type="button" style={ui.btnGhost} onClick={() => setStatus(open, "archived")}><Archive size={14} /> Archive</button>
                : <button type="button" style={ui.btnGhost} onClick={() => setStatus(open, "read")}><Inbox size={14} /> Move to inbox</button>}
              <button type="button" style={ui.btnDanger} onClick={() => remove(open)}><Trash2 size={14} /> Delete</button>
              <button type="button" style={ui.btnGhost} onClick={() => setOpenId(null)}>Close</button>
            </div>
          </div>
          <div style={{ whiteSpace: "pre-wrap", color: "#eee", lineHeight: 1.6, background: "#0b0b0b", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: 16, margin: "16px 0" }}>{open.message}</div>
          {open.attachments?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ ...ui.label, display: "flex", alignItems: "center", gap: 6 }}><Paperclip size={12} /> Attached</div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {open.attachments.map((a, i) => (
                  <a key={i} href={a.url || undefined} target="_blank" rel="noopener noreferrer" style={{ display: "block", width: 200, textDecoration: "none", color: "white", background: "#0b0b0b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, overflow: "hidden" }}>
                    {/^image\//.test(a.type || "") && a.url
                      ? <img src={a.url} alt={a.name} style={{ display: "block", width: "100%", height: 130, objectFit: "cover", background: "#111" }} />
                      : <div style={{ height: 130, display: "flex", alignItems: "center", justifyContent: "center", color: "#FF5500", fontWeight: 900 }}>PDF</div>}
                    <div style={{ padding: "8px 10px", fontSize: 12, fontWeight: 800, display: "flex", gap: 6, alignItems: "center" }}><ExternalLink size={12} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span></div>
                  </a>
                ))}
              </div>
            </div>
          )}
          {open.reply && (
            <div style={{ borderLeft: "3px solid #22c55e", padding: "8px 14px", marginBottom: 16, background: "rgba(34,197,94,0.06)", borderRadius: 8 }}>
              <div style={{ color: "#22c55e", fontSize: 12, fontWeight: 900, display: "flex", alignItems: "center", gap: 6 }}><CheckCircle2 size={13} /> You replied {when(open.replied_at)}</div>
              <div style={{ whiteSpace: "pre-wrap", color: "#ccc", marginTop: 6, fontSize: 14 }}>{open.reply}</div>
            </div>
          )}
          <label style={ui.label} htmlFor="inquiry-reply">Reply to {open.name}</label>
          <textarea id="inquiry-reply" style={{ ...ui.input, minHeight: 130, resize: "vertical" }} maxLength={8000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Hi ${String(open.name || "").split(" ")[0] || "there"}, thank you for reaching out…`} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <button type="button" style={ui.btn} disabled={busy || reply.trim().length < 2} onClick={sendReply}><Reply size={14} /> {busy ? "Sending…" : "Send reply by email"}</button>
            <a href={`mailto:${open.email}?subject=${encodeURIComponent(`Re: ${open.subject || "Your message to Ampex World Records"}`)}`} style={{ ...ui.btnGhost, textDecoration: "none" }}><Mail size={14} /> Reply from my email app</a>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} style={{ ...ui.btnGhost, padding: "6px 12px", fontSize: 12, borderColor: filter === k ? "#FF5500" : undefined }}>{l}</button>
        ))}
        <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 360, marginLeft: "auto" }}>
          <Search size={14} color="#777" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
          <input style={{ ...ui.input, paddingLeft: 34 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or message" aria-label="Search inquiries" />
        </div>
      </div>
      {!rows ? <div style={ui.muted}>Loading…</div> : shown.length === 0 ? <Empty>No messages here.</Empty> : (
        <div style={{ display: "grid", gap: 8 }}>
          {shown.map((m) => {
            const [label, color] = STATUS[m.status] || STATUS.new;
            return (
              <button key={m.id} type="button" onClick={() => openMessage(m)}
                style={{ ...ui.card, padding: "14px 16px", textAlign: "left", cursor: "pointer", display: "flex", gap: 14, alignItems: "center", font: "inherit", borderColor: m.id === openId ? "#FF5500" : undefined, background: m.status === "new" ? "#1a1410" : ui.card.background }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: m.status === "new" ? "#FF5500" : "transparent", flexShrink: 0 }} />
                <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                  <span style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                    <strong style={{ color: "white", fontSize: 14 }}>{m.name}</strong>
                    <span style={{ color: "#888", fontSize: 12 }}>{m.email}</span>
                  </span>
                  <span style={{ display: "block", color: "#ddd", fontSize: 13, fontWeight: 700, marginTop: 2 }}>{m.subject || "Message"}{m.attachments?.length ? <Paperclip size={12} style={{ marginLeft: 6, verticalAlign: "middle" }} /> : null}</span>
                  <span style={{ display: "block", color: "#888", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.message}</span>
                </span>
                <span style={{ textAlign: "right", flexShrink: 0 }}>
                  <span style={{ display: "block", fontSize: 11, fontWeight: 900, color }}>{label}</span>
                  <span style={{ display: "block", fontSize: 11, color: "#777", marginTop: 2 }}>{when(m.created_at)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
