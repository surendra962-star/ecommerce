"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot() {
  return localStorage.getItem("cookie_consent_v1");
}

function getServerSnapshot() {
  return "server";
}

export function CookieConsentBanner() {
  const consent = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // If server-side or consent is already saved, don't show the banner
  if (consent === "server" || consent !== null) {
    return null;
  }

  const acceptAll = () => {
    localStorage.setItem(
      "cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: true, marketing: true, timestamp: Date.now() })
    );
    window.dispatchEvent(new Event("storage"));
  };

  const acceptNecessary = () => {
    localStorage.setItem(
      "cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, timestamp: Date.now() })
    );
    window.dispatchEvent(new Event("storage"));
  };

  return (
    <div
      role="region"
      aria-label="Cookie consent banner"
      className="fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-stone-200 p-4 md:p-6 shadow-xl"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-stone-900">Your privacy choices</p>
          <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
            We use essential cookies to maintain your bag and secure checkout. With your consent, we
            and our trusted partners use analytics to enhance catalogue navigation and delivery performance.
            Learn more in our{" "}
            <a href="/privacy" className="underline hover:text-stone-900">
              Privacy Policy
            </a>
            .
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
          <button
            type="button"
            onClick={acceptNecessary}
            className="flex-1 md:flex-initial px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded transition cursor-pointer"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={acceptAll}
            className="flex-1 md:flex-initial px-4 py-2 text-xs font-medium text-white bg-stone-900 hover:bg-stone-800 rounded transition shadow-sm cursor-pointer"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
