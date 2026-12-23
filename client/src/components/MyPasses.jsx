// Profile → My Passes (and the event page): the member's spectator passes with their QR codes.
// Members can delete a pass from this list (Curtis, Dec 23). That only hides it here: the payment, the order
// and the ticket itself are kept for the records, and admins still see it.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Trash2, Info } from "lucide-react";
import { apiCall } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import TicketPass from "./TicketPass";

const ended = (t) => ["completed", "past", "cancelled"].includes(String(t.event?.status || "").toLowerCase());
const stillValid = (t) => t.status === "active" && !ended(t) && !(t.expiresAt && new Date(t.expiresAt) < new Date());

const btn = { display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 100, padding: "9px 16px", fontSize: 12, fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.04em", cursor: "pointer", fontFamily: "inherit" };

function ConfirmDelete({ ticket, busy, error, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !busy) onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);
  const valid = stillValid(ticket);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="del-pass-title" onClick={() => !busy && onCancel()}
      style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 440, background: "#141414", border: "1px solid rgba(255,106,0,0.35)", borderRadius: 20, padding: 24, color: "white" }}>
        <h3 id="del-pass-title" style={{ fontSize: 20, fontWeight: 950, margin: "0 0 10px", textTransform: "uppercase" }}>Delete this pass?</h3>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>{ticket.event?.title || "Live event"}</div>
        <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
          The pass is removed from My Event Passes. Your payment and transaction history are kept.
        </p>
        {valid && (
          <p style={{ color: "#F59E0B", fontSize: 13, lineHeight: 1.6, margin: "0 0 10px", fontWeight: 700 }}>
            This pass is still valid. After deleting it, its QR code won't be shown here for check-in at the door.
          </p>
        )}
        {error && <p role="alert" style={{ color: "#ef4444", fontSize: 13, fontWeight: 700, margin: "0 0 10px" }}>{error}</p>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" className="mp-btn" disabled={busy} onClick={onCancel} style={{ ...btn, background: "transparent", color: "white", border: "1px solid rgba(255,255,255,0.3)" }}>Cancel</button>
          <button type="button" className="mp-btn" disabled={busy} onClick={onConfirm} data-testid="confirm-delete-pass" style={{ ...btn, background: "#ef4444", color: "white", border: "1px solid #ef4444" }}>{busy ? "Deleting…" : "Confirm Deletion"}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function MyPasses({ eventId = null, title = "My Event Passes", style }) {
  const { user } = useAuth();
  const [tickets, setTickets] = useState(null);
  const [confirm, setConfirm] = useState(null); // the pass being deleted
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!user?.token) return;
    apiCall("/tickets/mine", "GET", null, user.token).then(setTickets).catch(() => setTickets([]));
  }, [user?.token]);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);
  if (!user || !tickets) return null;

  const remove = async () => {
    setBusy(true); setError("");
    try {
      await apiCall(`/tickets/mine/${confirm.id}`, "DELETE", null, user.token);
      setTickets((list) => list.filter((t) => t.id !== confirm.id));
      setNotice("Pass deleted. Your payment record is kept.");
      setConfirm(null);
    } catch (e) {
      setError(e.message || "Could not delete this pass. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const list = eventId ? tickets.filter((t) => t.event?.id === eventId) : tickets;
  if (eventId && !list.length && !confirm) return null;
  // What a pass is for (Curtis asked for this to be clear)
  const about = !eventId && (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", background: "rgba(255,106,0,0.06)", border: "1px solid rgba(255,106,0,0.25)", borderRadius: 16, padding: "14px 16px", color: "rgba(255,255,255,0.8)", fontSize: 13, lineHeight: 1.65 }}>
      <Info size={18} color="#FF6A00" style={{ flexShrink: 0, marginTop: 2 }} />
      <div>
        <strong style={{ color: "white" }}>What your pass is for.</strong> Each spectator pass is for one event and works two ways:
        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
          <li><strong style={{ color: "white" }}>Watching online (pay-per-view):</strong> it unlocks the live stream on the event page, and the replay for 24 hours after the event ends. Just be signed in; there's nothing to scan.</li>
          <li><strong style={{ color: "white" }}>In-person events:</strong> show the QR code at the entrance. Staff scan it with the AMPEX ticket scanner, and each pass can be checked in once.</li>
        </ul>
      </div>
    </div>
  );

  return (
    <section style={{ display: "grid", gap: 14, ...style }}>
      <style>{`.mp-btn:hover:not(:disabled), .mp-btn.mp-on { background: #FF6A00 !important; border-color: #FF6A00 !important; color: #fff !important; } .mp-btn:disabled { opacity: 0.6; cursor: wait; }`}</style>
      {(list.length > 0 || !eventId) && <h3 style={{ fontSize: 18, fontWeight: 950, textTransform: "uppercase", margin: 0, color: "white" }}>{title}</h3>}
      {about}
      {notice && <div role="status" style={{ color: "#22c55e", fontWeight: 800, fontSize: 13 }}>{notice}</div>}
      {list.length === 0 ? (
        !eventId && (
          <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 14 }}>
            You don't have any event passes yet. <Link to="/events" style={{ color: "#FF6A00", fontWeight: 800 }}>See live events</Link>
          </div>
        )
      ) : list.map((t) => (
        <TicketPass key={t.id} ticket={t} memberName={user.name}
          actions={
            <button type="button" className={`mp-btn${confirm?.id === t.id ? " mp-on" : ""}`} data-testid="delete-pass" aria-label={`Delete pass for ${t.event?.title || "this event"}`}
              onClick={() => { setError(""); setConfirm(t); }}
              style={{ ...btn, background: "transparent", color: "#ef4444", border: "1px solid rgba(239,68,68,0.5)" }}>
              <Trash2 size={13} /> Delete
            </button>
          } />
      ))}
      {confirm && <ConfirmDelete ticket={confirm} busy={busy} error={error} onCancel={() => setConfirm(null)} onConfirm={remove} />}
    </section>
  );
}
