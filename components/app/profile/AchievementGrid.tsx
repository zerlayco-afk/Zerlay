import { Lock, Crown } from "lucide-react";
import { Icon } from "@/components/app/Icon";
import { fmtDate } from "@/lib/format";

export type Ach = { id: string; name: string; description: string; icon: string; xp: number; tier: string; unlockedAt: string | null; progress: number; target: number; available: boolean };

export function AchievementGrid({ items, showProgress = true }: { items: Ach[]; showProgress?: boolean }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
      {items.map((a) => {
        const done = !!a.unlockedAt;
        return (
          <li key={a.id} className={`flex gap-3 rounded-2xl border p-4 ${done ? "border-yellow-400/30 bg-yellow-400/[0.05]" : "border-line bg-ink-900"}`}>
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${done ? "bg-yellow-400/15 text-yellow-500" : "bg-fg/[0.05] text-subtle"}`}>
              {done ? <Icon name={a.icon} className="size-5" /> : <Lock className="size-4" aria-hidden="true" />}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-[14px] font-medium">{a.name}{a.tier !== "free" ? <Crown className="ml-1.5 inline size-3.5 align-[-2px] text-yellow-500" aria-label={`${a.tier} exclusive`} /> : null}</p>
              <p className="text-[12.5px] text-muted">{a.description}</p>
              {done ? <p className="mt-auto flex flex-wrap gap-x-1.5 pt-1.5 text-[11.5px] text-yellow-500"><span className="whitespace-nowrap">Unlocked {fmtDate(a.unlockedAt!)}</span><span className="whitespace-nowrap">· +{a.xp} XP</span></p>
                : !a.available ? <p className="mt-auto pt-1.5 text-[11.5px] text-subtle">Requires the {a.tier} plan</p>
                : showProgress ? (
                  <div className="mt-auto pt-2">
                    <div className="flex justify-between text-[11px] text-subtle"><span>{a.progress} / {a.target}</span><span>+{a.xp} XP</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/[0.08]"><div className="h-full rounded-full bg-violet" style={{ width: `${(a.progress / a.target) * 100}%` }} /></div>
                  </div>
                ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
