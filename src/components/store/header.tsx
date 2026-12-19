"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const links = [
  { label: "Shop", href: "/shop" },
  { label: "Collections", href: "/collections" },
  { label: "Journal", href: "/journal" },
  { label: "Our Story", href: "/about" },
];

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="m15 15 5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bagCount, setBagCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    async function refreshCount() {
      try {
        const response = await fetch("/api/cart", { cache: "no-store" });
        if (response.ok) {
          const cart = await response.json();
          setBagCount(cart.itemCount ?? 0);
        }
      } catch {
        setBagCount(0);
      }
    }
    refreshCount();
    window.addEventListener("cart:changed", refreshCount);
    return () => window.removeEventListener("cart:changed", refreshCount);
  }, []);

  useEffect(() => {
    async function refreshWishlistCount() {
      try {
        const response = await fetch("/api/wishlist", { cache: "no-store" });
        if (response.ok) {
          const wishlist = await response.json();
          setWishlistCount(wishlist.count ?? 0);
        }
      } catch {
        setWishlistCount(0);
      }
    }
    refreshWishlistCount();
    window.addEventListener("wishlist:changed", refreshWishlistCount);
    return () => window.removeEventListener("wishlist:changed", refreshWishlistCount);
  }, [setWishlistCount]);

  function openSearch() {
    dialogRef.current?.showModal();
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="border-b border-[var(--foreground)] bg-[var(--olive)] px-5 py-2 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--paper)]">
        Thoughtful objects · Carefully dispatched across India
      </div>
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--background)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:h-[88px] lg:px-12">
          <button
            type="button"
            className="flex min-h-11 w-11 items-center justify-center lg:hidden"
            aria-label="Open navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <span className="space-y-[5px]">
              <span className="block h-px w-5 bg-current" />
              <span className="block h-px w-5 bg-current" />
            </span>
          </button>

          <Link href="/" className="font-serif text-[25px] tracking-[-0.035em] lg:text-[29px]" aria-label="Common Goods home">
            Common Goods
          </Link>

          <nav className="hidden items-center gap-8 lg:flex" aria-label="Primary navigation">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-[11px] font-bold uppercase tracking-[0.13em]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <button
              type="button"
              className="flex min-h-11 min-w-11 items-center justify-center"
              aria-label="Search"
              onClick={openSearch}
            >
              <SearchIcon />
            </button>
            <Link className="hidden min-h-11 items-center px-3 text-[11px] font-bold uppercase tracking-[0.13em] sm:flex" href="/account">
              Account
            </Link>
            <Link className="hidden min-h-11 items-center px-2 text-[11px] font-bold uppercase tracking-[0.13em] lg:flex" href="/account/wishlist">
              Saved <span className="ml-1.5">({wishlistCount})</span>
            </Link>
            <Link className="flex min-h-11 items-center px-2 text-[11px] font-bold uppercase tracking-[0.13em]" href="/cart">
              Bag <span className="ml-1.5">({bagCount})</span>
            </Link>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--background)] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="flex h-[76px] items-center justify-between border-b border-[var(--line)] px-5">
            <Link href="/" className="font-serif text-[25px]" onClick={() => setMenuOpen(false)}>
              Common Goods
            </Link>
            <button type="button" className="min-h-11 min-w-11 text-2xl" aria-label="Close navigation" onClick={() => setMenuOpen(false)}>
              ×
            </button>
          </div>
          <nav className="flex flex-col px-5 py-8" aria-label="Mobile navigation">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="border-b border-[var(--line)] py-5 font-serif text-4xl"
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <Link href="/account" className="mt-8 text-[12px] font-bold uppercase tracking-[0.14em]" onClick={() => setMenuOpen(false)}>
              My account
            </Link>
            <Link href="/account/wishlist" className="mt-5 text-[12px] font-bold uppercase tracking-[0.14em]" onClick={() => setMenuOpen(false)}>
              Saved goods ({wishlistCount})
            </Link>
          </nav>
        </div>
      )}

      <dialog ref={dialogRef} className="search-dialog">
        <form action="/search" method="get">
          <button type="button" className="ml-auto flex min-h-11 min-w-11 items-center justify-end text-2xl" aria-label="Close search" onClick={() => dialogRef.current?.close()}>
            ×
          </button>
          <p className="mb-6 font-serif text-4xl">Search Common Goods</p>
          <label className="sr-only" htmlFor="site-search">Search</label>
          <div className="flex border-b border-[var(--foreground)]">
            <input id="site-search" name="q" type="search" placeholder="What are you looking for?" className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none" />
            <button type="submit" className="px-3 text-sm font-bold uppercase tracking-[0.12em]" aria-label="Submit search">
              Search
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
