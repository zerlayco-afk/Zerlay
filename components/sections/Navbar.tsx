"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X, ArrowRight } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { nav } from "@/lib/site";

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>("home");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the section currently in view
  useEffect(() => {
    const ids = nav.map((n) => n.id);
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id);
        });
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Mobile menu: lock scroll, close on Escape, keep focus inside
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panelRef.current?.querySelector<HTMLElement>("a,button");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
      if (e.key === "Tab" && panelRef.current) {
        const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>("a,button"));
        const [a, b] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled || open ? "border-b border-line bg-ink-950/75 backdrop-blur-xl backdrop-saturate-150" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />

        <nav aria-label="Main" className="hidden min-[900px]:block">
          <ul className="flex items-center gap-1 rounded-full border border-line bg-fg/[0.02] p-1">
            {nav.map((item) => {
              const isActive = active === item.id;
              return (
                <li key={item.id}>
                  <ScrollLink
                    to={item.id}
                    aria-current={isActive ? "true" : undefined}
                    className={`block rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                      isActive ? "bg-fg/[0.08] text-fg" : "text-muted hover:text-fg"
                    }`}
                  >
                    {item.label}
                  </ScrollLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <a href="/pricing" className="hidden h-9 items-center px-3 text-sm text-muted transition hover:text-fg md:inline-flex">Pricing</a>
          <a href="/login" className="hidden h-9 items-center px-3 text-sm text-muted transition hover:text-fg sm:inline-flex">Sign in</a>
          <a href="/signup" className="hidden h-9 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-medium text-ink-950 transition hover:bg-fg/90 sm:inline-flex">
            Start free
          </a>
          <button
            ref={toggleRef}
            type="button"
            className="inline-grid size-10 place-items-center rounded-full border border-line-strong text-fg min-[900px]:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        id="mobile-menu"
        ref={panelRef}
        hidden={!open}
        className="h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-ink-950 px-4 pb-10 pt-4 sm:px-6 min-[900px]:hidden"
      >
        <nav aria-label="Mobile">
          <ul className="flex flex-col">
            {nav.map((item, i) => (
              <li key={item.id} className="border-b border-line" style={{ animation: `bubble-in .45s cubic-bezier(.2,.8,.2,1) ${i * 50}ms both` }}>
                <ScrollLink
                  to={item.id}
                  deferred
                  onNavigate={() => setOpen(false)}
                  className="flex items-center justify-between py-4 text-2xl font-medium tracking-tight text-fg"
                >
                  {item.label}
                  <ArrowRight className="size-5 text-subtle" />
                </ScrollLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-8 grid grid-cols-2 gap-2">
          <a href="/login" className="flex h-12 items-center justify-center rounded-full border border-line-strong text-[15px] font-medium text-fg">Sign in</a>
          <a href="/pricing" className="flex h-12 items-center justify-center rounded-full border border-line-strong text-[15px] font-medium text-fg">Pricing</a>
        </div>
        <a
          href="/signup"
          className="mt-3 flex h-12 items-center justify-center rounded-full bg-gradient-to-b from-violet-2 to-violet text-[15px] font-medium text-on-accent"
        >
          Start free
        </a>
        <p className="mt-6 text-center text-sm text-muted">Zero delay. Real progress.</p>
      </div>
    </header>
  );
}
