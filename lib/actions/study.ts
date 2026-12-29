"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser, noAccount } from "@/lib/server/auth";
import { getEntitlements, requireFeature } from "@/lib/server/entitlements";
import { rateLimit } from "@/lib/server/rate-limit";
import { aiConfigured, logAi, refundQuota, takeQuota } from "@/lib/server/ai";
import { generateCards, generateNotes, generateTest, gradeShortAnswers, gradeWritten, runTutor, type TutorLevel, type TutorMode } from "@/lib/server/study-ai";
import { localDay } from "@/lib/server/time";
import { awardPracticeTest } from "@/lib/server/engine";
import { extractTerms, grade, offlineNotes, testFromCards, type QType, type Question } from "@/lib/study/offline";
import { weakTopics, type StoredResult } from "@/lib/study/progress";
import { parseBulk } from "@/lib/study/srs";
import { act } from "./result";

type U = Awaited<ReturnType<typeof actionUser>>;
const uuid = z.uuid("Invalid id.");
const MAX_TESTS = 200, MAX_NOTES = 200, MAX_CARDS_PER_DECK = 1000;

/** True when this user's request may call the paid model (demo accounts never do). */
const canUseAi = (u: U) => aiConfigured() && !noAccount(u);

/** One AI request: rate limit, daily plan quota, refund on failure or refusal, friendly errors. */
/** Runs an AI call under the daily quota. An answer served from the 24-hour cache (`cached`) costs nothing, so it gives the request back. */
async function withAi<T>(u: U, kind: string, fn: () => Promise<{ refused: boolean; value: T | null; cached?: boolean }>): Promise<T> {
  if (!(await rateLimit(`study-ai:${u.id}`, 10, 60))) throw new ActionError("You’re asking very quickly. Wait a moment and try again.");
  const ent = await getEntitlements(u.id);
  const day = localDay(u.timezone);
  if ((await takeQuota(u.id, day, ent.plan.aiDaily)) === null) {
    await logAi({ userId: u.id, kind, source: "ai", status: "quota" });
    throw new ActionError(`You’ve used all ${ent.plan.aiDaily} AI requests for today on the ${ent.plan.name} plan. They reset tomorrow, or upgrade for more.`);
  }
  try {
    const r = await fn();
    if (r.refused) { await refundQuota(u.id, day); throw new ActionError("The AI can’t help with that request. Try rephrasing it as a study question."); }
    if (r.value === null) { await refundQuota(u.id, day); throw new ActionError("The AI couldn’t produce a usable answer. Please try again. This request didn’t count toward your limit."); }
    if (r.cached) await refundQuota(u.id, day);
    return r.value;
  } catch (e) {
    if (e instanceof ActionError) throw e;
    await refundQuota(u.id, day);
    if (e instanceof Anthropic.RateLimitError) throw new ActionError("The AI service is busy right now. Please try again in a minute. This request didn’t count toward your limit.");
    if (e instanceof Anthropic.APIError) { console.error("[study-ai]", kind, e.status, e.message); throw new ActionError("The AI couldn’t respond right now. This request didn’t count toward your limit."); }
    throw e;
  }
}

/** The student's weak topics from their last 20 test attempts (own data only), weakest first. */
async function recentWeakTopics(userId: string) {
  const rows = await sql<{ results: StoredResult[] }[]>`select results from practice_attempts where user_id = ${userId} order by finished_at desc limit 20`;
  return weakTopics(rows.map((r) => ({ results: Array.isArray(r.results) ? r.results : [] })));
}

/* ------------------------------------------------------------------ tutor */
const TutorInput = z.object({
  subject: z.string().trim().max(60).default(""),
  mode: z.enum(["explain", "hint", "check", "practice", "next"]),
  level: z.enum(["beginner", "standard", "advanced"]).default("standard"),
  message: z.string().trim().min(1, "Write a message first.").max(4000, "Keep messages under 4,000 characters."),
});

export async function sendTutorMessage(input: { subject?: string; mode: TutorMode; level?: TutorLevel; message: string }) {
  return act(async () => {
    const u = await actionUser();
    const { subject, mode, level, message } = TutorInput.parse(input);
    const ent = await getEntitlements(u.id);
    if ((level === "advanced" || mode === "practice" || mode === "next") && !ent.has("tutor_advanced")) await requireFeature(u.id, "tutor_advanced", "The advanced tutor (advanced level, practice exercises and “what next”)");
    if (!canUseAi(u)) throw new ActionError(u.is_guest ? "Create a free account to use the AI tutor. Your notes stay with you." : u.is_demo ? "The AI tutor is turned off for demo accounts. Create a free account to use it." : "The AI tutor isn’t available on this server yet: the AI service hasn’t been set up.");
    const history = await sql<{ role: "user" | "assistant"; content: string }[]>`
      select role, content from (select role, content, id from tutor_messages where user_id = ${u.id} and created_at > now() - interval '3 days' order by id desc limit 12) h order by id`;
    const weak = ent.has("weak_topics") ? (await recentWeakTopics(u.id)).map((t) => `${t.topic} (${t.pct}%)`) : [];
    const out = await withAi(u, `tutor_${mode}`, async () => {
      const r = await runTutor({ userId: u.id, subject, mode, level, weakTopics: weak, history, message, locale: u.locale });
      return { refused: r.refused, value: r.data };
    });
    const reply = out.check_question ? `${out.reply.trim()}\n\n${out.check_question.trim()}` : out.reply.trim();
    await sql.begin(async (tx) => {
      await tx`insert into tutor_messages (user_id, subject, role, content, source) values (${u.id}, ${subject}, 'user', ${message}, 'ai')`;
      await tx`insert into tutor_messages (user_id, subject, role, content, source) values (${u.id}, ${subject}, 'assistant', ${reply.slice(0, 8000)}, 'ai')`;
    });
    revalidatePath("/app/study/tutor");
    return { reply };
  });
}

export async function clearTutor() {
  return act(async () => {
    const u = await actionUser();
    await sql`delete from tutor_messages where user_id = ${u.id}`;
    revalidatePath("/app/study/tutor");
    return null;
  });
}

/* ------------------------------------------------------------------ practice tests */
async function testRoom(userId: string) {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from practice_tests where user_id = ${userId}`;
  if (n >= MAX_TESTS) throw new ActionError("You can keep up to 200 tests. Delete some old ones first.");
}

/** The plan's weekly practice-test allowance (tests made in the last 7 days, from any source). */
async function weeklyTests(userId: string) {
  const ent = await getEntitlements(userId);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from practice_tests where user_id = ${userId} and created_at > now() - interval '7 days'`;
  if (n >= ent.plan.testsWeekly) throw new ActionError(`Your ${ent.plan.name} plan includes ${ent.plan.testsWeekly} practice tests a week. Try again in a few days, or upgrade for more.`);
}

const QTYPES = ["mcq", "tf", "short", "written"] as const;
const AiTestInput = z.object({
  topic: z.string().trim().max(200, "Keep the topic under 200 characters.").default(""),
  material: z.string().trim().max(30000, "Use up to 30,000 characters of material.").default(""),
  noteId: z.uuid().nullable().default(null),
  weakTopics: z.boolean().default(false),
  subject: z.string().trim().max(60).default(""),
  count: z.number().int().min(3).max(30),
  difficulty: z.enum(["easy", "medium", "hard"]),
  types: z.array(z.enum(QTYPES)).max(4).default([]),
  shortAnswers: z.boolean().default(false), // older clients
  timeLimit: z.number().int().min(1).max(180).nullable().default(null),
});

/**
 * Makes a practice test. Sources: a topic, pasted text (or text read from a PDF), one of the student's notes, or their
 * weak topics. With AI: any mix of question types. Without AI: a multiple-choice test from the terms found in the
 * text (labelled "made without AI"), or a clear error if there is no text to work from.
 */
export async function createAiTest(input: z.input<typeof AiTestInput>) {
  return act(async () => {
    const u = await actionUser();
    const v = AiTestInput.parse(input);
    let material = v.material, topic = v.topic, focus: string[] = [];
    if (v.noteId || material) await requireFeature(u.id, "doc_tests", "Making tests from documents, notes and pasted text");
    if (v.weakTopics) await requireFeature(u.id, "weak_topics", "Weak-topic tests");
    if (v.noteId) {
      const [n] = await sql<{ title: string; source_text: string }[]>`select title, source_text from study_notes where id = ${v.noteId} and user_id = ${u.id}`;
      if (!n) throw new ActionError("Note not found.");
      material = n.source_text.slice(0, 30000); topic ||= n.title;
    }
    if (v.weakTopics) {
      focus = (await recentWeakTopics(u.id)).map((t) => t.topic);
      if (!focus.length) throw new ActionError("No weak topics yet. Take a few tests with topics first.");
      topic ||= focus.join(", ").slice(0, 200);
    }
    if (topic.length < 2 && material.length < 50) throw new ActionError("Give a topic or paste at least a few sentences of material.");
    const types: QType[] = v.types.length ? [...new Set(v.types)] : v.shortAnswers ? ["mcq", "short"] : ["mcq"];
    await testRoom(u.id);
    await weeklyTests(u.id);

    if (!canUseAi(u)) {
      if (material.length < 50) throw new ActionError(u.is_guest ? "Create a free account to make AI tests. You can still make a test from a flashcard deck." : u.is_demo ? "AI tests are turned off for demo accounts. Paste some material or use a flashcard deck to make a test without AI." : "AI tests aren’t available on this server yet. Paste some material or use a flashcard deck to make a test without AI.");
      const terms = extractTerms(material, 60);
      const qs = testFromCards(terms.map((t) => ({ front: t.term, back: t.definition })), v.count, Date.now() % 100000).map((q) => ({ ...q, topic: topic.slice(0, 60) || undefined }));
      if (qs.length < 3) throw new ActionError("Couldn’t find enough terms in this text to make a test without AI. Use lines like “Term - definition”.");
      await logAi({ userId: u.id, kind: "practice_test", source: "planner", status: "ok" });
      const [row] = await sql<{ id: string }[]>`insert into practice_tests (user_id, title, subject, source, questions, time_limit_min) values (${u.id}, ${(topic || "Practice test").slice(0, 120)}, ${v.subject}, 'text', ${sql.json(qs as never)}, ${v.timeLimit}) returning id`;
      revalidatePath("/app/study/tests");
      return { id: row.id, source: "text" as const };
    }

    const t = await withAi(u, "practice_test", async () => {
      const r = await generateTest({ userId: u.id, topic, material, count: v.count, difficulty: v.difficulty, types, focusTopics: focus, locale: u.locale });
      return { refused: r.refused, value: r.questions.length >= Math.min(3, v.count) ? r : null };
    });
    const title = (t.title || topic || "Practice test").slice(0, 120);
    const [row] = await sql<{ id: string }[]>`insert into practice_tests (user_id, title, subject, source, questions, time_limit_min) values (${u.id}, ${title}, ${v.subject}, 'ai', ${sql.json(t.questions as never)}, ${v.timeLimit}) returning id`;
    revalidatePath("/app/study/tests");
    return { id: row.id, source: "ai" as const };
  });
}

export async function createDeckTest(deckId: string, count: number) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(deckId);
    const n = z.number().int().min(3).max(30).parse(count);
    const [deck] = await sql<{ title: string; subject: string }[]>`select title, subject from flashcard_decks where id = ${id} and user_id = ${u.id}`;
    if (!deck) throw new ActionError("Deck not found.");
    await testRoom(u.id);
    await weeklyTests(u.id);
    const cards = await sql<{ front: string; back: string }[]>`select front, back from flashcards where deck_id = ${id} order by created_at`;
    const qs = testFromCards(cards, n, Date.now() % 100000);
    if (!qs.length) throw new ActionError("A test from a deck needs at least 4 cards with different answers.");
    const [row] = await sql<{ id: string }[]>`insert into practice_tests (user_id, title, subject, source, questions) values (${u.id}, ${deck.title.slice(0, 120)}, ${deck.subject}, 'deck', ${sql.json(qs as never)}) returning id`;
    revalidatePath("/app/study/tests");
    return { id: row.id };
  });
}

export async function deleteTest(testId: string) {
  return act(async () => {
    const u = await actionUser();
    const [r] = await sql`delete from practice_tests where id = ${uuid.parse(testId)} and user_id = ${u.id} and not exists (select 1 from class_assignments a where a.test_id = practice_tests.id) returning id`;
    if (!r) throw new ActionError("This test can’t be deleted (it may be assigned to a class).");
    revalidatePath("/app/study/tests");
    return null;
  });
}

/** Tests a student may take: their own, or one assigned to a class they are an active member of. */
async function loadTest(userId: string, testId: string, assignmentId: string | null) {
  if (assignmentId) {
    const [t] = await sql<{ id: string; questions: Question[] }[]>`
      select t.id, t.questions from class_assignments a join practice_tests t on t.id = a.test_id
      join class_members m on m.class_id = a.class_id and m.user_id = ${userId} and m.status = 'active'
      join classes c on c.id = a.class_id and c.archived_at is null
      where a.id = ${assignmentId} and t.id = ${testId}`;
    return t ?? null;
  }
  const [t] = await sql<{ id: string; questions: Question[] }[]>`select id, questions from practice_tests where id = ${testId} and user_id = ${userId}`;
  return t ?? null;
}

export async function submitAttempt(input: { testId: string; answers: (number | string | null)[]; assignmentId?: string | null }) {
  return act(async () => {
    const u = await actionUser();
    const testId = uuid.parse(input.testId);
    const assignmentId = input.assignmentId ? uuid.parse(input.assignmentId) : null;
    const t = await loadTest(u.id, testId, assignmentId);
    if (!t) throw new ActionError("Test not found.");
    const answers = z.array(z.union([z.number().int().min(0).max(3), z.string().max(4000, "Keep each answer under 4,000 characters."), z.null()])).length(t.questions.length, "Answer format doesn’t match the test.").parse(input.answers);
    if (!(await rateLimit(`attempt:${u.id}`, 20, 60))) throw new ActionError("You’re submitting very quickly. Wait a moment and try again.");

    // Short answers: graded by meaning with AI when available, otherwise by word matching (the result says which).
    const shortItems = t.questions.flatMap((q, i) => (q.type === "short" ? [{ index: i, prompt: q.prompt, expected: q.answer, given: typeof answers[i] === "string" ? (answers[i] as string).trim() : "" }] : []));
    let aiGrades: Map<number, { correct: boolean; feedback: string }> | null = null;
    if (shortItems.length && canUseAi(u)) {
      try {
        aiGrades = await withAi(u, "grade_short", async () => { const g = await gradeShortAnswers(u.id, shortItems.filter((s) => s.given), u.locale); return { refused: false, value: g?.grades ?? null, cached: g?.cached }; });
      } catch (e) {
        if (!(e instanceof ActionError)) throw e;
        aiGrades = null; // fall back to word matching rather than losing the attempt
      }
    }
    // Written answers: graded with the rubric by AI when available; otherwise left "pending" for self-check.
    const writtenItems = t.questions.flatMap((q, i) => (q.type === "written" && typeof answers[i] === "string" && (answers[i] as string).trim() ? [{ index: i, prompt: q.prompt, rubric: q.answer, given: (answers[i] as string).trim() }] : []));
    let written: Map<number, { correct: boolean; feedback: string }> | null = null;
    if (writtenItems.length && canUseAi(u)) {
      try {
        written = await withAi(u, "grade_written", async () => { const g = await gradeWritten(u.id, writtenItems, u.locale); return { refused: false, value: g?.grades ?? null, cached: g?.cached }; });
      } catch (e) {
        if (!(e instanceof ActionError)) throw e;
        written = null; // keep the attempt; written answers stay pending
      }
    }
    const gradedBy: "ai" | "match" = aiGrades || written ? "ai" : "match";
    const g = grade(t.questions, answers, aiGrades ? (q, a) => a.trim().length > 0 && Boolean(aiGrades!.get(t.questions.indexOf(q))?.correct) : undefined,
      written ? (_q, _a, i) => written!.get(i) ?? null : undefined);
    const final = { score: g.score, results: g.results.map((r, i) => ({ ...r, feedback: r.feedback || aiGrades?.get(i)?.feedback || "" })) };
    const [row] = await sql<{ id: string }[]>`
      insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by, assignment_id)
      values (${testId}, ${u.id}, ${sql.json(answers as never)}, ${sql.json(final.results as never)}, ${final.score}, ${g.total}, ${gradedBy}, ${assignmentId}) returning id`;
    // Study points: server-side, once per test per day (see awardPracticeTest).
    const reward = await awardPracticeTest(u.id, testId, final.score, g.total);
    revalidatePath("/app/study/tests");
    return { attemptId: row.id, score: final.score, total: g.total, pending: g.pending, results: final.results, gradedBy, reward };
  });
}

/* ------------------------------------------------------------------ notes */
const NotesInput = z.object({
  title: z.string().trim().max(120).default(""),
  text: z.string().trim().min(80, "Paste at least a few sentences (80+ characters).").max(20000, "Paste up to 20,000 characters."),
});

export async function createNotes(input: { title?: string; text: string }) {
  return act(async () => {
    const u = await actionUser();
    const v = NotesInput.parse(input);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from study_notes where user_id = ${u.id}`;
    if (n >= MAX_NOTES) throw new ActionError("You can keep up to 200 notes. Delete some old ones first.");
    let notes: { title: string; summary: string; keyPoints: string[]; terms: { term: string; definition: string }[] };
    let source: "ai" | "offline" = "ai";
    if (canUseAi(u)) {
      notes = await withAi(u, "notes", async () => { const r = await generateNotes(u.id, v.text, u.locale); return { refused: r.refused, value: r.notes, cached: r.cached }; });
    } else {
      source = "offline";
      const o = offlineNotes(v.text);
      notes = { title: "", ...o };
      await logAi({ userId: u.id, kind: "notes", source: "planner", status: "ok" });
    }
    const title = (v.title || notes.title || v.text.split(/\s+/).slice(0, 6).join(" ")).slice(0, 120);
    const [row] = await sql<{ id: string }[]>`
      insert into study_notes (user_id, title, source_text, summary, key_points, terms, source)
      values (${u.id}, ${title}, ${v.text}, ${notes.summary}, ${sql.json(notes.keyPoints as never)}, ${sql.json(notes.terms as never)}, ${source}) returning id`;
    revalidatePath("/app/study/notes");
    return { id: row.id, source };
  });
}

export async function deleteNotes(id: string) {
  return act(async () => {
    const u = await actionUser();
    const [r] = await sql`delete from study_notes where id = ${uuid.parse(id)} and user_id = ${u.id} returning id`;
    if (!r) throw new ActionError("Notes not found.");
    revalidatePath("/app/study/notes");
    return null;
  });
}

/* ------------------------------------------------------------------ cards from text */
const CardsInput = z.object({
  text: z.string().trim().min(40, "Paste at least a few sentences (40+ characters).").max(15000, "Paste up to 15,000 characters."),
  count: z.number().int().min(3).max(40).default(15),
});

/** Suggests cards from text. Nothing is saved until the student picks the ones they want (saveCards). */
export async function suggestCards(input: { text: string; count?: number }) {
  return act(async () => {
    const u = await actionUser();
    const v = CardsInput.parse(input);
    if (canUseAi(u)) {
      const cards = await withAi(u, "cards", async () => { const r = await generateCards(u.id, v.text, v.count, u.locale); return { refused: r.refused, value: r.cards.length ? r.cards : null, cached: r.cached }; });
      return { cards, source: "ai" as const };
    }
    const fromTerms = extractTerms(v.text, v.count).map((t) => ({ front: t.term, back: t.definition }));
    const cards = fromTerms.length ? fromTerms : parseBulk(v.text, v.count);
    await logAi({ userId: u.id, kind: "cards", source: "planner", status: "ok" });
    if (!cards.length) throw new ActionError("No term–definition pairs found. Without AI, write lines like “term - definition”.");
    return { cards, source: "offline" as const };
  });
}

const SaveCards = z.object({
  deckId: z.uuid().nullable(),
  newDeckTitle: z.string().trim().max(80).default(""),
  cards: z.array(z.object({ front: z.string().trim().min(1).max(500), back: z.string().trim().min(1).max(1000) })).min(1, "Pick at least one card.").max(100),
});

export async function saveCards(input: z.input<typeof SaveCards>) {
  return act(async () => {
    const u = await actionUser();
    const v = SaveCards.parse(input);
    const deckId = await sql.begin(async (tx) => {
      let id = v.deckId;
      if (id) {
        const [d] = await tx`select id from flashcard_decks where id = ${id} and user_id = ${u.id} for update`;
        if (!d) throw new ActionError("Deck not found.");
      } else {
        if (!v.newDeckTitle) throw new ActionError("Give the deck a name.");
        const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from flashcard_decks where user_id = ${u.id}`;
        if (n >= 100) throw new ActionError("You can have up to 100 decks. Delete one you no longer use.");
        [{ id }] = await tx<{ id: string }[]>`insert into flashcard_decks (user_id, title) values (${u.id}, ${v.newDeckTitle}) returning id`;
      }
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from flashcards where deck_id = ${id}`;
      if (n + v.cards.length > MAX_CARDS_PER_DECK) throw new ActionError("A deck can hold up to 1,000 cards. Start a new deck for the rest.");
      for (const c of v.cards) await tx`insert into flashcards (deck_id, user_id, front, back) values (${id}, ${u.id}, ${c.front}, ${c.back})`;
      await tx`update flashcard_decks set updated_at = now() where id = ${id}`;
      return id as string;
    });
    revalidatePath("/app/flashcards");
    return { deckId, added: v.cards.length };
  });
}

