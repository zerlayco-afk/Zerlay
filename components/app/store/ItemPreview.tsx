import { LayoutGrid, CalendarClock, PartyPopper, Rows3 } from "lucide-react";
import { UserAvatar } from "@/components/app/UserAvatar";
import { Icon } from "@/components/app/Icon";

const bgStyle: Record<string, string> = {
  nebula: "radial-gradient(70% 60% at 80% 0%, rgba(139,92,246,.55), transparent 70%), radial-gradient(60% 50% at 0% 100%, rgba(244,114,182,.35), transparent 70%), #0d1019",
  aurora: "radial-gradient(60% 50% at 0% 0%, rgba(74,222,128,.4), transparent 70%), radial-gradient(60% 50% at 100% 100%, rgba(96,165,250,.45), transparent 70%), #0d1019",
  grid: "linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px) 0 0/14px 14px, linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px) 0 0/14px 14px, #0d1019",
  prism: "conic-gradient(from 200deg at 70% 0%, rgba(165,243,252,.45), rgba(196,181,253,.5), rgba(249,168,212,.4), #0d1019 70%)",
};

export function ItemPreview({ category, preview, name }: { category: string; preview: Record<string, unknown>; name: string }) {
  const box = "grid h-24 place-items-center rounded-xl border border-line bg-ink-850 sm:h-28";
  switch (category) {
    case "avatar": return <div className={box}><UserAvatar name={name} avatar={preview} size={64} /></div>;
    case "frame": return <div className={box}><UserAvatar name="Z" frame={preview} size={64} /></div>;
    case "title": return <div className={box}><span className="rounded-full border border-violet/30 bg-violet/10 px-3 py-1 text-[13px] font-medium text-violet-3">{String(preview.text)}</span></div>;
    case "badge": return <div className={box}><span className="grid size-12 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${String(preview.color)} 18%, transparent)`, color: String(preview.color) }}><Icon name={String(preview.icon)} className="size-6" /></span></div>;
    case "accent": {
      const [a, b] = (preview.swatch as string[]) ?? ["#8b5cf6", "#6d28d9"];
      return <div className={box}><span className="flex items-center gap-2"><span className="size-10 rounded-full" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} /><span className="h-3 w-20 rounded-full" style={{ background: a }} /></span></div>;
    }
    case "background": return <div className="h-24 rounded-xl sm:h-28 border border-line" style={{ background: bgStyle[String(preview.bg)] ?? "#0d1019" }} />;
    default: {
      const I = preview.widget === "heatmap" ? LayoutGrid : preview.widget === "countdown" ? CalendarClock : category === "effect" ? PartyPopper : Rows3;
      return <div className={box}><I className="size-9 text-violet-3" aria-hidden="true" /></div>;
    }
  }
}
