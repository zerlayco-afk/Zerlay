"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlanLock } from "@/components/app/PlanLock";
import { Send, Trash2 } from "lucide-react";
import { Alert, Button, Card, Input, PageHeader, Select, Textarea } from "@/components/app/ui";
import { clearTutor, sendTutorMessage } from "@/lib/actions/study";
import { AiStatus } from "./AiBadge";

type Msg = { id: string; role: "user" | "assistant"; content: string };
const MODES = ["explain", "hint", "check", "practice", "next"] as const;
const LEVELS = ["beginner", "standard", "advanced"] as const;

export function TutorChat({ history, ai, demo, advanced = true }: { history: (Msg & { subject: string })[]; ai: boolean; demo: boolean; advanced?: boolean }) {
  const t = useTranslations("study.tutor");
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(history);
  const [subject, setSubject] = useState(history.at(-1)?.subject ?? "");
  const [mode, setMode] = useState<(typeof MODES)[number]>("explain");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("standard");
  // The level is a per-device preference (not sent anywhere except with each tutor message).
  useEffect(() => { try { const v = localStorage.getItem("zerlay-tutor-level"); if (v && (LEVELS as readonly string[]).includes(v) && (advanced || v !== "advanced")) setLevel(v as typeof level); } catch { /* storage blocked */ } }, []);
  const pickLevel = (v: typeof level) => { setLevel(v); try { localStorage.setItem("zerlay-tutor-level", v); } catch { /* storage blocked */ } };
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const off = !ai || demo;

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length, pending]);

  const send = () => {
    const message = text.trim();
    if (!message || pending) return;
    setError(null);
    setMsgs((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: message }]);
    setText("");
    start(async () => {
      const r = await sendTutorMessage({ subject, mode, level, message });
      if (!r.ok) { setError(r.error); setMsgs((m) => m.slice(0, -1)); setText(message); return; }
      setMsgs((m) => [...m, { id: `local-a-${Date.now()}`, role: "assistant", content: r.data.reply }]);
    });
  };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")}
        actions={msgs.length ? <Button variant="ghost" onClick={() => start(async () => { const r = await clearTutor(); if (r.ok) { setMsgs([]); router.refresh(); } })}><Trash2 className="size-4" aria-hidden="true" />{t("clear")}</Button> : null} />
      <AiStatus ai={ai} demo={demo} />
      <Card className="flex min-h-[420px] flex-col p-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5" aria-live="polite">
          {msgs.length === 0 ? (
            <div className="py-8 text-center text-[14px] text-muted">
              <p className="font-medium text-fg-2">{t("emptyT")}</p>
              <p className="mt-1">{t("emptyB")}</p>
              <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
                {(["ex1", "ex2", "ex3"] as const).map((k) => (
                  <li key={k}><button type="button" disabled={off} onClick={() => setText(t(k))} className="rounded-full border border-line px-3 py-1.5 text-[12.5px] text-fg-2 hover:border-violet/40 disabled:opacity-50">{t(k)}</button></li>
                ))}
              </ul>
            </div>
          ) : msgs.map((m) => (
            <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed ${m.role === "user" ? "bg-violet/15 text-fg" : "border border-line bg-fg/[0.03] text-fg"}`}>
                <span className="sr-only">{m.role === "user" ? t("you") : t("tutor")}: </span>{m.content}
              </p>
            </div>
          ))}
          {pending ? <p className="text-[13px] text-muted">{t("thinking")}</p> : null}
          <div ref={end} />
        </div>
        <form className="space-y-2 border-t border-line p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <Input aria-label={t("subject")} placeholder={t("subjectPh")} maxLength={60} value={subject} onChange={(e) => setSubject(e.target.value)} className="!w-auto min-w-0 flex-1 sm:max-w-[220px]" disabled={off} />
            <Select aria-label={t("mode")} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="!w-auto" disabled={off}>
              {MODES.map((m) => { const lock = !advanced && (m === "practice" || m === "next"); return <option key={m} value={m} disabled={lock}>{t(`modes.${m}`)}{lock ? " · Gold" : ""}</option>; })}
            </Select>
            <Select aria-label={t("level")} value={level} onChange={(e) => pickLevel(e.target.value as typeof level)} className="!w-auto" disabled={off}>
              {LEVELS.map((l) => { const lock = !advanced && l === "advanced"; return <option key={l} value={l} disabled={lock}>{t(`levels.${l}`)}{lock ? " · Gold" : ""}</option>; })}
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Textarea aria-label={t("message")} rows={2} maxLength={4000} placeholder={t("messagePh")} value={text} disabled={off}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <Button type="submit" aria-label={t("send")} loading={pending} disabled={off || !text.trim()}><Send className="size-4" aria-hidden="true" /></Button>
          </div>
          <p className="text-[12px] text-muted">{t(`modeHint.${mode}`)} {t("privacy")}</p>
          {!advanced && !off ? <PlanLock plan="Gold" className="!text-[12px]" /> : null}
        </form>
      </Card>
    </>
  );
}
