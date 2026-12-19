"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { formatPriceMinor } from "@/modules/catalog/validation";

interface ViewedItem {
  id: string;
  name: string;
  slug: string;
  priceMinor: number;
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot(): string {
  return localStorage.getItem("recently_viewed_products") || "[]";
}

function getServerSnapshot(): string {
  return "[]";
}

export function RecentlyViewedProducts() {
  const rawItems = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  let items: ViewedItem[] = [];
  try {
    items = JSON.parse(rawItems) as ViewedItem[];
  } catch {
    items = [];
  }

  if (items.length === 0) return null;

  return (
    <div className="mt-16 pt-12 border-t border-stone-200">
      <h2 className="text-lg font-serif font-medium text-stone-900 mb-6">Recently Viewed</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        {items.slice(0, 4).map((item) => (
          <Link
            key={item.id}
            href={`/products/${item.slug}`}
            className="group block space-y-2 p-3 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-50/50 transition"
          >
            <div className="aspect-square bg-stone-100 rounded-md flex items-center justify-center text-stone-400 group-hover:scale-102 transition duration-200">
              <span className="text-xs uppercase tracking-wider font-mono">View Item</span>
            </div>
            <div>
              <p className="text-sm font-medium text-stone-900 group-hover:text-stone-700 transition">
                {item.name}
              </p>
              <p className="text-xs text-stone-600 mt-0.5">{formatPriceMinor(item.priceMinor, "INR")}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
