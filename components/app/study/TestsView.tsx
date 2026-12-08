"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Trash2 } from "lucide-react";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/app/ui";
import { createAiTest, createDeckTest, deleteTest } from "@/lib/actions/study";
import { AiStatus, SourceBadge } from "./AiBadge";
import { PdfPicker } from "./PdfPicker";
import { PlanLock } from "@/components/app/PlanLock";

type QT = "mcq" | "tf" | "short" | "written";
type Src = "topic" | "text" | "note" | "weak";

type T = { id: string; title: string; subject: string; source: "ai" | "deck" | "text"; count: number; attempts: number; best: number | null };

type PlanInfo = { name: string; weekly: number; used: number; doc: boolean; weak: boolean };
export function TestsView({ tests, decks, notes, weak, ai, demo, plan }: { tests: T[]; decks: { id: string; title: string; cards: number }[]; notes: { id: string; title: string }[]; weak: string[]; ai: boolean; demo: boolean; plan: PlanInfo }) {
  const t = useTranslations("study.tests");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ topic: "", subject: "", material: "", count: 8, difficulty: "medium" as "easy" | "medium" | "hard", timeLimit: 0 });
  const [src, setSrc] = useState<Src>("topic");
  const [noteId, setNoteId] = useState(notes[0]?.id ?? "");
  const [types, setTypes] = useState<QT[]>(["mcq"]);
  useEffect(() => { if (window.location.hash === "#weak") setSrc("weak"); }, []);
  const [deck, setDeck] = useState(decks.find((d) => d.cards >= 4)?.id ?? "");
  const [deckCount, setDeckCount] = useState(10);
  const off = !ai || demo;
  const locked = (src === "text" || src === "note") && !plan.doc ? "Gold" : src === "weak" && !plan.weak ? "Gold" : null;
  const full = plan.used >= plan.weekly;
  const toggleType = (q: QT) => setTypes((ts) => (ts.includes(q) ? (ts.length > 1 ? ts.filter((x) => x !== q) : ts) : [...ts, q]));
  const submitAi = () => go(() => createAiTest({
    topic: src === "note" ? "" : f.topic, subject: f.subject, material: src === "text" ? f.material : "", noteId: src === "note" ? noteId || null : null,
    weakTopics: src === "weak", count: f.count, difficulty: f.difficulty, types: off ? ["mcq"] : types, timeLimit: f.timeLimit || null,
  }));

  const go = (fn: () => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) { setError(r.error); return; }
    router.push(`/app/study/tests/${r.data.id}`);
  });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={<Link href="/app/study/tests/history" className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-[13px] text-fg hover:border-line-strong">{t("historyLink")}</Link>} />
      <AiStatus ai={ai} demo={demo} />
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}
      <p className={`mb-4 text-[13px] ${full ? "text-z-orange" : "text-muted"}`} data-testid="tests-week">{t("weekUsed", { used: plan.used, max: plan.weekly, plan: plan.name })}</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("aiT")} subtitle={off ? t("aiBOff") : t("aiB")} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitAi(); }}>
            <div role="radiogroup" aria-label={t("source")} className="flex flex-wrap gap-2">
              {(["topic", "text", "note", "weak"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={src === k} onClick={() => setSrc(k)}
                  className={`h-9 rounded-full border px-3.5 text-[13px] ${src === k ? "border-violet/50 bg-violet/12 font-medium text-fg" : "border-line text-fg-2 hover:border-line-strong"}`}>{t(`src.${k}`)}</button>
              ))}
            </div>
            {src === "topic" || src === "text" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("topic")} htmlFor="t-topic"><Input id="t-topic" maxLength={200} placeholder={t("topicPh")} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
                <Field label={t("subject")} htmlFor="t-subject"><Input id="t-subject" maxLength={60} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
              </div>
            ) : null}
            {locked ? <PlanLock plan={locked} /> : null}
            {src === "text" && !locked ? (
              <>
                <Field label={t("material")} htmlFor="t-material" hint={t("materialHint")}><Textarea id="t-material" rows={4} maxLength={30000} value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} /></Field>
                <PdfPicker id="t-pdf" onText={(text) => setF((x) => ({ ...x, material: text }))} />
              </>
            ) : null}
            {src === "note" && !locked ? (notes.length
              ? <Field label={t("note")} htmlFor="t-note"><Select id="t-note" value={noteId} onChange={(e) => setNoteId(e.target.value)}>{notes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}</Select></Field>
              : <p className="text-[14px] text-muted">{t("noNotes")} <Link href="/app/study/notes" className="text-violet-3 underline">{t("toNotes")}</Link></p>) : null}
            {src === "weak" && !locked ? <p className="text-[14px] text-fg-2" data-testid="weak-list">{weak.length ? t("weakList", { topics: weak.join(", ") }) : t("noWeak")}</p> : null}
            {!off ? (
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-fg">{t("types")}</legend>
                <div className="flex flex-wrap gap-2">
                  {(["mcq", "tf", "short", "written"] as const).map((q) => (
                    <label key={q} className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] ${types.includes(q) ? "border-violet/50 bg-violet/12 text-fg" : "border-line text-fg-2"}`}>
                      <input type="checkbox" name="qtype" value={q} className="accent-violet" checked={types.includes(q)} onChange={() => toggleType(q)} />{t(`qt.${q}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : <p className="text-[13px] text-muted" role="note">{t("offlineHint")}</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label={t("count")} htmlFor="t-count"><Select id="t-count" value={f.count} onChange={(e) => setF({ ...f, count: Number(e.target.value) })}>{[5, 8, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Field label={t("difficulty")} htmlFor="t-diff"><Select id="t-diff" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value as typeof f.difficulty })} disabled={off}>{(["easy", "medium", "hard"] as const).map((d) => <option key={d} value={d}>{t(`diff.${d}`)}</option>)}</Select></Field>
              <Field label={t("timer")} htmlFor="t-timer"><Select id="t-timer" value={f.timeLimit} onChange={(e) => setF({ ...f, timeLimit: Number(e.target.value) })}>{[0, 5, 10, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n ? t("minutes", { n }) : t("noTimer")}</option>)}</Select></Field>
            </div>
            <Button type="submit" loading={pending} disabled={(src === "note" && !notes.length) || !!locked || full}>{pending ? t("generating") : off ? t("generateOffline") : t("generate")}</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("deckT")} subtitle={t("deckB")} />
          {decks.some((d) => d.cards >= 4) ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go(() => createDeckTest(deck, deckCount)); }}>
              <Field label={t("deck")} htmlFor="t-deck"><Select id="t-deck" value={deck} onChange={(e) => setDeck(e.target.value)}>{decks.filter((d) => d.cards >= 4).map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards})</option>)}</Select></Field>
              <Field label={t("count")} htmlFor="t-dcount"><Select id="t-dcount" value={deckCount} onChange={(e) => setDeckCount(Number(e.target.value))}>{[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Button type="submit" variant="secondary" loading={pending} disabled={full}>{t("fromDeck")}</Button>
            </form>
          ) : <p className="text-[14px] text-muted">{t("needDeck")} <Link href="/app/flashcards" className="text-violet-3 underline">{t("toDecks")}</Link></p>}
        </Card>
      </div>

      <Card className="mt-5 p-5 sm:p-6">
        <CardHeader title={t("yours")} />
        {tests.length === 0 ? <EmptyState icon={<ClipboardCheck className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} /> : (
          <ul className="divide-y divide-line">
            {tests.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-3">
                <Link href={`/app/study/tests/${x.id}`} className="min-w-0 flex-1 hover:underline">
                  <p className="truncate text-[14px] font-medium text-fg">{x.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                    <SourceBadge source={x.source} />
                    <span>{t("meta", { n: x.count, attempts: x.attempts })}</span>
                    {x.best !== null ? <span>{t("best", { pct: x.best })}</span> : null}
                  </p>
                </Link>
                <Button size="sm" variant="ghost" aria-label={`${t("delete")}: ${x.title}`} onClick={() => start(async () => { const r = await deleteTest(x.id); if (!r.ok) setError(r.error); else router.refresh(); })}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
