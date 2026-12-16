"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button, Field, Input, Modal, Select, Textarea, Toggle } from "@/components/app/ui";
import {
  adminAdjustXp, adminGrantPlan, adminSetSchoolAccess, adminRefundOrder, adminResolveReport, adminSaveAchievement, adminSaveChallenge, adminSaveConfig, adminSaveItem, adminSetDisabled, adminSetRole,
} from "@/lib/actions/admin";
import { ACHIEVEMENT_ICONS, ACHIEVEMENT_TYPES, CHALLENGE_METRICS } from "@/lib/gamification";
import { Icon } from "@/components/app/Icon";

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok = "Saved", after?: () => void) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: (r as { error: string }).error });
    if (r.ok) { after?.(); router.refresh(); }
  });
  return { pending, msg, run, setMsg };
}
const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => m ? <p role={m.ok ? "status" : "alert"} className={`text-[12.5px] ${m.ok ? "text-z-green" : "text-z-pink"}`}>{m.text}</p> : null;

export function UserAdmin({ user, self }: { user: { id: string; username: string; role: string; disabled: boolean; tier: string }; self: boolean }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [xp, setXp] = useState({ amount: "", reason: "" });
  const [plan, setPlan] = useState({ tier: "gold", days: "30" });
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Manage</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Manage @${user.username}`}>
        <div className="space-y-5">
          <Msg m={msg} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={self} loading={pending} onClick={() => run(() => adminSetRole(user.id, user.role === "admin" ? "user" : "admin"), "Role updated")}>{user.role === "admin" ? "Remove admin" : "Make admin"}</Button>
            <Button size="sm" variant={user.disabled ? "secondary" : "danger"} disabled={self} loading={pending} onClick={() => run(() => adminSetDisabled(user.id, !user.disabled), user.disabled ? "Account enabled" : "Account disabled")}>{user.disabled ? "Enable account" : "Disable account"}</Button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); run(() => adminGrantPlan(user.id, plan.tier, Number(plan.days)), "Plan granted"); }} className="grid grid-cols-[1fr_100px_auto] items-end gap-2">
            <Field label={"Grant plan (current: " + user.tier + ")"} htmlFor="g-tier"><Select id="g-tier" value={plan.tier} onChange={(e) => setPlan({ ...plan, tier: e.target.value })}><option value="free">Free (remove grant)</option><option value="silver">Silver</option><option value="gold">Gold</option><option value="diamond">Diamond</option></Select></Field>
            <Field label="Days" htmlFor="g-days"><Input id="g-days" type="number" min={1} value={plan.days} onChange={(e) => setPlan({ ...plan, days: e.target.value })} /></Field>
            <Button type="submit" loading={pending}>Grant</Button>
          </form>
          <form onSubmit={(e) => { e.preventDefault(); run(() => adminAdjustXp(user.id, Number(xp.amount), xp.reason), "XP adjusted", () => setXp({ amount: "", reason: "" })); }} className="space-y-2">
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <Field label="XP (+/-)" htmlFor="x-amt"><Input id="x-amt" type="number" value={xp.amount} onChange={(e) => setXp({ ...xp, amount: e.target.value })} /></Field>
              <Field label="Reason (shown in audit log)" htmlFor="x-why"><Input id="x-why" value={xp.reason} onChange={(e) => setXp({ ...xp, reason: e.target.value })} /></Field>
            </div>
            <p className="text-[12px] text-subtle">Adjustments never count toward leaderboards and can’t make a balance negative.</p>
            <Button type="submit" size="sm" variant="secondary" loading={pending}>Apply adjustment</Button>
          </form>
        </div>
      </Modal>
    </>
  );
}

type Challenge = { id?: string; slug: string; name: string; description: string; metric: string; metric_param: string | null; target: number; duration_days: number; difficulty: string; xp_reward: number; tier_required: string; active: boolean; scope?: string };
export function ChallengeEditor({ c }: { c?: Challenge }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(c?.active ?? true);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(() => adminSaveChallenge({ id: c?.id, slug: f.slug, name: f.name, description: f.description, metric: f.metric as Challenge["metric"] as never, metricParam: f.metricParam || null, target: Number(f.target), durationDays: Number(f.durationDays), difficulty: f.difficulty as never, xpReward: Number(f.xpReward), tierRequired: f.tierRequired as never, scope: f.scope as never, active }), "Challenge saved", () => setOpen(false));
  }
  return (
    <>
      <Button size="sm" variant={c ? "secondary" : "primary"} onClick={() => setOpen(true)}>{c ? "Edit" : "New challenge"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={c ? `Edit ${c.name}` : "New challenge"} wide>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Msg m={msg} /></div>
          <Field label="Name" htmlFor="c-n"><Input id="c-n" name="name" defaultValue={c?.name} required /></Field>
          <Field label="Slug" htmlFor="c-s"><Input id="c-s" name="slug" defaultValue={c?.slug} required /></Field>
          <Field label="Description" htmlFor="c-d" className="sm:col-span-2"><Textarea id="c-d" name="description" defaultValue={c?.description} required /></Field>
          <Field label="Metric" htmlFor="c-m"><Select id="c-m" name="metric" defaultValue={c?.metric ?? "tasks_completed"}>{CHALLENGE_METRICS.map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
          <Field label="Category (category_days only)" htmlFor="c-p"><Input id="c-p" name="metricParam" defaultValue={c?.metric_param ?? ""} /></Field>
          <Field label="Target" htmlFor="c-t"><Input id="c-t" name="target" type="number" min={1} defaultValue={c?.target ?? 7} /></Field>
          <Field label="Duration (days)" htmlFor="c-du"><Input id="c-du" name="durationDays" type="number" min={1} defaultValue={c?.duration_days ?? 7} /></Field>
          <Field label="Difficulty" htmlFor="c-df"><Select id="c-df" name="difficulty" defaultValue={c?.difficulty ?? "medium"}><option>easy</option><option>medium</option><option>hard</option></Select></Field>
          <Field label="XP reward" htmlFor="c-x"><Input id="c-x" name="xpReward" type="number" min={0} defaultValue={c?.xp_reward ?? 100} /></Field>
          <Field label="Plan required" htmlFor="c-tr"><Select id="c-tr" name="tierRequired" defaultValue={c?.tier_required ?? "free"}><option>free</option><option>silver</option><option>gold</option><option>diamond</option></Select></Field>
          <Field label="Scope" htmlFor="c-sc" hint="Community challenges show participants and combined progress."><Select id="c-sc" name="scope" defaultValue={c?.scope ?? "individual"}><option>individual</option><option>community</option></Select></Field>
          <div className="flex items-end"><Toggle label="Active" checked={active} onChange={setActive} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
        </form>
      </Modal>
    </>
  );
}

type Item = { id: string; name: string; description: string; category: string; price_xp: number; tier_required: string; preview: Record<string, unknown>; active: boolean; min_level: number };
export function ItemEditor({ item }: { item?: Item }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(item?.active ?? true);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(() => adminSaveItem({ id: f.id, name: f.name, description: f.description, category: f.category as never, priceXp: Number(f.priceXp), tierRequired: f.tierRequired as never, preview: f.preview, minLevel: Number(f.minLevel || 1), active }, !item), "Item saved", () => setOpen(false));
  }
  return (
    <>
      <Button size="sm" variant={item ? "secondary" : "primary"} onClick={() => setOpen(true)}>{item ? "Edit" : "New reward"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={item ? `Edit ${item.name}` : "New reward"} wide>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Msg m={msg} /></div>
          <Field label="Id" htmlFor="i-id"><Input id="i-id" name="id" defaultValue={item?.id} readOnly={!!item} required /></Field>
          <Field label="Name" htmlFor="i-n"><Input id="i-n" name="name" defaultValue={item?.name} required /></Field>
          <Field label="Description" htmlFor="i-d" className="sm:col-span-2"><Input id="i-d" name="description" defaultValue={item?.description} required /></Field>
          <Field label="Category" htmlFor="i-c"><Select id="i-c" name="category" defaultValue={item?.category ?? "title"}>{["avatar", "frame", "title", "badge", "background", "accent", "widget", "layout", "effect"].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="XP price" htmlFor="i-p"><Input id="i-p" name="priceXp" type="number" min={0} defaultValue={item?.price_xp ?? 200} /></Field>
          <Field label="Minimum level" htmlFor="i-ml"><Input id="i-ml" name="minLevel" type="number" min={1} max={100} defaultValue={item?.min_level ?? 1} /></Field>
          <Field label="Plan required" htmlFor="i-t" hint="Non-free items are plan exclusives and must cost 0 XP."><Select id="i-t" name="tierRequired" defaultValue={item?.tier_required ?? "free"}><option>free</option><option>silver</option><option>gold</option><option>diamond</option></Select></Field>
          <div className="flex items-end"><Toggle label="Active" checked={active} onChange={setActive} /></div>
          <Field label="Preview (JSON)" htmlFor="i-pv" className="sm:col-span-2" hint='e.g. {"text":"Night Owl"} for titles, {"icon":"Moon","from":"#60a5fa","to":"#4338ca"} for avatars'><Textarea id="i-pv" name="preview" defaultValue={JSON.stringify(item?.preview ?? {})} className="font-mono text-[12.5px]" /></Field>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function ConfigEditor({ xp, levels, plans }: { xp: Record<string, number>; levels: { level: number; name: string; xp: number }[]; plans: Record<string, { priceMonthly: number; priceHalfYear: number; priceYearly: number; localPriceHalfYear: number; localPriceMonthly: number; localPriceYearly: number; aiDaily: number; maxProjects: number | null; analyticsDays: number }> }) {
  const { pending, msg, run } = useRun();
  const [x, setX] = useState(xp);
  const [l, setL] = useState(levels);
  const [p, setP] = useState(plans);
  const labels: Record<string, string> = {
    focusTier1Min: "Tier 1 length (min)", focusTier1Xp: "Tier 1 XP", focusTier2Min: "Tier 2 length (min)", focusTier2Xp: "Tier 2 XP",
    focusTier3Min: "Tier 3 length (min)", focusTier3Xp: "Tier 3 XP", focusTier4Min: "Tier 4 length (min)", focusTier4Xp: "Tier 4 XP",
    focusTier5Min: "Tier 5 length (min)", focusTier5Xp: "Tier 5 XP", focusXpPerDay: "Rewarded sessions / day",
    dailyBonus: "All daily tasks bonus", weeklyGoal: "Weekly goal", streak7: "7-day streak",
    projectComplete: "Project completed", projectMinTasks: "Min. focused tasks per project", projectXpPerDay: "Projects / day",
    taskFocusEasy: "Task counts after (easy, min)", taskFocusMedium: "Task counts after (medium, min)", taskFocusDifficult: "Task counts after (difficult, min)", taskFocusPercent: "Share of that focus needed (%)",
    freezePrice: "Streak Freeze price (XP)", freezeMax: "Freezes a user can hold", betMinStake: "Focus Bet min stake", betMaxStake: "Focus Bet max stake",
    betMinTarget: "Focus Bet min sessions", betMaxTarget: "Focus Bet max sessions",
  };
  return (
    <div className="space-y-8 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-8">
      <Msg m={msg} />
      <section>
        <h3 className="font-semibold">XP rewards</h3>
        <p className="mb-3 mt-1 text-[13px] text-muted">XP comes only from finished focus sessions: a session pays the XP of the longest tier its length reaches. Ticking tasks pays nothing. A task counts toward goals, bonuses, achievements and challenges once enough focus time is logged on it.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Object.keys(labels).map((k) => <Field key={k} label={labels[k]} htmlFor={`x-${k}`}><Input id={`x-${k}`} type="number" min={0} value={x[k]} onChange={(e) => setX({ ...x, [k]: Number(e.target.value) })} /></Field>)}</div>
        <Button className="mt-4" loading={pending} onClick={() => run(() => adminSaveConfig("xp", x), "XP rules saved")}>Save XP rules</Button>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">Levels</h3>
        <div className="grid gap-x-10 gap-y-2 md:grid-cols-2">{l.map((lv, i) => (
          <div key={i} className="grid grid-cols-[50px_1fr_110px] items-center gap-2">
            <span className="text-[13px] text-muted">Lv {lv.level}</span>
            <Input aria-label={`Level ${lv.level} name`} value={lv.name} onChange={(e) => setL(l.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
            <Input aria-label={`Level ${lv.level} XP`} type="number" min={0} value={lv.xp} onChange={(e) => setL(l.map((y, j) => (j === i ? { ...y, xp: Number(e.target.value) } : y)))} />
          </div>
        ))}</div>
        <Button className="mt-4" loading={pending} onClick={() => run(() => adminSaveConfig("levels", l), "Levels saved")}>Save levels</Button>
      </section>
      <section>
        <h3 className="mb-1 font-semibold">Plans & AI quotas</h3>
        <p className="mb-3 text-[12.5px] text-muted">USD prices must match the Stripe prices in STRIPE_PRICE_* (only used when PAYMENT_PROVIDER=stripe). Local prices (PAYMENT_CURRENCY, AZN by default) are charged by Epoint, PASHA Bank or the sandbox. Price changes apply to new orders only.</p>
        <div className="grid gap-4">{Object.entries(p).map(([t, v]) => (
          <fieldset key={t} className="rounded-xl border border-line p-4">
            <legend className="sr-only">{t} plan</legend>
            <h4 aria-hidden="true" className="mb-3 text-[13.5px] font-semibold capitalize">{t}</h4>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-9">
              {([["priceMonthly", "Monthly, USD"], ["priceHalfYear", "6 months, USD"], ["priceYearly", "Yearly, USD"], ["localPriceMonthly", "Monthly, local"], ["localPriceHalfYear", "6 months, local"], ["localPriceYearly", "Yearly, local"], ["aiDaily", "AI requests / day"], ["maxProjects", "Projects"], ["analyticsDays", "Analytics days"]] as const).map(([k, label]) => (
                <Field key={k} label={label} htmlFor={`p-${t}-${k}`}>
                  <Input id={`p-${t}-${k}`} type="number" min={0} step={k.toLowerCase().includes("price") ? "0.01" : "1"} placeholder={k === "maxProjects" ? "Unlimited" : undefined} value={v[k] ?? ""}
                    onChange={(e) => setP({ ...p, [t]: { ...v, [k]: e.target.value === "" ? null : Number(e.target.value) } })} />
                </Field>
              ))}
            </div>
          </fieldset>
        ))}</div>
        <Button className="mt-4" loading={pending} onClick={() => run(() => adminSaveConfig("plans", p), "Plans saved")}>Save plans</Button>
      </section>
    </div>
  );
}

export function ReportActions({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <span className="flex gap-1.5">
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => adminResolveReport(id, "resolved"), "Resolved")}>Resolve</Button>
      <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => adminResolveReport(id, "dismissed"), "Dismissed")}>Dismiss</Button>
    </span>
  );
}

type Achievement = { id: string; name: string; description: string; icon: string; criteria: { type: string; count: number }; xp_reward: number; tier_required: string; sort: number; active: boolean };
export function AchievementEditor({ a }: { a?: Achievement }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(a?.active ?? true);
  const [icon, setIcon] = useState(a?.icon ?? "Award");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(() => adminSaveAchievement({ id: f.id, name: f.name, description: f.description, icon: icon as never, type: f.type as never, count: Number(f.count), xpReward: Number(f.xpReward), tierRequired: f.tierRequired as never, sort: Number(f.sort || 0), active }, !a), "Achievement saved", () => setOpen(false));
  }
  return (
    <>
      <Button size="sm" variant={a ? "secondary" : "primary"} onClick={() => setOpen(true)}>{a ? "Edit" : "New achievement"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={a ? `Edit ${a.name}` : "New achievement"} wide>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Msg m={msg} /></div>
          <Field label="Id" htmlFor="a-id"><Input id="a-id" name="id" defaultValue={a?.id} readOnly={!!a} required /></Field>
          <Field label="Name" htmlFor="a-n"><Input id="a-n" name="name" defaultValue={a?.name} required /></Field>
          <Field label="Description" htmlFor="a-d" className="sm:col-span-2"><Input id="a-d" name="description" defaultValue={a?.description} required /></Field>
          <Field label="Measures" htmlFor="a-t"><Select id="a-t" name="type" defaultValue={a?.criteria.type ?? "tasks_completed"}>{ACHIEVEMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Target" htmlFor="a-c"><Input id="a-c" name="count" type="number" min={1} defaultValue={a?.criteria.count ?? 10} /></Field>
          <Field label="XP reward" htmlFor="a-x"><Input id="a-x" name="xpReward" type="number" min={0} defaultValue={a?.xp_reward ?? 50} /></Field>
          <Field label="Plan required" htmlFor="a-tr"><Select id="a-tr" name="tierRequired" defaultValue={a?.tier_required ?? "free"}><option>free</option><option>silver</option><option>gold</option><option>diamond</option></Select></Field>
          <Field label="Sort order" htmlFor="a-s"><Input id="a-s" name="sort" type="number" min={0} defaultValue={a?.sort ?? 50} /></Field>
          <div className="flex items-end"><Toggle label="Active" checked={active} onChange={setActive} /></div>
          <fieldset className="sm:col-span-2"><legend className="mb-1.5 text-[13px] font-medium">Icon</legend>
            <div className="flex flex-wrap gap-1.5">{ACHIEVEMENT_ICONS.map((i) => (
              <button key={i} type="button" aria-label={i} aria-pressed={icon === i} onClick={() => setIcon(i)} className={`grid size-9 place-items-center rounded-lg border ${icon === i ? "border-violet bg-violet/15 text-violet-3" : "border-line text-muted hover:text-fg"}`}><Icon name={i} className="size-4" /></button>
            ))}</div>
          </fieldset>
          <p className="text-[12px] text-muted sm:col-span-2">Users who already unlocked an achievement keep it. Lowering a target can unlock it for others on their next activity.</p>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function RefundButton({ id, label }: { id: string; label: string }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Refund</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Refund this payment?">
        <p className="text-[14px] text-muted">{label}. The provider is asked to return the full amount, and the plan time from this payment is removed. If that leaves no paid time, the user moves to Free. XP and rewards are kept.</p>
        <div className="mt-3"><Msg m={msg} /></div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" loading={pending} onClick={() => run(() => adminRefundOrder(id), "Refunded", () => setOpen(false))}>Refund</Button></div>
      </Modal>
    </>
  );
}

/** ZERLAY EDU access for a school: extend by 30 or 365 days, or end it now. */
export function SchoolAccess({ id, name }: { id: string; name: string }) {
  const { pending, msg, run } = useRun();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => adminSetSchoolAccess(id, 30), "Extended")}>+30 days</Button>
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => adminSetSchoolAccess(id, 365), "Extended")}>+1 year</Button>
      <Button size="sm" variant="ghost" loading={pending} onClick={() => { if (confirm(`End ZERLAY EDU for ${name} now? Classes and student work are kept; limits go back to free.`)) run(() => adminSetSchoolAccess(id, 0), "Ended"); }}>End now</Button>
      <Msg m={msg} />
    </div>
  );
}
