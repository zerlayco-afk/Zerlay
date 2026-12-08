// Study helpers that work without AI. Pure functions, unit tested. Everything built here is labelled
// "made without AI" in the UI, so students know it comes from simple rules, not a model.

// Question types. `topic` is optional and groups results ("Fractions"). For "written" answers `answer` holds the
// model answer / rubric; they are never auto-scored without AI (the student checks them against the model answer).
type QBase = { prompt: string; explanation: string; topic?: string };
export type Question =
  | (QBase & { type: "mcq"; options: string[]; answer: number })
  | (QBase & { type: "short"; answer: string })
  | (QBase & { type: "tf"; answer: boolean })
  | (QBase & { type: "written"; answer: string });
export type QType = Question["type"];

/** What the browser may see: no answers, no explanations. */
export type PublicQuestion =
  | { type: "mcq"; prompt: string; options: string[]; topic?: string }
  | { type: "short" | "tf" | "written"; prompt: string; topic?: string };
export const publicQuestions = (qs: Question[]): PublicQuestion[] =>
  qs.map((q) => {
    const topic = q.topic ? { topic: q.topic } : {};
    return q.type === "mcq" ? { type: "mcq", prompt: q.prompt, options: q.options, ...topic } : { type: q.type, prompt: q.prompt, ...topic };
  });

/** Seeded shuffle so the same test is stable and tests are reproducible. */
export function shuffle<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let s = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Multiple-choice test from flashcards: the question is the card's front, the right option its back,
 * the wrong options are backs of other cards in the deck. Needs at least 4 cards with distinct answers.
 */
export function testFromCards(cards: { front: string; back: string }[], count: number, seed: number): Question[] {
  const uniq = cards.filter((c, i) => cards.findIndex((d) => norm(d.back) === norm(c.back)) === i);
  if (uniq.length < 4) return [];
  return shuffle(uniq, seed).slice(0, Math.min(count, uniq.length)).map((c, i) => {
    const wrong = shuffle(uniq.filter((d) => d !== c), seed + i + 1).slice(0, 3).map((d) => d.back);
    const options = shuffle([c.back, ...wrong], seed * 31 + i);
    return { type: "mcq" as const, prompt: c.front, options, answer: options.indexOf(c.back), explanation: `${c.front} → ${c.back}` };
  });
}

export function norm(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

const STOP = new Set("a an the of to in on and or is are was were be by for with as at it its this that from into than then".split(" "));

/**
 * Checks a short answer without AI: exact match after normalising, or at least 60% of the expected
 * answer's key words present. Deliberately simple; the UI says the check is word matching.
 */
export function matchShort(expected: string, given: string): boolean {
  const e = norm(expected), g = norm(given);
  if (!g) return false;
  if (e === g) return true;
  const words = e.split(" ").filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return false;
  const have = new Set(g.split(" "));
  return words.filter((w) => have.has(w)).length / words.length >= 0.6;
}

export type GradeResult = { correct: boolean; pending: boolean; answer: string; explanation: string; topic: string; feedback: string };
type WrittenCheck = (q: Extract<Question, { type: "written" }>, a: string, i: number) => { correct: boolean; feedback: string } | null;

/**
 * Scores objective answers exactly (multiple choice; true/false sent as 0 = true, 1 = false), short answers with
 * the given checker, and written answers with `written` (AI). Without a written grader they stay "pending":
 * left out of the score and total, so the score never pretends to judge an essay it did not read.
 */
export function grade(qs: Question[], answers: (number | string | null)[], short: (q: Extract<Question, { type: "short" }>, a: string) => boolean = (q, a) => matchShort(q.answer, a), written?: WrittenCheck) {
  const results: GradeResult[] = qs.map((q, i) => {
    const a = answers[i];
    const base = { explanation: q.explanation, topic: q.topic?.trim() || "", feedback: "" };
    if (q.type === "mcq") return { ...base, correct: typeof a === "number" && a === q.answer, pending: false, answer: q.options[q.answer] };
    if (q.type === "tf") return { ...base, correct: typeof a === "number" && (a === 0) === q.answer, pending: false, answer: q.answer ? "True" : "False" };
    if (q.type === "short") return { ...base, correct: typeof a === "string" && short(q, a), pending: false, answer: q.answer };
    const text = typeof a === "string" ? a.trim() : "";
    if (!text) return { ...base, correct: false, pending: false, answer: q.answer };
    const w = written ? written(q, text, i) : null;
    return w ? { ...base, correct: w.correct, pending: false, answer: q.answer, feedback: w.feedback } : { ...base, correct: false, pending: true, answer: q.answer };
  });
  const scored = results.filter((r) => !r.pending);
  return { results, score: scored.filter((r) => r.correct).length, total: scored.length, pending: results.length - scored.length };
}

export function sentences(text: string): string[] {
  return text.split(/\n\s*\n|\r?\n(?=\s*[-*•\d]|\s*\p{Lu})/u).flatMap((para) => para.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"«(])/u).map((s) => s.trim())).filter((s) => s.length >= 12);
}

/** Term/definition pairs from "Term - definition" lines or sentences like "Osmosis is the movement of...". */
export function extractTerms(text: string, max = 20): { term: string; definition: string }[] {
  const out: { term: string; definition: string }[] = [];
  const seen = new Set<string>();
  const add = (term: string, definition: string) => {
    term = term.trim().replace(/^[-*•\d.)\s]+/, ""); definition = definition.trim().replace(/[.;]$/, "");
    if (term.length < 2 || term.length > 60 || definition.length < 3 || term.split(" ").length > 6) return;
    const k = norm(term);
    if (seen.has(k) || out.length >= max) return;
    seen.add(k); out.push({ term, definition: definition.slice(0, 300) });
  };
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(.{2,60}?)\s*(?:\t|\s[-–—:]\s|:\s)\s*(.{3,})$/);
    if (m) add(m[1], m[2]);
  }
  for (const s of sentences(text)) {
    // Definitions only: "Osmosis is the movement...", "A ribosome is a ...", "Клетка — это ...".
    const m = s.match(/^(?:the |a |an )?([\p{L}][\p{L}\p{N}'-]*(?: [\p{L}\p{N}'-]+){0,2})\s+(?:is|are|means|refers to)\s+((?:a|an|the|one|any)\s.{6,})$/iu)
      ?? s.match(/^([\p{L}][\p{L}\p{N}'-]*(?: [\p{L}\p{N}'-]+){0,2})\s+(?:—|–|-)\s*(?:это|bu)\s+(.{6,})$/iu);
    if (m) add(m[1].charAt(0).toUpperCase() + m[1].slice(1), m[2]);
  }
  return out;
}

/** Notes without AI: the opening sentences as a summary, the longest informative sentences as key points. */
export function offlineNotes(text: string) {
  const ss = sentences(text);
  const summary = ss.slice(0, 3).join(" ").slice(0, 1200);
  const rest = ss.slice(3);
  const keyPoints = [...rest].sort((a, b) => b.length - a.length).slice(0, 6)
    .sort((a, b) => rest.indexOf(a) - rest.indexOf(b)).map((s) => s.slice(0, 300));
  return { summary, keyPoints, terms: extractTerms(text, 15) };
}
