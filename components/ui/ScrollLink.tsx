"use client";

import type { ReactNode, MouseEvent } from "react";
import { scrollToId } from "@/lib/scroll";

type Props = {
  to: string;
  children: ReactNode;
  className?: string;
  onNavigate?: () => void;
  /** Wait for the next frames before scrolling (e.g. after closing the mobile menu). */
  deferred?: boolean;
  "aria-label"?: string;
  "aria-current"?: "true" | undefined;
  /** Landing page to fall back to when the section is not on this page ("/", "/ru", "/az"). */
  home?: string;
};

/**
 * Link to a section on the home page. Scrolls smoothly when the section exists;
 * on other pages (e.g. /privacy) it falls back to a normal link to "/#id".
 */
export function ScrollLink({ to, children, className, onNavigate, deferred, home = "/", ...aria }: Props) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (!document.getElementById(to)) {
      e.preventDefault();
      window.location.href = `${home}#${to}`;
      return;
    }
    e.preventDefault();
    onNavigate?.();
    if (deferred) requestAnimationFrame(() => requestAnimationFrame(() => scrollToId(to)));
    else scrollToId(to);
  }
  return (
    <a href={`#${to}`} onClick={onClick} className={className} {...aria}>
      {children}
    </a>
  );
}
