"use client";

import type { ReactNode, MouseEvent } from "react";

export type LegalDoc = "privacy" | "terms";

/**
 * Opens the Privacy Policy / Terms in the in-page modal when one is mounted
 * (home page). Elsewhere it is a normal link to /privacy or /terms.
 */
export function LegalLink({ doc, children, className }: { doc: LegalDoc; children: ReactNode; className?: string }) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const ev = new CustomEvent<LegalDoc>("zerlay:legal", { detail: doc, cancelable: true });
    const notHandled = window.dispatchEvent(ev);
    if (!notHandled) e.preventDefault();
  }
  return (
    <a href={`/${doc}`} onClick={onClick} className={className}>
      {children}
    </a>
  );
}
