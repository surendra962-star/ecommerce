"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { collections } from "@/modules/catalog/data";

export function CatalogueFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  function updateParam(name: string, value: string, checked = true) {
    const params = new URLSearchParams(searchParams.toString());
    if (name === "category") {
      params.delete("category");
      const categories = searchParams.getAll("category").filter((item) => item !== value);
      if (checked) categories.push(value);
      categories.forEach((category) => params.append("category", category));
    } else if (value) {
      params.set(name, value);
    } else {
      params.delete(name);
    }
    params.delete("page");
    router.replace(`/search?${params.toString()}`, { scroll: false });
  }

  const controls = (
    <div className="space-y-7">
      <fieldset>
        <legend className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em]">Collection</legend>
        <div className="space-y-3">
          {collections.map((collection) => (
            <label key={collection.slug} className="flex min-h-8 items-center gap-3 text-sm">
              <input
                type="checkbox"
                name="category"
                value={collection.slug}
                defaultChecked={searchParams.getAll("category").includes(collection.slug)}
                onChange={(event) => updateParam("category", collection.slug, event.target.checked)}
                className="h-4 w-4 accent-[var(--olive)]"
              />
              {collection.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em]">Availability</legend>
        <label className="flex min-h-8 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={searchParams.get("availability") === "in-stock"}
            onChange={(event) => updateParam("availability", event.target.checked ? "in-stock" : "")}
            className="h-4 w-4 accent-[var(--olive)]"
          />
          In stock
        </label>
      </fieldset>

      <fieldset>
        <legend className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em]">Price in ₹</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-[var(--muted)]">
            Minimum
            <input
              type="number"
              min="0"
              name="min"
              defaultValue={searchParams.get("min") ?? ""}
              onBlur={(event) => updateParam("min", event.target.value)}
              className="mt-2 h-11 w-full border border-[var(--line)] bg-transparent px-3"
            />
          </label>
          <label className="text-xs text-[var(--muted)]">
            Maximum
            <input
              type="number"
              min="0"
              name="max"
              defaultValue={searchParams.get("max") ?? ""}
              onBlur={(event) => updateParam("max", event.target.value)}
              className="mt-2 h-11 w-full border border-[var(--line)] bg-transparent px-3"
            />
          </label>
        </div>
      </fieldset>

      <label className="block text-[11px] font-bold uppercase tracking-[0.16em]">
        Material
        <input
          type="search"
          name="material"
          defaultValue={searchParams.get("material") ?? ""}
          onBlur={(event) => updateParam("material", event.target.value)}
          placeholder="e.g. linen"
          className="mt-3 h-11 w-full border border-[var(--line)] bg-transparent px-3 text-sm normal-case tracking-normal"
        />
      </label>

      {searchParams.size > 0 && (
        <button type="button" className="text-link" onClick={() => router.replace("/search", { scroll: false })}>
          Clear all filters
        </button>
      )}
    </div>
  );

  return (
    <>
      <button type="button" className="button button-secondary mb-6 w-full lg:hidden" onClick={() => setOpen(true)} aria-expanded={open}>
        <span>Filters</span>
        <span aria-hidden="true">＋</span>
      </button>

      <aside className="hidden lg:block" aria-label="Catalogue filters">{controls}</aside>

      {open && (
        <div className="fixed inset-0 z-50 bg-[var(--background)] lg:hidden" role="dialog" aria-modal="true" aria-label="Catalogue filters">
          <div className="flex h-[76px] items-center justify-between border-b border-[var(--line)] px-5">
            <p className="font-serif text-3xl">Filters</p>
            <button type="button" className="min-h-11 min-w-11 text-2xl" aria-label="Close filters" onClick={() => setOpen(false)}>×</button>
          </div>
          <div className="h-[calc(100%-152px)] overflow-y-auto p-5">{controls}</div>
          <button type="button" className="button button-primary absolute bottom-0 h-[76px] w-full" onClick={() => setOpen(false)}>
            <span>View results</span><span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </>
  );
}
