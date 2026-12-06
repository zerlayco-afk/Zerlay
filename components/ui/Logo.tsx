import { ScrollLink } from "./ScrollLink";

/** ZERLAY mark (from the official logo). */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-[28%] border border-white/12 bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/z-logo.svg" alt="" width={size * 0.62} height={size * 0.62} />
    </span>
  );
}

/** Logo + wordmark. On the home page it scrolls back to the top. */
export function Logo({ size = 32, homePage = true, href = "/", label }: { size?: number; homePage?: boolean; href?: string; label?: string }) {
  const inner = (
    <>
      <LogoMark size={size} />
      <span className="text-[15px] font-semibold tracking-[0.22em] text-fg">ZERLAY</span>
    </>
  );
  const cls = "group inline-flex items-center gap-2.5 rounded-lg";
  if (!homePage) {
    return (
      <a href={href} className={cls} aria-label={label ?? "ZERLAY home"}>
        {inner}
      </a>
    );
  }
  return (
    <ScrollLink to="home" home={href} className={cls} aria-label={label ?? "ZERLAY, back to top"}>
      {inner}
    </ScrollLink>
  );
}
