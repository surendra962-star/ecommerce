// Optional, browser-only product history. No account information is stored here.
const consentName = "fb_browsing_choice";
const historyName = "fb_recent_products";
const day = 86400;

function readCookie(name) {
  const entry = document.cookie.split("; ").find((part) => part.startsWith(name + "="));
  try { return entry ? decodeURIComponent(entry.slice(name.length + 1)) : ""; }
  catch { return ""; }
}

function writeCookie(name, value, maxAge) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = name + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + maxAge + "; SameSite=Lax" + secure;
}

export function getBrowsingChoice() {
  const choice = readCookie(consentName);
  return choice === "on" || choice === "off" ? choice : "";
}

export function getRecentSlugs() {
  if (getBrowsingChoice() !== "on") return [];
  try {
    const value = JSON.parse(readCookie(historyName) || "[]");
    return Array.isArray(value) ? value.filter((slug) => typeof slug === "string" && /^[a-z0-9-]{1,100}$/.test(slug)).slice(0, 8) : [];
  } catch { return []; }
}

export function setBrowsingChoice(choice) {
  if (choice !== "on" && choice !== "off") return;
  writeCookie(consentName, choice, 365 * day);
  if (choice === "off") writeCookie(historyName, "", 0);
}

export function rememberProduct(slug) {
  if (getBrowsingChoice() !== "on" || !/^[a-z0-9-]{1,100}$/.test(slug)) return;
  const slugs = [slug, ...getRecentSlugs().filter((item) => item !== slug)].slice(0, 8);
  writeCookie(historyName, JSON.stringify(slugs), 14 * day);
}
