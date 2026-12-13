import Link from "next/link";

/** Link tabs that join sibling pages under one menu item (Tasks · Projects, Store sections).
 *  Each tab is a real page, so the browser's back button and shared links keep working. */
export function SectionTabs({ items, current, label, className = "" }: { items: { href: string; label: string }[]; current: string; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={`mb-5 ${className}`}>
      <ul className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-fg/[0.03] p-1 [scrollbar-width:none]">
        {items.map((x) => {
          const on = x.href === current;
          return (
            <li key={x.href} className="shrink-0">
              <Link href={x.href} aria-current={on ? "page" : undefined}
                className={`inline-flex h-9 items-center rounded-full px-4 text-[13.5px] transition-colors ${on ? "bg-violet/15 font-medium text-fg" : "text-muted hover:text-fg"}`}>
                {x.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
