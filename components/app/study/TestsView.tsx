"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Trash2 } from "lucide-react";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/app/ui";
import { createAiTest, createDeckTest, deleteTest } from "@/lib/actions/study";
import { AiStatus, SourceBadge } from "./AiBadge";

type T = { id: string; title: string; subject: string; source: "ai" | "deck"; count: number; attempts: number; best: number | null };

export function TestsView({ tests, decks, ai, demo }: { tests: T[]; decks: { id: string; title: string; cards: number }[]; ai: boolean; demo: boolean }) {
  const t = useTranslations("study.tests");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ topic: "", subject: "", material: "", count: 8, difficulty: "medium" as "easy" | "medium" | "hard", shortAnswers: false });
  const [deck, setDeck] = useState(decks.find((d) => d.cards >= 4)?.id ?? "");
  const [deckCount, setDeckCount] = useState(10);
  const off = !ai || demo;

  const go = (fn: () => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) { setError(r.error); return; }
    router.push(`/app/study/tests/${r.data.id}`);
  });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <AiStatus ai={ai} demo={demo} />
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("aiT")} subtitle={t("aiB")} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go(() => createAiTest(f)); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("topic")} htmlFor="t-topic"><Input id="t-topic" maxLength={200} placeholder={t("topicPh")} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} disabled={off} /></Field>
              <Field label={t("subject")} htmlFor="t-subject"><Input id="t-subject" maxLength={60} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} disabled={off} /></Field>
            </div>
            <Field label={t("material")} htmlFor="t-material" hint={t("materialHint")}><Textarea id="t-material" rows={4} maxLength={15000} value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} disabled={off} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("count")} htmlFor="t-count"><Select id="t-count" value={f.count} onChange={(e) => setF({ ...f, count: Number(e.target.value) })} disabled={off}>{[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Field label={t("difficulty")} htmlFor="t-diff"><Select id="t-diff" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value as typeof f.difficulty })} disabled={off}>{(["easy", "medium", "hard"] as const).map((d) => <option key={d} value={d}>{t(`diff.${d}`)}</option>)}</Select></Field>
            </div>
            <Toggle checked={f.shortAnswers} onChange={(v) => setF({ ...f, shortAnswers: v })} label={t("short")} description={t("shortHint")} disabled={off} />
            <Button type="submit" loading={pending} disabled={off}>{pending ? t("generating") : t("generate")}</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("deckT")} subtitle={t("deckB")} />
          {decks.some((d) => d.cards >= 4) ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go(() => createDeckTest(deck, deckCount)); }}>
              <Field label={t("deck")} htmlFor="t-deck"><Select id="t-deck" value={deck} onChange={(e) => setDeck(e.target.value)}>{decks.filter((d) => d.cards >= 4).map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards})</option>)}</Select></Field>
              <Field label={t("count")} htmlFor="t-dcount"><Select id="t-dcount" value={deckCount} onChange={(e) => setDeckCount(Number(e.target.value))}>{[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Button type="submit" variant="secondary" loading={pending}>{t("fromDeck")}</Button>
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
