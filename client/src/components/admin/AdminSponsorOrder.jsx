// Admin → Sponsors & Ads → Arrange order (works like "Arrange shop order"): drag a sponsor up or down, or use the
// arrows. Where several sponsors share a spot, they play in this order (banner, video, banner, video…) and
// then start again from the top. Nothing changes on the site until "Save order".
import { useState } from "react";
import { ArrowUp, ArrowDown, GripVertical, Layers, X, PlayCircle } from "lucide-react";
import { ui, useAdminApi, Notice } from "./adminUi";
import { formatProductImage } from "../../utils/api";

const kindOf = (s) => {
  const hasVideo = !!s.video_url; const hasBanner = !!(s.banner_url || s.logo_url);
  const t = ["banner", "video", "both"].includes(s.content_type) ? s.content_type : hasVideo && hasBanner ? "both" : hasVideo ? "video" : "banner";
  return t === "both" ? "Banner + video" : t === "video" || (!hasBanner && hasVideo) ? "Video" : "Banner";
};

export default function AdminSponsorOrder({ sponsors, placementLabel, onSaved, onClose }) {
  const api = useAdminApi();
  const [list, setList] = useState(sponsors);
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const changed = list.some((s, i) => s.id !== sponsors[i]?.id);

  const move = (from, to) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setList(next);
  };
  // same spot next to each other; inside a spot the current order stays
  const groupBySpot = () => setList(list.map((s, i) => ({ s, i })).sort((a, b) => String(placementLabel(a.s.placement)).localeCompare(String(placementLabel(b.s.placement))) || a.i - b.i).map((x) => x.s));

  const save = async () => {
    setSaving(true);
    try {
      const r = await api("/admin/monetization/sponsors/order", "PUT", { ids: list.map((s) => s.id) });
      setNotice({ type: "success", text: "Sponsor order saved. Each spot now plays its sponsors in this order." });
      onSaved?.(r.sponsors || list);
    } catch (e) {
      setNotice({ type: "error", text: e.message });
    } finally { setSaving(false); }
  };

  const btn = { ...ui.iconBtn, width: 30, height: 30, display: "inline-flex", alignItems: "center", justifyContent: "center" };
  return (
    <div style={{ ...ui.card, marginBottom: 24, borderColor: "rgba(255,85,0,0.35)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <div style={ui.h3}>Arrange sponsor order</div>
          <div style={{ ...ui.muted, marginTop: 4, maxWidth: 640 }}>Drag a sponsor up or down (or use the arrows). Where several sponsors share a spot, they play in this order, for example banner, video, banner, video, and then start again from the top.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={ui.btnGhost} onClick={groupBySpot}><Layers size={14} /> Group by spot</button>
          <button type="button" style={ui.btn} disabled={saving || !changed} onClick={save}>{saving ? "Saving…" : "Save order"}</button>
          <button type="button" style={ui.btnGhost} onClick={onClose}><X size={14} /> Close</button>
        </div>
      </div>
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      {changed && <div style={{ color: "#FF8A3D", fontSize: 12, fontWeight: 800, marginBottom: 8 }}>You have unsaved changes.</div>}
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {list.map((s, i) => {
          const img = s.banner_url || s.logo_url;
          return (
            <li
              key={s.id}
              draggable
              onDragStart={(e) => { setDragIndex(i); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={(e) => { e.preventDefault(); if (overIndex !== i) setOverIndex(i); }}
              onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) move(dragIndex, i); setDragIndex(null); setOverIndex(null); }}
              onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
              style={{
                display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 12, cursor: "grab",
                background: dragIndex === i ? "rgba(255,85,0,0.12)" : "rgba(255,255,255,0.03)",
                border: `1px solid ${overIndex === i && dragIndex !== i ? "#FF5500" : "rgba(255,255,255,0.06)"}`,
                opacity: dragIndex === i ? 0.6 : 1,
              }}
            >
              <GripVertical size={16} color="#666" style={{ flexShrink: 0 }} />
              <span style={{ color: "#777", fontSize: 12, fontWeight: 900, width: 22, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
              {img
                ? <img src={formatProductImage(img)} alt="" loading="lazy" style={{ width: 64, height: 40, borderRadius: 8, objectFit: "cover", flexShrink: 0, background: "#111" }} />
                : <span style={{ width: 64, height: 40, borderRadius: 8, background: "#111", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><PlayCircle size={18} color="#FF5500" /></span>}
              <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                <span style={{ display: "block", color: "white", fontWeight: 800, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.company_name}</span>
                <span style={{ color: "#888", fontSize: 11, fontWeight: 700 }}>{placementLabel(s.placement)} · {kindOf(s)}{s.active_status ? "" : " · inactive"}</span>
              </span>
              <button type="button" style={btn} aria-label={`Move ${s.company_name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
              <button type="button" style={btn} aria-label={`Move ${s.company_name} down`} disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
