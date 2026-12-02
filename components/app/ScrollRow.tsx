"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A horizontally scrolling row (tabs, chips). Fades the edge that has more content and
 * scrolls the active item (aria-selected / aria-current / aria-pressed) into view.
 */
export function ScrollRow({ children, className = "", label, role, as: Tag = "div" }: { children: ReactNode; className?: string; label?: string; role?: string; as?: "div" | "nav" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    const active = el.querySelector<HTMLElement>('[aria-selected="true"],[aria-current="page"],[aria-current="true"],[aria-pressed="true"]');
    if (active && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, active.offsetLeft - el.clientWidth / 2 + active.offsetWidth / 2);
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { el.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [children]);
  const mask = edges.left && edges.right ? "linear-gradient(to right, transparent, black 28px, black calc(100% - 28px), transparent)"
    : edges.right ? "linear-gradient(to right, black calc(100% - 28px), transparent)"
    : edges.left ? "linear-gradient(to right, transparent, black 28px)" : undefined;
  return (
    <Tag ref={ref as never} role={role} aria-label={label} className={`flex ${/\bgap-/.test(className) ? "" : "gap-1"} overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}>
      {children}
    </Tag>
  );
}
