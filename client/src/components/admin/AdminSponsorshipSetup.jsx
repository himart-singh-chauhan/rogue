// Admin → Sponsors & Ads → Sponsorship setup: everything the "Become a Sponsor" page (/advertise) charges.
//   Formats (one-time fees), rotation packages (rotations per day + price multiplier), placements (Basic weekly price,
//   where the ad shows, how many sponsors can run there at once = inventory, on/off), banner seconds, campaign
//   lengths and the tax rate. Placement price = Basic weekly price × package multiplier × days ÷ 7.
import { useEffect, useState } from "react";
import { Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { ui, useAdminApi, Notice } from "./adminUi";

const SPOT_LABEL = {
  homepage_top_banner: "Homepage top banner", homepage: "Homepage general spot", homepage_sidebar: "Homepage sidebar", featured: "Homepage featured",
  records: "Explore Records", record_page: "Each record page", rankings: "Rankings", challenges: "Challenge page", profiles: "Member profiles",
  shop: "Shop", livestream: "Live stream banner", video_overlay: "Over the video players", footer_sponsor: "Footer logo", live_event: "Live Events page", video_preroll: "Video ad before videos",
};
const cell = { ...ui.input, padding: "7px 9px", fontSize: 13 };

export default function AdminSponsorshipSetup() {
  const api = useAdminApi();
  const [c, setC] = useState(null);
  const [openSetup, setOpenSetup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => { api("/admin/sponsorship/config").then(setC).catch((e) => setNotice({ type: "error", text: e.message })); }, [api]);

  const setRow = (group, i, patch) => setC((x) => ({ ...x, [group]: x[group].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const addRow = (group, row) => setC((x) => ({ ...x, [group]: [...x[group], row] }));
  const delRow = (group, i) => setC((x) => ({ ...x, [group]: x[group].filter((_, j) => j !== i) }));
  const save = async () => {
    setSaving(true);
    try { const r = await api("/admin/sponsorship/config", "PUT", c); setC(r); setNotice({ type: "success", text: r.message }); }
    catch (e) { setNotice({ type: "error", text: e.message }); } finally { setSaving(false); }
  };

  if (!c) return notice ? <Notice type={notice.type}>{notice.text}</Notice> : null;
  const onOff = (group, r, i) => <label style={{ display: "flex", gap: 6, alignItems: "center", color: "#aaa", fontSize: 12, whiteSpace: "nowrap" }}><input type="checkbox" checked={r.enabled} onChange={(e) => setRow(group, i, { enabled: e.target.checked })} /> Offer</label>;
  return (
    <div style={{ ...ui.card, marginBottom: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ ...ui.h3, marginBottom: 4 }}>Sponsorship setup (prices, packages, placements, tax)</h3>
          <p style={{ ...ui.muted, margin: 0 }}>What sponsors are charged on <a href="/advertise" target="_blank" rel="noopener noreferrer" style={{ color: "#FF5500" }}>ampexworldrecords.com/advertise</a>. Placement price = Basic weekly price × package multiplier × days ÷ 7, plus format fees once, plus tax.</p>
        </div>
        <button type="button" style={ui.btnGhost} onClick={() => setOpenSetup((v) => !v)}>{openSetup ? <><ChevronUp size={14} /> Hide setup</> : <><ChevronDown size={14} /> Change prices & settings</>}</button>
      </div>
      {notice && <div style={{ marginTop: 12 }}><Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice></div>}
      {openSetup && (
        <div style={{ marginTop: 18, display: "grid", gap: 22 }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label><span style={ui.label}>Tax rate %</span><input type="number" min="0" step="0.01" style={{ ...cell, width: 110 }} value={c.taxRate} onChange={(e) => setC({ ...c, taxRate: e.target.value })} /></label>
            <label><span style={ui.label}>Banner / logo seconds per rotation</span><input type="number" min="1" style={{ ...cell, width: 110 }} value={c.bannerSeconds} onChange={(e) => setC({ ...c, bannerSeconds: e.target.value })} /></label>
            <div><span style={ui.label}>Campaign lengths offered</span><div style={{ display: "flex", gap: 10 }}>{(c.allDurations || []).map((d) => (
              <label key={d.days} style={{ display: "flex", gap: 5, alignItems: "center", color: "white", fontSize: 13 }}><input type="checkbox" checked={c.durations.includes(d.days)} onChange={(e) => setC({ ...c, durations: e.target.checked ? [...c.durations, d.days].sort((a, b) => a - b) : c.durations.filter((x) => x !== d.days) })} /> {d.label}</label>
            ))}</div></div>
            <div style={{ ...ui.muted, fontSize: 12 }}>Videos run 10, 30 or 60 seconds (the sponsor picks).</div>
          </div>

          <div>
            <div style={{ ...ui.label, marginBottom: 8 }}>Rotation packages</div>
            <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
              <thead><tr>{["Package", "Rotations per day", "Price multiplier", "Weekly rotations", ""].map((h) => <th key={h} style={ui.th}>{h}</th>)}</tr></thead>
              <tbody>{c.packages.map((p, i) => (
                <tr key={i}>
                  <td style={ui.td}><input style={cell} value={p.label} onChange={(e) => setRow("packages", i, { label: e.target.value })} /></td>
                  <td style={ui.td}><input type="number" min="1" style={{ ...cell, width: 100 }} value={p.dailyRotations} onChange={(e) => setRow("packages", i, { dailyRotations: e.target.value })} /></td>
                  <td style={ui.td}><input type="number" min="0" step="0.1" style={{ ...cell, width: 100 }} value={p.multiplier} onChange={(e) => setRow("packages", i, { multiplier: e.target.value })} /></td>
                  <td style={{ ...ui.td, color: "#aaa" }}>{(Number(p.dailyRotations) * 7 || 0).toLocaleString()}</td>
                  <td style={ui.td}><div style={{ display: "flex", gap: 8, alignItems: "center" }}>{onOff("packages", p, i)}<button type="button" style={ui.iconBtn} title="Remove" onClick={() => delRow("packages", i)}><Trash2 size={13} /></button></div></td>
                </tr>
              ))}</tbody>
            </table></div>
            <button type="button" style={{ ...ui.btnGhost, marginTop: 8 }} onClick={() => addRow("packages", { label: "New package", dailyRotations: 50, multiplier: 1.2, enabled: true })}><Plus size={14} /> Add package</button>
          </div>

          <div>
            <div style={{ ...ui.label, marginBottom: 8 }}>Advertisement formats (one-time fee)</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 8 }}>
              {c.formats.map((f, i) => (
                <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input style={{ ...cell, flex: 1 }} value={f.label} onChange={(e) => setRow("formats", i, { label: e.target.value })} />
                  <span style={{ color: "#888" }}>$</span><input type="number" min="0" step="0.01" style={{ ...cell, width: 90 }} value={f.price} onChange={(e) => setRow("formats", i, { price: e.target.value })} />
                  {onOff("formats", f, i)}
                  <button type="button" style={ui.iconBtn} title="Remove" onClick={() => delRow("formats", i)}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
            <button type="button" style={{ ...ui.btnGhost, marginTop: 8 }} onClick={() => addRow("formats", { label: "New format", price: 50, enabled: true })}><Plus size={14} /> Add format</button>
          </div>

          <div>
            <div style={{ ...ui.label, marginBottom: 8 }}>Placements (banner &amp; video) · price is Basic per week · "Max at once" stops overbooking</div>
            <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
              <thead><tr>{["Type", "Placement name", "Basic $ / week", "Shows on the site at", "Max at once", ""].map((h) => <th key={h} style={ui.th}>{h}</th>)}</tr></thead>
              <tbody>{c.placements.map((p, i) => (
                <tr key={i}>
                  <td style={ui.td}><select style={cell} value={p.type} onChange={(e) => setRow("placements", i, { type: e.target.value })}><option value="banner">Banner / logo</option><option value="video">Video</option></select></td>
                  <td style={ui.td}><input style={{ ...cell, minWidth: 200 }} value={p.label} onChange={(e) => setRow("placements", i, { label: e.target.value })} /></td>
                  <td style={ui.td}><input type="number" min="0" step="0.01" style={{ ...cell, width: 100 }} value={p.price} onChange={(e) => setRow("placements", i, { price: e.target.value })} /></td>
                  <td style={ui.td}><select style={cell} value={p.spot} onChange={(e) => setRow("placements", i, { spot: e.target.value })}>{(c.spots || []).map((s) => <option key={s} value={s}>{SPOT_LABEL[s] || s}</option>)}</select></td>
                  <td style={ui.td}><input type="number" min="1" style={{ ...cell, width: 80 }} value={p.maxActive} onChange={(e) => setRow("placements", i, { maxActive: e.target.value })} /></td>
                  <td style={ui.td}><div style={{ display: "flex", gap: 8, alignItems: "center" }}>{onOff("placements", p, i)}<button type="button" style={ui.iconBtn} title="Remove" onClick={() => delRow("placements", i)}><Trash2 size={13} /></button></div></td>
                </tr>
              ))}</tbody>
            </table></div>
            <button type="button" style={{ ...ui.btnGhost, marginTop: 8 }} onClick={() => addRow("placements", { type: "banner", label: "New placement", price: 100, spot: "homepage", maxActive: 3, enabled: true })}><Plus size={14} /> Add placement</button>
          </div>

          <div><button type="button" style={ui.btn} disabled={saving} onClick={save}>{saving ? "Saving…" : "Save sponsorship setup"}</button></div>
        </div>
      )}
    </div>
  );
}
