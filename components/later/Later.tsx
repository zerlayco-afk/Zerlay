"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";

export type LaterMood = "happy" | "worried" | "excited";

/**
 * Later: ZERLAY's fluffy orange coach. Pure SVG (no image files), so he stays sharp at any size.
 * Eyes follow the pointer, he blinks and breathes. Motion stops when the user prefers reduced motion.
 */
export function Later({ size = 96, mood = "happy", bounceKey = 0, className = "", style, title }: {
  size?: number; mood?: LaterMood; bounceKey?: number; className?: string; style?: CSSProperties; title?: string;
}) {
  const raw = useId().replace(/:/g, "");
  const id = (s: string) => `later-${raw}-${s}`;
  const root = useRef<SVGSVGElement>(null);
  const pupils = useRef<SVGGElement[]>([]);

  // Pupils look toward the pointer (at most 3.5 units), once per frame.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0; let x = 0; let y = 0;
    const move = () => {
      frame = 0;
      const box = root.current?.getBoundingClientRect();
      if (!box) return;
      const dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height * 0.45);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260) * 3.5;
      for (const p of pupils.current) p?.setAttribute("transform", `translate(${(dx / d) * k} ${(dy / d) * k})`);
    };
    const on = (e: PointerEvent) => { x = e.clientX; y = e.clientY; if (!frame) frame = requestAnimationFrame(move); };
    window.addEventListener("pointermove", on, { passive: true });
    return () => { window.removeEventListener("pointermove", on); if (frame) cancelAnimationFrame(frame); };
  }, []);

  const mouth = mood === "worried"
    ? <path d="M47 86 q3.5 -4 7 0 t7 0 t7 0 t7 0" fill="none" stroke="#4a1530" strokeWidth="3" strokeLinecap="round" />
    : mood === "excited"
      ? <g><path d="M46 82 q14 16 28 0 z" fill="#4a1530" /><rect x="55" y="82" width="4.5" height="4.5" rx="1" fill="#fff" /><rect x="60.5" y="82" width="4.5" height="4.5" rx="1" fill="#fff" /></g>
      : <g><path d="M47 83 q13 11 26 0" fill="none" stroke="#4a1530" strokeWidth="3" strokeLinecap="round" /><rect x="56" y="86.5" width="4.5" height="4" rx="1" fill="#fff" /></g>;

  return (
    <svg ref={root} viewBox="0 0 120 120" width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={`later ${className}`} style={style} data-mood={mood}>
      <defs>
        <radialGradient id={id("fur")} cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffb070" /><stop offset=".45" stopColor="#ff7a3a" /><stop offset="1" stopColor="#d94a22" />
        </radialGradient>
        <radialGradient id={id("eye")} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f1eefb" /><stop offset="1" stopColor="#cfc6ec" />
        </radialGradient>
        <radialGradient id={id("iris")} cx="45%" cy="40%" r="60%">
          <stop offset="0" stopColor="#ffd25a" /><stop offset="1" stopColor="#d9860c" />
        </radialGradient>
        {/* Fluffy edge: the outline is pushed around by noise, like fur. */}
        <filter id={id("fuzz")} x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <g key={bounceKey} className="later-body">
        <ellipse cx="60" cy="112" rx="30" ry="4" fill="#000" opacity=".18" className="later-shadow" />
        <g filter={`url(#${id("fuzz")})`}>
          <path d="M60 14 c2 -6 6 -9 9 -8 c-3 3 -4 6 -3 9" fill="#ff7a3a" />
          <circle cx="60" cy="62" r="46" fill={`url(#${id("fur")})`} />
        </g>
        {mood === "worried" ? <path d="M98 44 q3 5 0 7 q-3 -2 0 -7z" fill="#7cc7f5" /> : null}
        {[41, 79].map((cx, i) => (
          <g key={cx}>
            <circle cx={cx} cy="56" r="17" fill={`url(#${id("eye")})`} />
            <g ref={(el) => { if (el) pupils.current[i] = el; }}>
              <circle cx={cx + 1} cy="58" r="9.5" fill={`url(#${id("iris")})`} />
              <circle cx={cx + 1} cy="58" r="5.2" fill="#1b0b12" />
              <circle cx={cx - 2} cy="54.5" r="2.4" fill="#fff" />
            </g>
            {/* eyelid for blinking */}
            <circle cx={cx} cy="56" r="18" fill="#ff8a45" className="later-lid" style={{ transformOrigin: `${cx}px 38px` }} />
          </g>
        ))}
        {mouth}
      </g>
    </svg>
  );
}
