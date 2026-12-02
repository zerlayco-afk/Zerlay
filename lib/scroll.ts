/**
 * Smoothly scrolls to a section by id and updates the hash without a page load.
 * If content above the target changes height during the scroll (animations,
 * demos starting), it re-aims once the scroll settles.
 */
export function scrollToId(id: string): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = reduced ? "auto" : "smooth";
  el.scrollIntoView({ behavior, block: "start" });

  try {
    history.replaceState(history.state, "", `#${id}`);
  } catch {
    /* some sandboxes block history changes; scrolling still works */
  }
  if (id !== "home") {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }

  // Re-aim after the scroll settles, unless the user takes over.
  const margin = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  let attempts = 0;
  let cancelled = false;
  let timer = 0;
  const cancel = () => { cancelled = true; cleanup(); };
  const check = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (cancelled) return;
      const top = el.getBoundingClientRect().top;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (Math.abs(top - margin) > 12 && !atBottom && attempts < 4) {
        attempts++;
        el.scrollIntoView({ behavior, block: "start" });
      } else {
        cleanup();
      }
    }, 140);
  };
  const cleanup = () => {
    window.removeEventListener("scroll", check);
    window.removeEventListener("wheel", cancel);
    window.removeEventListener("touchstart", cancel);
    window.removeEventListener("keydown", cancel);
    window.clearTimeout(timer);
  };
  window.addEventListener("scroll", check, { passive: true });
  window.addEventListener("wheel", cancel, { passive: true });
  window.addEventListener("touchstart", cancel, { passive: true });
  window.addEventListener("keydown", cancel);
  check();
  window.setTimeout(cleanup, 4000);
  return true;
}
