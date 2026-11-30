// Admin: pick a category from the real category list (Admin → Categories), subcategories indented under their
// category. An older value that isn't in the list any more stays selectable so editing never loses it.
import { useCategories } from "../../utils/categoryMeta";

export default function CategorySelect({ value, onChange, style, placeholder = "Choose a category…" }) {
  const { tree } = useCategories();
  const options = [];
  const walk = (nodes, depth) => (nodes || []).filter((n) => n.active !== false).forEach((n) => {
    options.push({ name: n.name, label: `${depth ? `${"   ".repeat(depth)}↳ ` : ""}${n.name}` });
    walk(n.children, depth + 1);
  });
  walk(tree, 0);
  const known = options.some((o) => o.name === value);
  return (
    <select value={value || ""} onChange={(e) => onChange(e.target.value)} style={style} aria-label="Category">
      <option value="">{placeholder}</option>
      {value && !known && <option value={value}>{value}</option>}
      {options.map((o, i) => <option key={`${o.name}-${i}`} value={o.name}>{o.label}</option>)}
    </select>
  );
}
