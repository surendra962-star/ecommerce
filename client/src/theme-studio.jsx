import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const presets = [
  { name: "Lagoon", colors: ["#CCA8D8", "#8474A1", "#6EC8CA", "#00979B", "#05585C"] },
  { name: "Garden", colors: ["#54C9CC", "#1E4F59", "#7EA00E", "#DCD964", "#213502"] },
  { name: "Pastel", colors: ["#86E3CE", "#D0E6A5", "#F9D094", "#FA8F7B", "#CCA8D8"] },
  { name: "Ocean", colors: ["#001B48", "#02457A", "#008ABE", "#97CADB", "#D0E8EE"] },
  { name: "Sunrise", colors: ["#E25545", "#F78557", "#FAC172", "#80D5C9", "#ADC865"] },
  { name: "Peach", colors: ["#F3CEC7", "#E79796", "#FFC988", "#FFB284", "#C6C09C"] },
];
const labels = ["Primary", "Secondary", "Accent", "Highlight", "Deep"];
const defaultColors = ["#A34A22", "#63351D", "#EDB54F", "#FFF0D3", "#35251B"];
const properties = ["--palette-primary", "--palette-secondary", "--palette-accent", "--palette-highlight", "--palette-deep"];

function readPalette() {
  try {
    const saved = JSON.parse(localStorage.getItem("store-palette") || "null");
    return Array.isArray(saved) && saved.length === 5 && saved.every((c) => /^#[0-9a-f]{6}$/i.test(c)) ? saved : null;
  } catch { return null; }
}
function contrast(hex) {
  const channels = hex.slice(1).match(/../g).map((v) => {
    const c = parseInt(v, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  return luminance > .179 ? "#17120e" : "#ffffff";
}
function applyPalette(colors) {
  const root = document.documentElement;
  if (!colors) {
    delete root.dataset.palette;
    [...properties, "--palette-on-primary", "--palette-on-secondary", "--palette-on-accent", "--palette-on-deep"].forEach((p) => root.style.removeProperty(p));
    return;
  }
  root.dataset.palette = "custom";
  properties.forEach((p, i) => root.style.setProperty(p, colors[i]));
  ["primary", "secondary", "accent", "deep"].forEach((name, i) => {
    const index = [0, 1, 2, 4][i];
    root.style.setProperty(`--palette-on-${name}`, contrast(colors[index]));
  });
}

export default function ThemeStudio() {
  const committed = useRef(null);
  const dialog = useRef(null);
  const [draft, setDraft] = useState(defaultColors);
  const [isDefault, setIsDefault] = useState(true);
  useEffect(() => {
    committed.current = readPalette();
    applyPalette(committed.current);
    return () => applyPalette(null);
  }, []);
  function open() {
    setDraft(committed.current || defaultColors);
    setIsDefault(!committed.current);
    dialog.current.showModal();
  }
  function preview(colors) {
    setDraft(colors); setIsDefault(false); applyPalette(colors);
  }
  function save() {
    committed.current = isDefault ? null : draft;
    try {
      if (committed.current) localStorage.setItem("store-palette", JSON.stringify(committed.current));
      else localStorage.removeItem("store-palette");
    } catch { /* storage may be unavailable */ }
    dialog.current.close();
  }
  function restoreDefault() {
    setDraft(defaultColors); setIsDefault(true); applyPalette(null);
  }
  return <>
    <button type="button" className="theme-studio-trigger" onClick={open}>Customize colors</button>
    {createPortal(<dialog ref={dialog} className="theme-studio" aria-labelledby="theme-studio-title"
      onClose={() => applyPalette(committed.current)}>
      <div className="studio-heading"><div><p className="eyebrow">Appearance</p><h2 id="theme-studio-title">Color studio</h2></div>
        <button type="button" className="studio-close" aria-label="Close color studio" onClick={() => dialog.current.close()}>×</button>
      </div>
      <p>Choose a palette or create your own. Changes preview immediately.</p>
      <div className="studio-presets">
        {presets.map((preset) => {
          const selected = !isDefault && draft.every((c, i) => c.toUpperCase() === preset.colors[i]);
          return <button type="button" className="studio-preset" key={preset.name} aria-pressed={selected}
            onClick={() => preview(preset.colors)}>
            <span className="studio-swatches">{preset.colors.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
            <strong>{preset.name}</strong>
          </button>;
        })}
      </div>
      <h3>Custom colors</h3>
      <div className="studio-colors">{labels.map((label, index) => <label key={label}>
        <input type="color" value={draft[index]} onChange={(e) => preview(draft.map((c, i) => i === index ? e.target.value.toUpperCase() : c))} />
        <span>{label}<small>{draft[index]}</small></span>
      </label>)}</div>
      <div className="studio-gradient" style={{ background: `linear-gradient(110deg, ${draft.join(", ")})` }} aria-label="Palette gradient preview" />
      <div className="studio-actions">
        <button type="button" className="button button-dark" onClick={save}>Save colors</button>
        <button type="button" className="button button-secondary" onClick={restoreDefault}>Restore default</button>
        <button type="button" className="text-link" onClick={() => dialog.current.close()}>Cancel</button>
      </div>
      <small>Saved on this browser.</small>
    </dialog>, document.body)}
  </>;
}
