/** Lightweight SVG charts (no dependencies). Values come straight from the database. */

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export function BarChart({ data, height = 160, format = (n: number) => String(n), highlight, label }: {
  data: { label: string; value: number; title?: string }[]; height?: number; format?: (n: number) => string; highlight?: number; label: string;
}) {
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const ticks = [0, max / 2, max];
  const W = 100 / data.length;
  return (
    <figure aria-label={label} className="w-full">
      <div className="grid grid-cols-[32px_1fr] gap-2">
        <div className="relative" style={{ height }} aria-hidden="true">
          {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 font-mono text-[10px] text-subtle" style={{ bottom: `${(t / max) * 100}%` }}>{format(t)}</span>)}
        </div>
        <div className="relative" style={{ height }}>
          {ticks.map((t) => <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${(t / max) * 100}%` }} />)}
          <ul className="relative flex h-full items-end gap-[6%] px-[2%]">
            {data.map((d, i) => (
              <li key={i} className="group relative flex h-full flex-1 items-end" style={{ maxWidth: `${W}%` }}>
                <span className="sr-only">{d.title ?? d.label}: {format(d.value)}</span>
                <span aria-hidden="true" title={`${d.title ?? d.label}: ${format(d.value)}`}
                  className={`w-full rounded-t-md transition-all duration-500 ${i === highlight ? "bg-gradient-to-t from-violet-deep to-violet-2" : "bg-violet/35 group-hover:bg-violet/55"}`}
                  style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%` }} />
              </li>
            ))}
          </ul>
        </div>
        <span />
        <div className="flex gap-[6%] px-[2%]" aria-hidden="true">
          {data.map((d, i) => <span key={i} className="flex-1 truncate text-center text-[10.5px] text-subtle">{d.label}</span>)}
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
  const step = Math.ceil(data.length / 6);
  return (
    <figure aria-label={label} className="w-full">
      <div className="grid grid-cols-[36px_1fr] gap-2">
        <div className="relative" style={{ height }} aria-hidden="true">
          {[0, max / 2, max].map((t) => <span key={t} className="absolute right-0 translate-y-1/2 font-mono text-[10px] text-subtle" style={{ bottom: `${(t / max) * 100}%` }}>{format(t)}</span>)}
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
          {data.map((d, i) => (i % step === 0 || i === data.length - 1 ? <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap text-[10.5px] text-subtle" style={{ left: `${(i / n) * 100}%` }}>{d.label}</span> : null))}
        </div>
      </div>
    </figure>
  );
}

export function Heatmap({ days, label, unit = "tasks" }: { days: { day: string; value: number }[]; label: string; unit?: string }) {
  const max = Math.max(1, ...days.map((d) => d.value));
  const weeks: typeof days[] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return (
    <figure aria-label={label} className="overflow-x-auto">
      <div className="flex gap-1">
        {weeks.map((w, i) => (
          <div key={i} className="flex flex-col gap-1">
            {w.map((d) => {
              const a = d.value ? 0.2 + 0.8 * (d.value / max) : 0;
              return <span key={d.day} title={`${d.day}: ${d.value} ${unit}`} className="size-3 rounded-[3px]" style={{ background: d.value ? `color-mix(in srgb, var(--color-z-green) ${Math.round(a * 100)}%, transparent)` : "var(--color-line)" }} />;
            })}
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{days.filter((d) => d.value).length} active days</figcaption>
    </figure>
  );
}
