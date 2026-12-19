import Link from "next/link";

const sections = [
  ["Overview", "/admin"],
  ["Products", "/admin/products"],
  ["Inventory", "/admin/inventory"],
  ["Orders", "/admin/orders"],
  ["Promotions", "/admin/promotions"],
  ["Content", "/admin/content"],
  ["Support", "/admin/support"],
  ["Exceptions", "/admin/exceptions"],
  ["Notifications", "/admin/notifications"],
];

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="border-b border-[var(--line)] pb-6 lg:border-b-0 lg:border-r lg:pr-6">
          <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--rust)]">Staff console</p>
          <nav aria-label="Admin navigation" className="flex gap-2 overflow-x-auto lg:flex-col">
            {sections.map(([label, href]) => (
              <Link key={href} href={href} className="min-h-11 shrink-0 border-b border-[var(--line)] px-3 py-3 text-xs font-bold uppercase tracking-[0.11em] lg:px-0">
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
