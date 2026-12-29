"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser, noAccount } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { rateLimit } from "@/lib/server/rate-limit";
import { aiConfigured, buildContext, logAi, offlineNextStep, offlinePlan, refundQuota, runCoach, runNextStep, takeQuota, type CoachAction, type CoachOutput, type NextStep } from "@/lib/server/ai";
import { localDay } from "@/lib/server/time";
import { addDays } from "@/lib/server/time";
import { act } from "./result";
import { REF_KINDS, stepParts, type Refs } from "@/lib/coach-actions";
import { templatesFor } from "@/lib/server/schools";
import { getTranslations } from "next-intl/server";
import { createAiTest } from "./study";
import { createAssignment, createClass, postAnnouncement } from "./classes";
import { addSubtask, createProject, createTask, deleteTask, markProjectComplete, moveTask, setTaskDone, updateTask } from "./tasks";
import { updateNotificationPrefs, updatePreferences, updatePrivacy } from "./profile";
import { saveFocusPrefs, startFocus } from "./focus";
import { saveShieldList } from "./shield";
import { createNotes, saveCards } from "./study";
import { createDeck, deleteDeck } from "./flashcards";
import { addExamTasks, createExam } from "./exams";
import { buyStreakFreeze, placeFocusBet } from "./xpuses";
import { joinChallenge } from "./challenges";
import { applyClassTemplate } from "./schools";
import { getShieldList } from "@/lib/server/shield";
import { normalizeDomain } from "@/lib/shield";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/i18n/locale";

export type CoachMessage = { id: string; role: "user" | "assistant"; content: string; plan: (CoachOutput & { accepted?: boolean }) | null; source: "ai" | "planner"; created_at: string; accepted_at: string | null };

const QUICK: Record<string, { prompt: string; feature?: "ai_planning" | "ai_prioritization" | "ai_long_plans" | "ai_coach_advanced" | "weekly_reports"; label: string }> = {
  plan_day: { prompt: "Plan my day. Use my tasks, deadlines and the time left today. Give me a realistic order with breaks, and tell me if it doesn't fit.", label: "Daily plan" },
  weekly_review: { prompt: "Give me my weekly review: what I completed, what's unfinished, patterns you notice, likely bottlenecks, and 2-3 concrete improvements for next week.", feature: "weekly_reports", label: "Weekly AI review" },
  prioritize: { prompt: "Prioritize my open tasks and tell me what to do first, second and third, and why.", feature: "ai_prioritization", label: "AI task prioritization" },
  plan_week: { prompt: "Create a plan for this week around my deadlines and goals.", feature: "ai_long_plans", label: "Weekly and monthly AI plans" },
  behind: { prompt: "I'm falling behind today. Adjust my plan: what should I cut, move, or shrink so the most important thing still gets done?", feature: "ai_coach_advanced", label: "Adaptive accountability coaching" },
  report: { prompt: "Write my end-of-day report: what I completed, focus time, what's left, and one suggestion for tomorrow.", label: "End-of-day report" },
};

/**
 * The user's things the coach may point at in actions, under short labels (T1, P1, D1, CH1, TPL1). The labels go into
 * the prompt; the label -> id map stays on the server with the reply.
 */
async function pointables(userId: string, open: { id: string; title: string }[], teacher: boolean): Promise<{ refs: Refs; text: string }> {
  const [projects, decks, challenges, templates] = await Promise.all([
    sql<{ id: string; name: string }[]>`select id, name from projects where user_id = ${userId} and archived_at is null and completed_at is null order by created_at limit 20`,
    sql<{ id: string; title: string }[]>`select id, title from flashcard_decks where user_id = ${userId} order by updated_at desc limit 20`,
    sql<{ id: string; name: string }[]>`select c.id, c.name from challenges c where c.active and not exists (select 1 from challenge_participants p where p.challenge_id = c.id and p.user_id = ${userId} and p.status in ('active','completed')) order by c.name limit 15`,
    teacher ? templatesFor(userId).then((l) => l.slice(0, 15)) : Promise.resolve([]),
  ]);
  const refs: Refs = {};
  const lines: string[] = [];
  const add = (prefix: string, heading: string, items: { id: string; label: string }[]) => {
    if (!items.length) return;
    lines.push(`${heading}: ${items.map((x, i) => { refs[`${prefix}${i + 1}`] = { id: x.id, label: x.label.slice(0, 120) }; return `${prefix}${i + 1} = ${JSON.stringify(x.label.slice(0, 80))}`; }).join("; ")}`);
  };
  add(REF_KINDS.task, "Open tasks", open.slice(0, 40).map((t) => ({ id: t.id, label: t.title })));
  add(REF_KINDS.project, "Projects", projects.map((p) => ({ id: p.id, label: p.name })));
  add(REF_KINDS.deck, "Flashcard decks", decks.map((d) => ({ id: d.id, label: d.title })));
  add(REF_KINDS.challenge, "Challenges they can join", challenges.map((c) => ({ id: c.id, label: c.name })));
  add(REF_KINDS.template, "Class templates", templates.map((t) => ({ id: t.id, label: t.name })));
  return { refs, text: lines.length ? `\n\nThings you can point at in actions (use these labels as "ref"):\n${lines.join("\n")}` : "" };
}

export async function sendCoachMessage(input: { message?: string; quick?: string }) {
  return act(async () => {
    const u = await actionUser();
    if (u.is_guest) throw new ActionError("Create a free account to use the AI coach. Your tasks stay with you.");
    const quick = input.quick ? QUICK[input.quick] : undefined;
    if (input.quick && !quick) throw new ActionError("Unknown action.");
    const message = quick ? quick.prompt : z.string().trim().min(1, "Write a message first.").max(2000, "Keep messages under 2,000 characters.").parse(input.message ?? "");
    const ent = await getEntitlements(u.id);
    if (quick?.feature && !ent.has(quick.feature)) throw new ActionError(`${quick.label} is part of a higher plan. On Free you can break down tasks, plan your day and get end-of-day reports.`);
    const kind = input.quick ?? "chat";
    if (!(await rateLimit(`coach:${u.id}`, 12, 60))) throw new ActionError("You’re sending messages very quickly. Wait a moment and try again.");

    // The chat shows the quick action under its button name, in the user's language.
    const quickLabel = quick ? (await getTranslations("coach"))(`q.${kind}`) : "";
    const ctx = await buildContext(u, { weekly: kind === "weekly_review" });
    // Teachers' classes, so the coach can prepare class work. Only these ids are accepted back.
    const classes = u.account_type === "teacher"
      ? await sql<{ id: string; name: string; subject: string; students: number }[]>`
          select c.id, c.name, c.subject, (select count(*)::int from class_members m where m.class_id = c.id and m.status = 'active') as students
          from classes c where c.teacher_id = ${u.id} and c.archived_at is null order by c.created_at limit 30`
      : [];
    const classNote = classes.length ? `\n\nTeacher's classes (use these ids in actions):\n${classes.map((c) => `- ${c.id}: ${c.name}${c.subject ? ` (${c.subject})` : ""}, ${c.students} students`).join("\n")}` : "";
    const { refs, text: refNote } = await pointables(u.id, ctx.open, u.account_type === "teacher");
    let output: CoachOutput;
    let source: "ai" | "planner" = "ai";
    let remaining: number | null = null;

    // Demo accounts never call the paid model: they get the built-in planner, so strangers trying the demo cost nothing.
    if (aiConfigured() && !noAccount(u)) {
      remaining = await takeQuota(u.id, ctx.today, ent.plan.aiDaily);
      if (remaining === null) await logAi({ userId: u.id, kind, source: "ai", status: "quota" });
      if (remaining === null) throw new ActionError(`You’ve used all ${ent.plan.aiDaily} AI requests for today on the ${ent.plan.name} plan. They reset tomorrow, or upgrade for more.`);
      const history = await sql<{ role: "user" | "assistant"; content: string }[]>`
        select role, content from (select role, content, id from ai_messages where user_id = ${u.id} and created_at > now() - interval '7 days' order by id desc limit 16) h order by id`;
      try {
        const r = await runCoach({ userId: u.id, kind, plan: ent.plan, context: ctx.text + classNote + refNote, history, message, locale: u.locale, classIds: classes.map((c) => c.id), refs, teacher: u.account_type === "teacher" });
        output = r.output;
        if (r.refused) await refundQuota(u.id, ctx.today);
      } catch (e) {
        await refundQuota(u.id, ctx.today);
        if (e instanceof Anthropic.RateLimitError) throw new ActionError("The AI service is busy right now. Please try again in a minute. This request didn’t count toward your limit.");
        if (e instanceof Anthropic.AuthenticationError) { console.error("[coach] invalid AI key (ANTHROPIC_API_KEY or GEMINI_API_KEY)"); throw new ActionError("The AI coach isn’t configured correctly. Please contact support."); }
        if (e instanceof Anthropic.APIError) { console.error("[coach] API error", e.status, e.message); throw new ActionError("The AI coach couldn’t respond. Please try again. This request didn’t count toward your limit."); }
        throw e;
      }
    } else {
      source = "planner";
      output = offlinePlan(message, ctx, input.quick, u.locale === "ru" || u.locale === "az" ? u.locale : "en");
      await logAi({ userId: u.id, kind, source: "planner", status: "ok" });
    }

    await sql.begin(async (tx) => {
      await tx`insert into ai_messages (user_id, role, content, source) values (${u.id}, 'user', ${quick ? quickLabel : message}, ${source})`;
      await tx`insert into ai_messages (user_id, role, content, plan, source) values (${u.id}, 'assistant', ${output.reply}, ${output.tasks.length || output.actions?.length ? tx.json(output as never) : null}, ${source})`;
    });
    revalidatePath("/app/coach");
    return { remaining, source };
  });
}

/** Adds selected tasks from a plan the coach proposed. Each plan can be accepted once. */
export async function acceptCoachPlan(messageId: string, indices: number[]) {
  return act(async () => {
    const u = await actionUser();
    if (u.is_guest) throw new ActionError("Create a free account to use the AI coach. Your tasks stay with you.");
    const id = z.coerce.number().int().parse(messageId);
    const pick = z.array(z.number().int().min(0).max(20)).min(1, "Select at least one task.").parse(indices);
    const created = await sql.begin(async (tx) => {
      const [m] = await tx<{ plan: CoachOutput | null; accepted_at: string | null }[]>`
        select plan, accepted_at from ai_messages where id = ${id} and user_id = ${u.id} and role = 'assistant' for update`;
      if (!m?.plan) throw new ActionError("This plan isn’t available.");
      if (m.accepted_at) throw new ActionError("You’ve already added tasks from this plan.");
      const [{ today }] = await tx<{ today: string }[]>`select (now() at time zone ${u.timezone})::date::text as today`;
      let n = 0;
      for (const i of [...new Set(pick)]) {
        const t = m.plan.tasks[i];
        if (!t) continue;
        // "This week" means by Sunday of the current week (today if it is Sunday).
        const toSunday = (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7;
        const due = t.when === "today" ? today : t.when === "tomorrow" ? addDays(today, 1) : t.when === "this_week" ? addDays(today, toSunday) : null;
        // The same minutes go to the task's estimate and its focus target, so the task, its timer and its goal agree.
        const est = t.estimate_min > 0 ? Math.min(480, Math.round(t.estimate_min)) : null;
        const [row] = await tx<{ id: string }[]>`
          insert into tasks (user_id, title, priority, difficulty, due_date, estimate_min, ai_target_min, description)
          values (${u.id}, ${t.title.slice(0, 160)}, ${t.priority}, ${t.difficulty}, ${due}, ${est}, ${est}, ${"Planned with the ZERLAY coach."}) returning id`;
        // Each step keeps the minutes the coach chose, so its timer starts at that length.
        for (const s of t.steps.slice(0, 8).map(stepParts)) await tx`insert into tasks (user_id, parent_id, title, difficulty, estimate_min, created_at) values (${u.id}, ${row.id}, ${s.title.slice(0, 160)}, 'easy', ${s.minutes > 0 ? Math.min(480, s.minutes) : null}, clock_timestamp())`;
        n++;
      }
      await tx`update ai_messages set accepted_at = now() where id = ${id}`;
      return n;
    });
    revalidatePath("/app", "layout");
    return { created };
  });
}

export async function clearCoachHistory() {
  return act(async () => {
    const u = await actionUser();
    await sql`delete from ai_messages where user_id = ${u.id}`;
    revalidatePath("/app/coach");
    return null;
  });
}

/** Execution Mode: the single next small action for a task (AI when configured, otherwise its first open step). */
export async function suggestNextStep(taskId: string) {
  return act<{ next: NextStep; source: "ai" | "planner" }>(async () => {
    const u = await actionUser();
    const id = z.uuid().parse(taskId);
    const [t] = await sql<{ title: string; description: string; spent: number; estimate_min: number | null }[]>`
      select title, description, time_spent_sec / 60 as spent, estimate_min from tasks where id = ${id} and user_id = ${u.id} and parent_id is null`;
    if (!t) throw new ActionError("Task not found.");
    const steps = (await sql<{ title: string; status: string }[]>`select title, status from tasks where parent_id = ${id} and user_id = ${u.id} order by created_at`).map((x) => ({ title: x.title, done: x.status === "completed" }));
    if (!aiConfigured() || noAccount(u)) {
      await logAi({ userId: u.id, kind: "next_step", source: "planner", status: "ok" });
      return { next: offlineNextStep({ title: t.title, steps }), source: "planner" as const };
    }
    if (!(await rateLimit(`nextstep:${u.id}`, 10, 60))) throw new ActionError("You’re asking very quickly. Wait a moment and try again.");
    const ent = await getEntitlements(u.id);
    const day = localDay(u.timezone);
    if ((await takeQuota(u.id, day, ent.plan.aiDaily)) === null) {
      await logAi({ userId: u.id, kind: "next_step", source: "ai", status: "quota" });
      throw new ActionError(`You’ve used all ${ent.plan.aiDaily} AI requests for today. Your next unfinished step is still shown on the page.`);
    }
    try {
      const next = await runNextStep(u.id, { title: t.title, description: t.description, steps, spentMin: t.spent, estimateMin: t.estimate_min }, u.locale);
      if (!next) { await refundQuota(u.id, day); return { next: offlineNextStep({ title: t.title, steps }), source: "planner" as const }; }
      return { next, source: "ai" as const };
    } catch (e) {
      await refundQuota(u.id, day);
      if (e instanceof Anthropic.APIError) throw new ActionError("The AI couldn’t respond right now. This request didn’t count toward your limit.");
      throw e;
    }
  });
}

/**
 * Carries out one action the coach proposed, after the user pressed "Apply" on it. Each action runs once. The work is
 * done by the same server actions the rest of the app uses, so their checks (class ownership, limits, plan features)
 * all apply. If the action fails it can be tried again.
 */
export async function applyCoachAction(messageId: string, index: number) {
  return act<ActionResult>(async () => {
    const u = await actionUser();
    if (u.is_guest) throw new ActionError("Create a free account to use the AI coach. Your tasks stay with you.");
    const id = z.coerce.number().int().parse(messageId);
    const i = z.number().int().min(0).max(10).parse(index);
    if (!(await rateLimit(`coach-apply:${u.id}`, 20, 60))) throw new ActionError("You’re doing that very quickly. Wait a moment and try again.");
    // Reserve the action first, so a double click can't run it twice.
    const { a, m } = await sql.begin(async (tx) => {
      const [m] = await tx<{ plan: CoachOutput | null }[]>`select plan from ai_messages where id = ${id} and user_id = ${u.id} and role = 'assistant' for update`;
      const action = m?.plan?.actions?.[i];
      if (!action) throw new ActionError("This suggestion isn’t available.");
      if (m.plan!.applied?.includes(i)) throw new ActionError("You’ve already applied this.");
      await tx`update ai_messages set plan = jsonb_set(plan, '{applied}', coalesce(plan->'applied', '[]'::jsonb) || ${tx.json([i])}) where id = ${id}`;
      return { a: action, m: m.plan! };
    });
    const release = () => sql`update ai_messages set plan = jsonb_set(plan, '{applied}', coalesce((select jsonb_agg(x) from jsonb_array_elements(plan->'applied') x where x <> ${i}::text::jsonb), '[]'::jsonb)) where id = ${id}`;
    try {
      return await runAction(u, a, m.refs ?? {});
      throw new ActionError("This suggestion isn’t available.");
    } catch (e) {
      await release();
      throw e;
    } finally {
      revalidatePath("/app/coach");
    }
  });
}

type ActionResult = { type: string; testId?: string; classId?: string; href?: string };
const need = <T>(r: { ok: true; data: T } | { ok: false; error: string }): T => { if (!r.ok) throw new ActionError(r.error); return r.data; };

/**
 * Runs one checked action through the same server actions the rest of the app uses, so their own checks (ownership,
 * plan limits, XP balance, class rights) all apply. Labels are turned back into ids from the map saved with the reply.
 */
async function runAction(u: Awaited<ReturnType<typeof actionUser>>, a: CoachAction, refs: Refs): Promise<ActionResult> {
  const args = (a.args ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const ref = (label: string | undefined) => { const r = label ? refs[label] : undefined; if (!r) throw new ActionError("This item wasn’t found. Ask the coach again."); return r.id; };
  const done = (href?: string): ActionResult => ({ type: a.type, ...(href ? { href } : {}) });
  /** The task as it is now, so a change keeps every field the coach didn't mention. */
  const currentTask = async (id: string) => {
    const [t] = await sql<{ title: string; description: string; priority: "low" | "medium" | "high"; difficulty: "easy" | "medium" | "difficult"; due_date: string | null; estimate_min: number | null; recurrence: "none" | "daily" | "weekdays" | "weekly" | "monthly"; project_id: string | null; category_id: string | null }[]>`
      select title, description, priority, difficulty, due_date::text as due_date, estimate_min, recurrence, project_id, category_id from tasks where id = ${id} and user_id = ${u.id} and parent_id is null`;
    if (!t) throw new ActionError("Task not found.");
    return t;
  };
  switch (a.type) {
    /* ---------------- tasks */
    case "create_task": {
      const r = need(await createTask({ title: args.title, dueDate: args.due || null, estimateMin: args.minutes ?? null, priority: args.priority ?? "medium", difficulty: args.difficulty ?? "medium", projectId: args.project ? ref(args.project) : null, description: "Added by the ZERLAY coach." }));
      // Like a coach plan: the minutes are also the task's focus target, so its timer and goal match.
      if (args.minutes) await sql`update tasks set ai_target_min = ${args.minutes} where id = ${r.id} and user_id = ${u.id}`;
      return done("/app/tasks");
    }
    case "update_task": {
      const id = ref(a.ref), t = await currentTask(id);
      need(await updateTask(id, {
        title: args.title ?? t.title, description: t.description, priority: args.priority ?? t.priority, difficulty: args.difficulty ?? t.difficulty,
        dueDate: args.due === undefined ? t.due_date : args.due || null, estimateMin: args.minutes ?? t.estimate_min, recurrence: t.recurrence, projectId: t.project_id, categoryId: t.category_id,
      }));
      if (args.minutes) await sql`update tasks set ai_target_min = ${args.minutes} where id = ${id} and user_id = ${u.id} and ai_target_min is not null`;
      return done();
    }
    case "move_task": need(await moveTask(ref(a.ref), args.date)); return done();
    case "complete_task": need(await setTaskDone(ref(a.ref), true)); return done();
    case "delete_task": need(await deleteTask(ref(a.ref))); return done();
    case "add_step": {
      const parent = ref(a.ref);
      const r = need(await addSubtask(parent, args.title)) as { id?: string } | null;
      if (args.minutes && r?.id) await sql`update tasks set estimate_min = ${args.minutes} where id = ${r.id} and user_id = ${u.id}`;
      return done(`/app/execute/${parent}`);
    }
    case "create_project": need(await createProject({ name: args.name })); return done("/app/tasks");
    case "complete_project": need(await markProjectComplete(ref(a.ref))); return done();
    /* ---------------- settings */
    case "set_theme": case "set_language": case "set_goals": {
      const [me] = await sql<{ timezone: string; locale: "en" | "ru" | "az"; appearance: "dark" | "light" | "system"; daily_goal: number; weekly_goal: number }[]>`select timezone, locale, appearance, daily_goal, weekly_goal from users where id = ${u.id}`;
      need(await updatePreferences({
        timezone: me.timezone, locale: args.locale ?? me.locale, appearance: args.theme ?? me.appearance,
        dailyGoal: args.daily ?? me.daily_goal, weeklyGoal: Math.max(args.weekly ?? me.weekly_goal, args.daily ?? me.daily_goal),
      }));
      if (args.locale) (await cookies()).set(LOCALE_COOKIE, args.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
      revalidatePath("/", "layout");
      return done();
    }
    case "set_focus_timer": {
      const [me] = await sql<{ focus_prefs: { focus: number; short: number; long: number; sound?: boolean } | null }[]>`select focus_prefs from users where id = ${u.id}`;
      const p = me.focus_prefs ?? { focus: 25, short: 5, long: 15 };
      need(await saveFocusPrefs({ focus: args.focus, short: args.short ?? p.short, long: args.long ?? p.long, sound: p.sound }));
      return done("/app/focus");
    }
    case "set_notifications": need(await updateNotificationPrefs(Object.fromEntries(NOTIFICATION_TYPES.map((n) => [n.id, args.on])))); return done();
    case "set_privacy": {
      const [me] = await sql<{ is_public: boolean; show_activity: boolean }[]>`select is_public, show_activity from users where id = ${u.id}`;
      need(await updatePrivacy({ isPublic: args.public ?? me.is_public, showActivity: args.activity ?? me.show_activity }));
      return done();
    }
    /* ---------------- focus */
    case "start_focus": {
      const taskId = a.ref ? ref(a.ref) : null;
      const sl = await getShieldList(u.id);
      need(await startFocus({ minutes: args.minutes, kind: "focus", taskId, shield: sl.enabled && sl.domains.length > 0 }));
      return done(taskId ? `/app/execute/${taskId}` : "/app/focus");
    }
    case "shield_sites": {
      const sl = await getShieldList(u.id);
      const drop = new Set((args.remove ?? []).map((d: string) => normalizeDomain(d) ?? d));
      const domains = [...sl.domains.filter((d) => !drop.has(d)), ...(args.add ?? [])];
      need(await saveShieldList({ enabled: args.enabled ?? (args.add?.length ? true : sl.enabled), domains }));
      return done("/app/focus#shield-h");
    }
    /* ---------------- study */
    case "create_test": {
      if (a.class_id && u.account_type !== "teacher") throw new ActionError("Only teachers can assign tests to a class.");
      const t = need(await createAiTest({ topic: a.topic, count: Math.min(20, Math.max(3, a.count || 10)), difficulty: (a.difficulty || "medium") as "easy" | "medium" | "hard" }));
      if (a.class_id) {
        need(await createAssignment(a.class_id, { kind: "test", title: (a.title || a.topic).slice(0, 120), testId: t.id, dueDate: a.due_date || null }));
        return { type: a.type, testId: t.id, classId: a.class_id };
      }
      return { type: a.type, testId: t.id };
    }
    case "create_deck": {
      const d = need(await createDeck({ title: args.title, subject: args.subject ?? "" }));
      need(await saveCards({ deckId: d.id, newDeckTitle: "", cards: args.cards }));
      return done(`/app/flashcards/${d.id}`);
    }
    case "delete_deck": need(await deleteDeck(ref(a.ref))); return done();
    case "create_exam": {
      need(await createExam({ title: args.title, subject: args.subject ?? "", examDate: args.date, topics: args.topics ?? [], ...(args.minutes_per_day ? { minutesPerDay: args.minutes_per_day } : {}) }));
      const [e] = await sql<{ id: string }[]>`select id from exams where user_id = ${u.id} and title = ${args.title} order by created_at desc limit 1`;
      if (e) need(await addExamTasks(e.id));
      return done("/app/study/exams");
    }
    case "create_notes": need(await createNotes({ title: args.title, text: args.text })); return done("/app/study/notes");
    /* ---------------- XP */
    case "buy_streak_freeze": need(await buyStreakFreeze()); return done();
    case "place_focus_bet": need(await placeFocusBet({ stake: args.stake, target: args.target })); return done();
    case "join_challenge": need(await joinChallenge(ref(a.ref))); return done("/app/challenges");
    /* ---------------- teachers */
    case "class_assignment":
      need(await createAssignment(a.class_id, { kind: a.kind === "homework" ? "homework" : "task", title: a.title, instructions: a.instructions, dueDate: a.due_date || null, estimateMin: a.estimate_min >= 5 ? a.estimate_min : null }));
      return { type: a.type, classId: a.class_id };
    case "class_announcement":
      need(await postAnnouncement(a.class_id, a.body));
      return { type: a.type, classId: a.class_id };
    case "create_class": {
      const { id } = need(await createClass({ name: args.name, subject: args.subject ?? "" }));
      return done(`/app/classes/${id}`);
    }
    case "apply_class_template": need(await applyClassTemplate(ref(a.ref), a.class_id)); return { type: a.type, classId: a.class_id };
  }
  throw new ActionError("This suggestion isn’t available.");
}
