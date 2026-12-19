import { useEffect, useState } from "react";

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("store-theme") === "dark" ? "dark" : "light"; }
    catch { return "light"; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("store-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);
  return <button type="button" className="theme-toggle" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
    onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
    <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
  </button>;
}
