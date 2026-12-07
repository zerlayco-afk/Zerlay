import "server-only";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL_FAST, callStructured, languageNote } from "./ai";
import type { Question } from "@/lib/study/offline";

/* All study AI goes through callStructured: server only, JSON-schema output, logged with tokens and cost. */

const STUDENT_RULES = `The users are students, some of them young teenagers. Keep everything age-appropriate, accurate and kind.
Never invent facts, sources, quotes or statistics; if you are not sure, say so. Do not ask for personal information.
If a student describes self-harm, abuse or a crisis, answer with care and tell them to talk to a trusted adult or local emergency services.`;

/* ------------------------------------------------------------------ tutor */
export type TutorMode = "explain" | "hint" | "check";
export const TutorSchema = z.object({ reply: z.string(), check_question: z.string() });
export type TutorOutput = z.infer<typeof TutorSchema>;
const tutorSchema = {
  type: "object", additionalProperties: false, required: ["reply", "check_question"],
  properties: {
    reply: { type: "string", description: "Your answer to the student. Plain text, short paragraphs or numbered steps. Use simple math notation like x^2 or (a+b)/2, no LaTeX, no markdown headings." },
    check_question: { type: "string", description: "One short question that checks the student understood, or an empty string if it would not help." },
  },
} as const;

const TUTOR = `You are the ZERLAY AI Tutor, a patient expert teacher for school and university subjects.
${STUDENT_RULES}

How you teach:
- Find out what the student already knows from the conversation and build on it. Use one concrete example.
- Explain step by step. Name the idea behind each step, not only the calculation.
- Check your own work before answering: redo arithmetic, test the answer against the question, and fix mistakes instead of presenting them.
- Point out the most common mistake for this kind of problem when it helps.
- Homework and tests: help the student learn to do it. For essays or graded assignments, help plan, outline, explain and give feedback; do not write the whole thing for them to hand in.
- Keep replies focused: usually under 180 words, longer only for a worked solution the student asked for.
- Remember the earlier messages and follow up on them instead of repeating yourself.`;

const MODE: Record<TutorMode, string> = {
  explain: "Mode: EXPLAIN. Teach the concept or show a full worked solution with reasons for each step.",
  hint: "Mode: HINT. Do not give the final answer. Ask one guiding question or give the smallest useful hint, so the student takes the next step themselves. If they are completely stuck after a few hints, show only the next step.",
  check: "Mode: CHECK MY ANSWER. The student shows their work or answer. Say clearly whether it is right. If not, point to the first wrong step and why, and let them try again before giving the correct answer.",
};

export async function runTutor(o: { userId: string; subject: string; mode: TutorMode; history: { role: "user" | "assistant"; content: string }[]; message: string; locale?: string }) {
  const messages: Anthropic.Beta.BetaMessageParam[] = [...o.history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: o.message }];
  while (messages.length && messages[0].role !== "user") messages.shift();
  return callStructured<TutorOutput>({
    userId: o.userId, kind: `tutor_${o.mode}`, messages, schema: tutorSchema as unknown as Record<string, unknown>, maxTokens: 6000, effort: "medium",
    system: [
      { type: "text", text: TUTOR, cache_control: { type: "ephemeral" } },
      { type: "text", text: `${MODE[o.mode]}${o.subject ? `\nSubject: ${o.subject}.` : ""}${languageNote(o.locale)}` },
    ],
    parse: (v) => TutorSchema.parse(v),
  });
}

/* ------------------------------------------------------------------ practice tests */
const GenQ = z.object({
  type: z.enum(["mcq", "short"]), prompt: z.string().min(1), options: z.array(z.string()), answer_index: z.number().int(), answer: z.string(), explanation: z.string(),
});
const GenTest = z.object({ title: z.string(), questions: z.array(GenQ) });
const testSchema = {
  type: "object", additionalProperties: false, required: ["title", "questions"],
  properties: {
    title: { type: "string", description: "Short test title, under 60 characters." },
    questions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["type", "prompt", "options", "answer_index", "answer", "explanation"],
        properties: {
          type: { type: "string", enum: ["mcq", "short"] },
          prompt: { type: "string", description: "The question, self-contained." },
          options: { type: "array", items: { type: "string" }, description: "Exactly 4 options for mcq, empty for short." },
          answer_index: { type: "integer", description: "0-based index of the correct option for mcq, -1 for short." },
          answer: { type: "string", description: "For short: the model answer in a few words. For mcq: the correct option's text." },
          explanation: { type: "string", description: "One or two sentences on why the answer is right." },
        },
      },
    },
  },
} as const;

/** Keeps only well-formed questions: 4 distinct options with a valid index, or a short answer with a model answer. */
export function cleanQuestions(raw: z.infer<typeof GenQ>[], max: number): Question[] {
  const out: Question[] = [];
  for (const q of raw) {
    const prompt = q.prompt.trim().slice(0, 600), explanation = q.explanation.trim().slice(0, 600);
    if (!prompt) continue;
    if (q.type === "mcq") {
      const options = q.options.map((x) => x.trim().slice(0, 300));
      if (options.length !== 4 || new Set(options.map((x) => x.toLowerCase())).size !== 4 || options.some((x) => !x)) continue;
      if (q.answer_index < 0 || q.answer_index > 3) continue;
      out.push({ type: "mcq", prompt, options, answer: q.answer_index, explanation });
    } else {
      const answer = q.answer.trim().slice(0, 300);
      if (!answer) continue;
      out.push({ type: "short", prompt, answer, explanation });
    }
    if (out.length >= max) break;
  }
  return out;
}

export async function generateTest(o: { userId: string; topic: string; material: string; count: number; difficulty: "easy" | "medium" | "hard"; shortAnswers: boolean; locale?: string }) {
  const r = await callStructured<z.infer<typeof GenTest>>({
    userId: o.userId, kind: "practice_test", schema: testSchema as unknown as Record<string, unknown>, maxTokens: 12000, effort: "medium",
    system: [{ type: "text", text: `You write practice tests for students. ${STUDENT_RULES}
Rules: test understanding, not trivia. Every question has exactly one correct answer that is certainly right; double-check it.
Wrong options must be plausible (common misconceptions), similar in length to the right one, never "all of the above".
Spread the correct option position across A–D. If study material is given, ask only about that material.${languageNote(o.locale)}` }],
    messages: [{ role: "user", content: `Topic: ${o.topic || "(from the material)"}\nDifficulty: ${o.difficulty}\nQuestions: ${o.count}${o.shortAnswers ? " (about a third short-answer, the rest multiple choice)" : " (all multiple choice)"}\n${o.material ? `\nStudy material:\n"""\n${o.material}\n"""` : ""}` }],
    parse: (v) => GenTest.parse(v),
  });
  return { refused: r.refused, title: r.data?.title.slice(0, 120) ?? "", questions: r.data ? cleanQuestions(r.data.questions, o.count) : [] };
}

const GradeOut = z.object({ results: z.array(z.object({ index: z.number().int(), correct: z.boolean(), feedback: z.string() })) });
const gradeSchema = {
  type: "object", additionalProperties: false, required: ["results"],
  properties: { results: { type: "array", items: { type: "object", additionalProperties: false, required: ["index", "correct", "feedback"], properties: { index: { type: "integer" }, correct: { type: "boolean" }, feedback: { type: "string", description: "One short sentence for the student." } } } } },
} as const;

/** Grades short answers by meaning (spelling and wording don't matter). Returns null if the model gave no usable result. */
export async function gradeShortAnswers(userId: string, items: { index: number; prompt: string; expected: string; given: string }[], locale?: string) {
  if (!items.length) return new Map<number, { correct: boolean; feedback: string }>();
  const r = await callStructured<z.infer<typeof GradeOut>>({
    userId, kind: "grade_short", model: AI_MODEL_FAST, schema: gradeSchema as unknown as Record<string, unknown>, maxTokens: 3000,
    system: [{ type: "text", text: `You grade students' short answers against a model answer. Accept answers that mean the same thing, even with spelling mistakes or different wording. Mark wrong if a key part is missing or incorrect. Be fair and brief.${languageNote(locale)}` }],
    messages: [{ role: "user", content: items.map((i) => `#${i.index}\nQuestion: ${i.prompt}\nModel answer: ${i.expected}\nStudent answer: ${i.given || "(blank)"}`).join("\n\n") }],
    parse: (v) => GradeOut.parse(v),
  });
  if (!r.data) return null;
  return new Map(r.data.results.filter((x) => items.some((i) => i.index === x.index)).map((x) => [x.index, { correct: x.correct, feedback: x.feedback.slice(0, 300) }]));
}

/* ------------------------------------------------------------------ notes and cards from text */
const NotesOut = z.object({ title: z.string(), summary: z.string(), key_points: z.array(z.string()), terms: z.array(z.object({ term: z.string(), definition: z.string() })) });
const notesSchema = {
  type: "object", additionalProperties: false, required: ["title", "summary", "key_points", "terms"],
  properties: {
    title: { type: "string", description: "Short title for these notes." },
    summary: { type: "string", description: "3-5 sentence summary in plain words." },
    key_points: { type: "array", items: { type: "string" }, description: "5-10 key points, one idea each." },
    terms: { type: "array", items: { type: "object", additionalProperties: false, required: ["term", "definition"], properties: { term: { type: "string" }, definition: { type: "string" } } }, description: "Important terms with short definitions taken from the text." },
  },
} as const;

export async function generateNotes(userId: string, text: string, locale?: string) {
  const r = await callStructured<z.infer<typeof NotesOut>>({
    userId, kind: "notes", schema: notesSchema as unknown as Record<string, unknown>, maxTokens: 6000,
    system: [{ type: "text", text: `You turn study material into clear revision notes for a student. Use only what the text says; do not add outside facts. ${STUDENT_RULES}${languageNote(locale)}` }],
    messages: [{ role: "user", content: `Material:\n"""\n${text}\n"""` }],
    parse: (v) => NotesOut.parse(v),
  });
  if (!r.data) return { refused: r.refused, notes: null };
  const d = r.data;
  return {
    refused: false,
    notes: {
      title: d.title.trim().slice(0, 120) || "Notes",
      summary: d.summary.trim().slice(0, 4000),
      keyPoints: d.key_points.map((k) => k.trim().slice(0, 400)).filter(Boolean).slice(0, 12),
      terms: d.terms.map((t) => ({ term: t.term.trim().slice(0, 120), definition: t.definition.trim().slice(0, 500) })).filter((t) => t.term && t.definition).slice(0, 30),
    },
  };
}

const CardsOut = z.object({ cards: z.array(z.object({ front: z.string(), back: z.string() })) });
const cardsSchema = {
  type: "object", additionalProperties: false, required: ["cards"],
  properties: { cards: { type: "array", items: { type: "object", additionalProperties: false, required: ["front", "back"], properties: { front: { type: "string", description: "A specific question or term, under 140 characters." }, back: { type: "string", description: "The answer, short enough to recall (under 200 characters)." } } } } },
} as const;

export async function generateCards(userId: string, text: string, count: number, locale?: string) {
  const r = await callStructured<z.infer<typeof CardsOut>>({
    userId, kind: "cards", schema: cardsSchema as unknown as Record<string, unknown>, maxTokens: 6000,
    system: [{ type: "text", text: `You make flashcards for spaced repetition from study material. One fact per card, a clear question on the front, a short exact answer on the back. Cover the most important ideas first. Use only the material. ${STUDENT_RULES}${languageNote(locale)}` }],
    messages: [{ role: "user", content: `Make up to ${count} flashcards.\nMaterial:\n"""\n${text}\n"""` }],
    parse: (v) => CardsOut.parse(v),
  });
  return { refused: r.refused, cards: (r.data?.cards ?? []).map((c) => ({ front: c.front.trim().slice(0, 500), back: c.back.trim().slice(0, 1000) })).filter((c) => c.front && c.back).slice(0, count) };
}
