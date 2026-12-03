/** Lightweight SVG charts (no dependencies). Values come straight from the database. */

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}


/** Tick indices counted back from the latest point at an even step, so the end label never crowds its neighbour.
 *  The returned flag marks every other tick, which is hidden on phones. */
function ticksFromEnd(len: number, target = 5) {
  const step = Math.max(1, Math.ceil(len / target));
  const out: { i: number; alt: boolean }[] = [];
  for (let i = len - 1, k = 0; i >= 0; i -= step, k++) out.push({ i, alt: len > 10 && k % 2 === 1 });
  return out.reverse();
}

export function BarChart({ data, height = 160, format = (n: number) => String(n), highlight, label, fill = false }: {
  data: { label: string; value: number; title?: string }[]; height?: number; format?: (n: number) => string; highlight?: number; label: string; fill?: boolean;
}) {
  const plotStyle = fill ? { minHeight: height } : { height };
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const ticks = [0, max / 2, max];
  const n = Math.max(1, data.length);
  // Bars share the width equally; thinner bars and fewer labels as the series grows.
  const barW = n > 20 ? "72%" : n > 10 ? "64%" : "56%";
  return (
    <figure aria-label={label} className={`w-full min-w-0 ${fill ? "flex flex-1 flex-col" : ""}`}>
      <div className={`grid grid-cols-[32px_minmax(0,1fr)] gap-x-2 gap-y-1.5 ${fill ? "flex-1 grid-rows-[minmax(0,1fr)_auto]" : ""}`}>
        <div className="relative" style={plotStyle} aria-hidden="true">
          {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 text-[10.5px] tabular-nums text-subtle" style={{ bottom: `${(t / max) * 100}%` }}>{format(t)}</span>)}
        </div>
        <div className="relative min-w-0" style={plotStyle}>
          {ticks.map((t) => <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${(t / max) * 100}%` }} />)}
          <ul className="relative flex h-full items-end">
            {data.map((d, i) => (
              <li key={i} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                <span className="sr-only">{d.title ?? d.label}: {format(d.value)}</span>
                <span aria-hidden="true" title={`${d.title ?? d.label}: ${format(d.value)}`}
                  className={`max-w-10 rounded-t-[5px] transition-all duration-500 ${i === highlight ? "bg-gradient-to-t from-violet-deep to-violet-2" : "bg-violet/40 group-hover:bg-violet/60"}`}
                  style={{ width: barW, height: `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%` }} />
              </li>
            ))}
          </ul>
        </div>
        <span />
        <div className="relative h-4 min-w-0" aria-hidden="true">
          {ticksFromEnd(n).map(({ i, alt }) => (
            <span key={i} className={`absolute whitespace-nowrap text-[10.5px] text-subtle ${i === n - 1 && n > 10 ? "-translate-x-full" : "-translate-x-1/2"} ${alt ? "max-sm:hidden" : ""}`} style={{ left: i === n - 1 && n > 10 ? "100%" : `${((i + 0.5) / n) * 100}%` }}>{data[i].label}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}

export function LineChart({ data, height = 160, format = (n: number) => String(n), label }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string; label: string }) {
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const n = Math.max(1, data.length - 1);
  const pts = data.map((d, i) => [(i / n) * 100, 100 - (d.value / max) * 100] as const);
  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  const area = `${path} L100,100 L0,100 Z`;
  return (
    <figure aria-label={label} className="w-full">
      <div className="grid grid-cols-[36px_1fr] gap-2">
        <div className="relative" style={{ height }} aria-hidden="true">
          {[0, max / 2, max].map((t) => <span key={t} className="absolute right-0 translate-y-1/2 text-[10.5px] tabular-nums text-subtle" style={{ bottom: `${(t / max) * 100}%` }}>{format(t)}</span>)}
        </div>
        <div className="relative" style={{ height }}>
          {[0, 0.5, 1].map((t) => <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${t * 100}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <defs><linearGradient id="lc-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--color-violet)" stopOpacity="0.35" /><stop offset="1" stopColor="var(--color-violet)" stopOpacity="0" /></linearGradient></defs>
            <path d={area} fill="url(#lc-fill)" />
            <path d={path} fill="none" stroke="var(--color-violet-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          {pts.length ? <span aria-hidden="true" className="absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-ink-900 bg-violet-2" style={{ left: `${pts[pts.length - 1][0]}%`, bottom: `${100 - pts[pts.length - 1][1]}%` }} /> : null}
          <ul className="sr-only">{data.map((d) => <li key={d.label}>{d.label}: {format(d.value)}</li>)}</ul>
        </div>
        <span />
        <div className="relative h-4" aria-hidden="true">
          {ticksFromEnd(data.length).map(({ i, alt }) => (
            <span key={i} className={`absolute whitespace-nowrap text-[10.5px] text-subtle ${i === data.length - 1 ? "-translate-x-full" : i === 0 ? "" : "-translate-x-1/2"} ${alt ? "max-sm:hidden" : ""}`} style={{ left: `${(i / n) * 100}%` }}>{data[i].label}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}

export function Heatmap({ days, label, unit = "tasks" }: { days: { day: string; value: number }[]; label: string; unit?: string }) {
  const max = Math.max(1, ...days.map((d) => d.value));
  const weeks: typeof days[] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const shade = (v: number) => (v ? `color-mix(in srgb, var(--color-violet-2) ${Math.round((0.25 + 0.75 * (v / max)) * 100)}%, transparent)` : "var(--color-line)");
  return (
    <figure aria-label={label} className="min-w-0">
      <div className="overflow-x-auto pb-1">
        <div className="mx-auto grid w-fit max-w-full gap-1" style={{ gridTemplateRows: "repeat(7, auto)", gridTemplateColumns: `28px repeat(${weeks.length}, minmax(14px, ${weeks.length <= 6 ? 34 : weeks.length <= 13 ? 24 : 16}px))` }}>
          {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => <span key={i} className="self-center text-[10.5px] leading-4 text-subtle" style={{ gridColumn: 1, gridRow: i + 1 }}>{d}</span>)}
          {weeks.map((w, wi) => w.map((d, di) => (
            <span key={d.day} title={`${d.day}: ${d.value} ${unit}`} className="aspect-square w-full min-w-[14px] rounded-[4px]" style={{ gridColumn: wi + 2, gridRow: di + 1, background: shade(d.value) }} />
          )))}
        </div>
      </div>
      <figcaption className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-subtle">
        <span className="sr-only">{days.filter((d) => d.value).length} active days.</span>
        Less{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} aria-hidden="true" className="size-[11px] rounded-[3px]" style={{ background: shade(f * max) }} />)}More
      </figcaption>
    </figure>
  );
}
