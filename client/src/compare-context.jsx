import { createContext, useContext, useMemo, useState } from "react";

const CompareContext = createContext(null);
const storageKey = "friends-bakery-compare";

export function CompareProvider({ children }) {
  const [slugs, setSlugs] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      return Array.isArray(saved) ? [...new Set(saved.filter((slug) => typeof slug === "string"))].slice(0, 4) : [];
    } catch { return []; }
  });
  const [message, setMessage] = useState("");
  const value = useMemo(() => ({
    slugs, message,
    toggle(slug) {
      const exists = slugs.includes(slug);
      if (!exists && slugs.length >= 4) {
        setMessage("Compare up to four products. Remove one to add another.");
        return;
      }
      const next = exists ? slugs.filter((item) => item !== slug) : [...slugs, slug];
      setSlugs(next);
      try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Browser storage may be unavailable. */ }
      setMessage(exists ? "Removed from comparison." : "Added to comparison.");
    },
    clear() {
      setSlugs([]);
      try { sessionStorage.removeItem(storageKey); } catch { /* Browser storage may be unavailable. */ }
      setMessage("Comparison cleared.");
    },
  }), [slugs, message]);
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  return useContext(CompareContext);
}

export function CompareButton({ product }) {
  const { slugs, toggle } = useCompare();
  const selected = slugs.includes(product.slug);
  return <button type="button" className="compare-button" aria-pressed={selected} onClick={() => toggle(product.slug)}>
    {selected ? "✓ In comparison" : "+ Compare"}
  </button>;
}
