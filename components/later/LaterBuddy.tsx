"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Pin, PinOff, Play, Plus, RefreshCw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Later, type LaterMood } from "./Later";
import { laterAddTask, laterTasks, type LaterTask } from "@/lib/actions/later";

export const LATER_QUOTES = 12;
const SIZE = 64;
const POS_KEY = "zerlay.later.pos";
const STAY_KEY = "zerlay.later.stay";
const REMIND_KEY = "zerlay.later.remindedAt";
const REMIND_EVERY = 2 * 60 * 60 * 1000; // at most one automatic reminder every 2 hours
const WALK_MS = 2600;

/** One random quote number, never the same twice in a row. */
export function nextQuote(prev: number) {
  let n = prev;
  while (n === prev) n = 1 + Math.floor(Math.random() * LATER_QUOTES);
  return n;
}

/** Which page tip Later gives, by the page you are on. */
const TIP_PAGES: [RegExp, string][] = [
  [/^\/app\/tasks/, "tasks"], [/^\/app\/galaxy/, "galaxy"], [/^\/app\/store/, "store"], [/^\/app\/xp/, "xp"],
  [/^\/app\/analytics/, "analytics"], [/^\/app\/challenges/, "challenges"], [/^\/app\/leaderboard/, "leaderboard"],
  [/^\/app\/study/, "study"], [/^\/app\/classes/, "classes"], [/^\/app\/settings/, "settings"], [/^\/app\/?$/, "home"],
];
function tipFor(path: string) {
  return TIP_PAGES.find(([re]) => re.test(path))?.[1] ?? "other";
}

type Pos = { x: number; y: number };
type Say = { kind: "quote"; n: number } | { kind: "tip" } | { kind: "remind" };

function bounds() {
  const phone = window.innerWidth < 1024;
  return { minX: 8, minY: 64, maxX: window.innerWidth - SIZE - 8, maxY: window.innerHeight - SIZE - (phone ? 84 : 12) };
}
function clamp(p: Pos): Pos {
  const b = bounds();
  return { x: Math.round(Math.min(b.maxX, Math.max(b.minX, p.x))), y: Math.round(Math.min(b.maxY, Math.max(b.minY, p.y))) };
}
function homeSpot(): Pos {
  const b = bounds();
  return { x: b.maxX - 4, y: b.maxY };
}

/**
 * Later lives on every app page. Drag him anywhere (he remembers the spot), tap him for advice,
 * a reminder of unfinished tasks, a quick "add a task" box and a way to talk to him (the AI coach).
 * Now and then he walks to a new spot and gives a tip for the page you are on; "Stay here" stops that.
 * Hidden on calm focus screens and on the coach page (which is Later himself).
 */
export function LaterBuddy() {
  const t = useTranslations("later");
  const path = usePathname();
  const router = useRouter();
  const [pos, setPos] = useState<Pos | null>(null);
  const [open, setOpen] = useState(false);
  const [say, setSay] = useState<Say>({ kind: "tip" });
  const [bounce, setBounce] = useState(0);
  const [walking, setWalking] = useState<false | "left" | "right">(false);
  const [dragging, setDragging] = useState(false);
  const [stay, setStay] = useState(false);
  const [tasks, setTasks] = useState<{ due: number; items: LaterTask[] } | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const hidden = /^\/app\/(focus|execute|coach)(\/|$)/.test(path);

  // Start where the person left him (stored as a share of the screen, so it survives resizing).
  useEffect(() => {
    let p = homeSpot();
    try {
      const s = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
      if (s && typeof s.fx === "number" && typeof s.fy === "number") p = clamp({ x: s.fx * window.innerWidth, y: s.fy * window.innerHeight });
      setStay(localStorage.getItem(STAY_KEY) === "1");
    } catch { /* private mode: use the default spot */ }
    setPos(p);
    const onResize = () => setPos((q) => (q ? clamp(q) : q));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const save = (p: Pos) => {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ fx: p.x / window.innerWidth, fy: p.y / window.innerHeight })); } catch { /* ignore */ }
  };

  const loadTasks = useCallback(async () => {
    const r = await laterTasks();
    if (r.ok) setTasks(r.data);
    return r.ok ? r.data : null;
  }, []);

  // Close on page change, Escape or a click elsewhere.
  useEffect(() => { setOpen(false); setNote(null); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey); document.addEventListener("mousedown", onDoc);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDoc); };
  }, [open]);

  // Reminder: a few seconds after you arrive, if tasks for today are still open (at most every 2 hours).
  const ready = pos !== null;
  useEffect(() => {
    if (hidden || !ready) return;
    let last = 0;
    try { last = Number(localStorage.getItem(REMIND_KEY) ?? 0); } catch { /* ignore */ }
    if (Date.now() - last < REMIND_EVERY) return;
    const id = window.setTimeout(async () => {
      const d = await loadTasks();
      if (!d || !d.due) return;
      try { localStorage.setItem(REMIND_KEY, String(Date.now())); } catch { /* ignore */ }
      setSay({ kind: "remind" }); setBounce((b) => b + 1); setOpen(true);
    }, 6000);
    return () => window.clearTimeout(id);
  }, [hidden, ready, loadTasks]);

  // Walks: every 40–70 s, while nothing is open, he strolls to a new spot and offers a tip for this page.
  useEffect(() => {
    if (hidden || stay || open || dragging || walking || !pos || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => {
      const b = bounds();
      const to = clamp({ x: b.minX + Math.random() * (b.maxX - b.minX), y: Math.random() < 0.6 ? b.maxY : b.minY + Math.random() * (b.maxY - b.minY) });
      setWalking(to.x < pos.x ? "left" : "right");
      setPos(to); save(to);
    }, 40000 + Math.random() * 30000);
    return () => window.clearTimeout(id);
  }, [hidden, stay, open, dragging, walking, pos]);

  // When he arrives, he says something useful for this page.
  useEffect(() => {
    if (!walking) return;
    const id = window.setTimeout(() => { setWalking(false); setSay({ kind: "tip" }); setOpen(true); void loadTasks(); }, WALK_MS);
    return () => window.clearTimeout(id);
  }, [walking, loadTasks]);

  if (hidden || !pos) return null;

  const newQuote = () => { setSay((s) => ({ kind: "quote", n: nextQuote(s.kind === "quote" ? s.n : 0) })); setBounce((b) => b + 1); };
  const tap = () => {
    if (open) { newQuote(); return; }
    setBounce((b) => b + 1); setSay({ kind: "tip" }); setNote(null); setOpen(true); void loadTasks();
  };

  // Drag with mouse, finger or pen. A press that barely moves counts as a tap.
  const onDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    if (!d.moved) { d.moved = true; setDragging(true); setWalking(false); setOpen(false); }
    setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }));
  };
  const onUp = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.moved) { const p = clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }); setPos(p); save(p); setDragging(false); setBounce((b) => b + 1); }
    else if (d) tap();
  };
  // Keyboard: arrows move him (Shift = bigger steps); Enter/Space tap him.
  const onKey = (e: RKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); return; }
    const step = e.shiftKey ? 48 : 16;
    const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    const p = clamp({ x: pos.x + v[0], y: pos.y + v[1] });
    setPos(p); save(p);
  };

  const toggleStay = () => {
    const v = !stay; setStay(v);
    try { localStorage.setItem(STAY_KEY, v ? "1" : "0"); } catch { /* ignore */ }
  };
  const goHome = () => { const p = homeSpot(); setPos(p); save(p); };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const v = title.trim();
    if (!v || busy) return;
    setBusy(true); setNote(null);
    const r = await laterAddTask(v);
    setBusy(false);
    if (!r.ok) { setNote(r.error); return; }
    setTitle(""); setNote(t("added")); setBounce((b) => b + 1);
    void loadTasks(); router.refresh();
  };

  const rightSide = pos.x + SIZE / 2 > window.innerWidth / 2;
  const below = pos.y + SIZE / 2 < window.innerHeight * 0.45;
  const mood: LaterMood = say.kind === "remind" ? "worried" : say.kind === "quote" && say.n % 3 === 0 ? "excited" : "happy";
  const line = say.kind === "quote" ? t(`q${say.n}`) : say.kind === "remind" ? t("remind", { n: tasks?.due ?? 0 }) : t(`tip.${tipFor(path)}`);

  return (
    <div ref={box} data-testid="later-buddy" className="fixed z-40" style={{
      left: pos.x, top: pos.y, width: SIZE, height: SIZE,
      transition: walking ? `left ${WALK_MS}ms ease-in-out, top ${WALK_MS}ms ease-in-out` : dragging ? "none" : "left .2s, top .2s",
    }}>
      {open ? (
        <div role="dialog" aria-label={t("name")} data-testid="later-bubble"
          className={`later-bubble absolute max-h-[calc(100dvh-96px)] w-[min(300px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-line-strong bg-ink-900 p-4 shadow-2xl ${rightSide ? "right-0" : "left-0"} ${below ? "top-[calc(100%+8px)]" : "bottom-[calc(100%+8px)]"}`}>
          <div className="flex items-center justify-between gap-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-violet-3">{t("name")}</p>
            <div className="-mr-2 flex">
              <button type="button" onClick={toggleStay} aria-pressed={stay} aria-label={stay ? t("letWalk") : t("stay")} title={stay ? t("letWalk") : t("stay")} data-testid="later-stay"
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg">{stay ? <PinOff className="size-4" /> : <Pin className="size-4" />}</button>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("close")} className="grid size-9 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg"><X className="size-4" /></button>
            </div>
          </div>
          <p role="status" className="mt-1 text-[15px] font-medium leading-snug text-fg" data-testid="later-quote">{line}</p>

          {tasks?.items.length ? (
            <div className="mt-3" data-testid="later-tasks">
              <p className="text-[12px] font-medium text-muted">{t("unfinished")}</p>
              <ul className="mt-1.5 space-y-1">
                {tasks.items.map((k) => (
                  <li key={k.id} className="flex items-center gap-2 rounded-xl border border-line py-0.5 pl-2.5 pr-0.5">
                    <span className="min-w-0 flex-1 truncate text-[13px]">{k.title}</span>
                    {k.overdue ? <span className="shrink-0 text-[11px] font-medium text-z-orange">{t("late")}</span> : null}
                    <Link href={`/app/focus?task=${k.id}`} aria-label={t("startTask", { title: k.title })} title={t("start")} className="grid size-9 shrink-0 place-items-center rounded-lg text-violet-3 hover:bg-violet/10"><Play className="size-3.5" /></Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : tasks ? <p className="mt-3 text-[12.5px] text-muted">{t("allDone")}</p> : null}

          <form onSubmit={add} className="mt-3 flex gap-2">
            <label htmlFor="later-add" className="sr-only">{t("addLabel")}</label>
            <input id="later-add" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={t("addPlaceholder")}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-ink-850 px-3 text-[13px] text-fg placeholder:text-subtle focus:border-violet focus:outline-none" />
            <button type="submit" disabled={busy || !title.trim()} aria-label={t("add")} title={t("add")}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-line-strong text-fg-2 hover:text-fg disabled:opacity-40"><Plus className="size-4" /></button>
          </form>
          {note ? <p className="mt-1.5 text-[12px] text-muted" data-testid="later-note">{note}</p> : null}

          <div className="mt-3 flex gap-2">
            <Link href="/app/coach" className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-3 text-[13px] font-semibold text-on-accent transition hover:brightness-110">{t("talk")} <ArrowRight className="size-3.5" aria-hidden="true" /></Link>
            <button type="button" onClick={newQuote} aria-label={t("another")} title={t("another")}
              className="grid size-10 place-items-center rounded-xl border border-line-strong text-fg-2 hover:text-fg"><RefreshCw className="size-4" /></button>
          </div>
          <p className="mt-2.5 text-center text-[11.5px] text-subtle">{t("dragHint")} · <button type="button" onClick={goHome} className="underline underline-offset-2 hover:text-fg">{t("goHome")}</button></p>
        </div>
      ) : null}
      <button type="button" aria-label={t("aria")} aria-expanded={open} data-testid="later-button"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; setDragging(false); }}
        onKeyDown={onKey}
        className={`block touch-none select-none rounded-full p-0 drop-shadow-[0_8px_16px_rgba(217,74,34,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-2 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        style={walking === "left" ? { transform: "scaleX(-1)" } : undefined}>
        <span className={`block ${walking ? "later-walk" : dragging ? "later-held" : ""}`}>
          <Later size={SIZE} mood={open ? mood : dragging ? "excited" : "happy"} bounceKey={bounce} />
        </span>
      </button>
    </div>
  );
}
