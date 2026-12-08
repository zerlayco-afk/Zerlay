import "server-only";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL_FAST, callStructured, languageNote } from "./ai";
import type { QType, Question } from "@/lib/study/offline";

/* All study AI goes through callStructured: server only, JSON-schema output, logged with tokens and cost. */

const STUDENT_RULES = `The users are students, some of them young teenagers. Keep everything age-appropriate, accurate and kind.
Never invent facts, sources, quotes or statistics; if you are not sure, say so. Do not ask for personal information.
If a student describes self-harm, abuse or a crisis, answer with care and tell them to talk to a trusted adult or local emergency services.`;

/* ------------------------------------------------------------------ tutor */
export type TutorMode = "explain" | "hint" | "check" | "practice" | "next";
export type TutorLevel = "beginner" | "standard" | "advanced";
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
  practice: "Mode: PRACTICE. Give the student ONE new exercise on the topic, matched to their level, with no solution. Put the exercise in the reply. When they answer in a later message, check it like CHECK mode and then offer the next exercise, a little harder if they got it right.",
  next: "Mode: WHAT NEXT. Suggest what the student should study next and why, in 3-5 short numbered steps, starting with their weak topics if any are listed. Each step names a concrete action in ZERLAY (flashcards, a practice test on a topic, a tutor practice exercise) and takes 10-30 minutes.",
};

const LEVEL: Record<TutorLevel, string> = {
  beginner: "Student level: BEGINNER. Use everyday words, define every term, one small step at a time, and a simple example first.",
  standard: "Student level: STANDARD. Normal school level: name the method, show the key steps, explain the terms that matter.",
  advanced: "Student level: ADVANCED. Be concise and precise, use proper terms, skip the basics, and mention edge cases or a deeper connection when useful.",
};

export async function runTutor(o: { userId: string; subject: string; mode: TutorMode; level?: TutorLevel; weakTopics?: string[]; history: { role: "user" | "assistant"; content: string }[]; message: string; locale?: string }) {
  const messages: Anthropic.Beta.BetaMessageParam[] = [...o.history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: o.message }];
  while (messages.length && messages[0].role !== "user") messages.shift();
  return callStructured<TutorOutput>({
    userId: o.userId, kind: `tutor_${o.mode}`, messages, schema: tutorSchema as unknown as Record<string, unknown>, maxTokens: 6000, effort: "medium",
    system: [
      { type: "text", text: TUTOR, cache_control: { type: "ephemeral" } },
      { type: "text", text: `${MODE[o.mode]}\n${LEVEL[o.level ?? "standard"]}${o.subject ? `\nSubject: ${o.subject}.` : ""}${o.weakTopics?.length ? `\nWeak topics from the student's recent practice tests (lowest scores first): ${o.weakTopics.join("; ")}.` : ""}${languageNote(o.locale)}` },
    ],
    parse: (v) => TutorSchema.parse(v),
  });
}

/* ------------------------------------------------------------------ practice tests */
const GenQ = z.object({
  type: z.enum(["mcq", "tf", "short", "written"]), topic: z.string(), prompt: z.string().min(1), options: z.array(z.string()),
  answer_index: z.number().int(), answer: z.string(), explanation: z.string(),
});
const GenTest = z.object({ title: z.string(), questions: z.array(GenQ) });
const testSchema = {
  type: "object", additionalProperties: false, required: ["title", "questions"],
  properties: {
    title: { type: "string", description: "Short test title, under 60 characters." },
    questions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["type", "topic", "prompt", "options", "answer_index", "answer", "explanation"],
        properties: {
          type: { type: "string", enum: ["mcq", "tf", "short", "written"] },
          topic: { type: "string", description: "The sub-topic this question tests, 1-4 words (e.g. \"Fractions\"). Reuse the same wording for questions on the same sub-topic." },
          prompt: { type: "string", description: "The question, self-contained. For tf: a statement that is clearly true or clearly false." },
          options: { type: "array", items: { type: "string" }, description: "Exactly 4 options for mcq, empty otherwise." },
          answer_index: { type: "integer", description: "mcq: 0-based index of the correct option. tf: 1 if the statement is true, 0 if false. short/written: -1." },
          answer: { type: "string", description: "mcq: the correct option's text. tf: \"True\" or \"False\". short: the model answer in a few words. written: a model answer plus the 2-4 points a good answer must contain (the marking rubric)." },
          explanation: { type: "string", description: "One or two sentences on why the answer is right." },
        },
      },
    },
  },
} as const;

/** Keeps only well-formed questions of the allowed types. */
export function cleanQuestions(raw: z.infer<typeof GenQ>[], max: number, types: QType[] = ["mcq", "short"]): Question[] {
  const out: Question[] = [];
  for (const q of raw) {
    if (!types.includes(q.type)) continue;
    const prompt = q.prompt.trim().slice(0, 600), explanation = q.explanation.trim().slice(0, 600);
    const topic = q.topic.trim().slice(0, 60) || undefined;
    if (!prompt) continue;
    if (q.type === "mcq") {
      const options = q.options.map((x) => x.trim().slice(0, 300));
      if (options.length !== 4 || new Set(options.map((x) => x.toLowerCase())).size !== 4 || options.some((x) => !x)) continue;
      if (q.answer_index < 0 || q.answer_index > 3) continue;
      out.push({ type: "mcq", prompt, options, answer: q.answer_index, explanation, topic });
    } else if (q.type === "tf") {
      if (q.answer_index !== 0 && q.answer_index !== 1) continue;
      out.push({ type: "tf", prompt, answer: q.answer_index === 1, explanation, topic });
    } else {
      const answer = q.answer.trim().slice(0, q.type === "written" ? 1500 : 300);
      if (!answer) continue;
      out.push({ type: q.type, prompt, answer, explanation, topic });
    }
    if (out.length >= max) break;
  }
  return out;
}

const TYPE_LABEL: Record<QType, string> = { mcq: "multiple choice (4 options)", tf: "true/false", short: "short answer (a word or phrase)", written: "written answer (a few sentences, graded with a rubric)" };

export async function generateTest(o: { userId: string; topic: string; material: string; count: number; difficulty: "easy" | "medium" | "hard"; types: QType[]; focusTopics?: string[]; locale?: string }) {
  const types = o.types.length ? o.types : (["mcq"] as QType[]);
  const r = await callStructured<z.infer<typeof GenTest>>({
    userId: o.userId, kind: "practice_test", schema: testSchema as unknown as Record<string, unknown>, maxTokens: 16000, effort: "medium",
    system: [{ type: "text", text: `You write practice tests for students. ${STUDENT_RULES}
Rules: test understanding, not trivia. Every question has exactly one correct answer that is certainly right; double-check it.
Wrong options must be plausible (common misconceptions), similar in length to the right one, never "all of the above".
Spread the correct option position across A-D, and mix true and false statements. Give every question a short sub-topic label.
If study material is given, ask only about that material.${languageNote(o.locale)}` }],
    messages: [{ role: "user", content: `Topic: ${o.topic || "(from the material)"}\nDifficulty: ${o.difficulty}\nQuestions: ${o.count}\nQuestion types, mixed roughly evenly: ${types.map((t) => TYPE_LABEL[t]).join("; ")}${o.focusTopics?.length ? `\nFocus on these weak sub-topics of the student: ${o.focusTopics.join("; ")}` : ""}\n${o.material ? `\nStudy material:\n"""\n${o.material}\n"""` : ""}` }],
    parse: (v) => GenTest.parse(v),
  });
  return { refused: r.refused, title: r.data?.title.slice(0, 120) ?? "", questions: r.data ? cleanQuestions(r.data.questions, o.count, types) : [] };
}

const WrittenOut = z.object({ results: z.array(z.object({ index: z.number().int(), correct: z.boolean(), feedback: z.string() })) });

/** Grades written answers against the model answer and rubric. Returns null if the model gave no usable result. */
export async function gradeWritten(userId: string, items: { index: number; prompt: string; rubric: string; given: string }[], locale?: string) {
  if (!items.length) return { cached: true, grades: new Map<number, { correct: boolean; feedback: string }>() };
  const r = await callStructured<z.infer<typeof WrittenOut>>({
    userId, kind: "grade_written", model: AI_MODEL_FAST, cache: true, schema: gradeSchema as unknown as Record<string, unknown>, maxTokens: 4000, effort: "low",
    system: [{ type: "text", text: `You mark students' written answers against a model answer and rubric. Mark "correct" only if the answer covers the rubric's key points accurately; wording and spelling do not matter. Feedback: 1-3 short sentences, kind and specific: what was good and the one most important missing or wrong point. ${STUDENT_RULES}${languageNote(locale)}` }],
    messages: [{ role: "user", content: items.map((i) => `#${i.index}\nQuestion: ${i.prompt}\nModel answer and rubric: ${i.rubric}\nStudent answer: ${i.given}`).join("\n\n") }],
    parse: (v) => WrittenOut.parse(v),
  });
  if (!r.data) return null;
  return { cached: !!r.cached, grades: new Map(r.data.results.filter((x) => items.some((i) => i.index === x.index)).map((x) => [x.index, { correct: x.correct, feedback: x.feedback.slice(0, 400) }])) };
}

const GradeOut = z.object({ results: z.array(z.object({ index: z.number().int(), correct: z.boolean(), feedback: z.string() })) });
const gradeSchema = {
  type: "object", additionalProperties: false, required: ["results"],
  properties: { results: { type: "array", items: { type: "object", additionalProperties: false, required: ["index", "correct", "feedback"], properties: { index: { type: "integer" }, correct: { type: "boolean" }, feedback: { type: "string", description: "One short sentence for the student." } } } } },
} as const;

/** Grades short answers by meaning (spelling and wording don't matter). Returns null if the model gave no usable result. */
export async function gradeShortAnswers(userId: string, items: { index: number; prompt: string; expected: string; given: string }[], locale?: string) {
  if (!items.length) return { cached: true, grades: new Map<number, { correct: boolean; feedback: string }>() };
  const r = await callStructured<z.infer<typeof GradeOut>>({
    userId, kind: "grade_short", model: AI_MODEL_FAST, cache: true, schema: gradeSchema as unknown as Record<string, unknown>, maxTokens: 3000,
    system: [{ type: "text", text: `You grade students' short answers against a model answer. Accept answers that mean the same thing, even with spelling mistakes or different wording. Mark wrong if a key part is missing or incorrect. Be fair and brief.${languageNote(locale)}` }],
    messages: [{ role: "user", content: items.map((i) => `#${i.index}\nQuestion: ${i.prompt}\nModel answer: ${i.expected}\nStudent answer: ${i.given || "(blank)"}`).join("\n\n") }],
    parse: (v) => GradeOut.parse(v),
  });
  if (!r.data) return null;
  return { cached: !!r.cached, grades: new Map(r.data.results.filter((x) => items.some((i) => i.index === x.index)).map((x) => [x.index, { correct: x.correct, feedback: x.feedback.slice(0, 300) }])) };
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
    userId, kind: "notes", cache: true, schema: notesSchema as unknown as Record<string, unknown>, maxTokens: 6000,
    system: [{ type: "text", text: `You turn study material into clear revision notes for a student. Use only what the text says; do not add outside facts. ${STUDENT_RULES}${languageNote(locale)}` }],
    messages: [{ role: "user", content: `Material:\n"""\n${text}\n"""` }],
    parse: (v) => NotesOut.parse(v),
  });
  if (!r.data) return { refused: r.refused, cached: false, notes: null };
  const d = r.data;
  return {
    refused: false,
    cached: !!r.cached,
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
    userId, kind: "cards", cache: true, schema: cardsSchema as unknown as Record<string, unknown>, maxTokens: 6000,
    system: [{ type: "text", text: `You make flashcards for spaced repetition from study material. One fact per card, a clear question on the front, a short exact answer on the back. Cover the most important ideas first. Use only the material. ${STUDENT_RULES}${languageNote(locale)}` }],
    messages: [{ role: "user", content: `Make up to ${count} flashcards.\nMaterial:\n"""\n${text}\n"""` }],
    parse: (v) => CardsOut.parse(v),
  });
  return { refused: r.refused, cached: !!r.cached, cards: (r.data?.cards ?? []).map((c) => ({ front: c.front.trim().slice(0, 500), back: c.back.trim().slice(0, 1000) })).filter((c) => c.front && c.back).slice(0, count) };
}
