"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { rateLimit } from "@/lib/server/rate-limit";
import { aiConfigured, buildContext, logAi, offlineNextStep, offlinePlan, refundQuota, runCoach, runNextStep, takeQuota, type CoachOutput, type NextStep } from "@/lib/server/ai";
import { localDay } from "@/lib/server/time";
import { addDays } from "@/lib/server/time";
import { act } from "./result";
import { getTranslations } from "next-intl/server";
import { createAiTest } from "./study";
import { createAssignment, postAnnouncement } from "./classes";

export type CoachMessage = { id: string; role: "user" | "assistant"; content: string; plan: (CoachOutput & { accepted?: boolean }) | null; source: "ai" | "planner"; created_at: string; accepted_at: string | null };

const QUICK: Record<string, { prompt: string; feature?: "ai_planning" | "ai_prioritization" | "ai_long_plans" | "ai_coach_advanced" | "weekly_reports"; label: string }> = {
  plan_day: { prompt: "Plan my day. Use my tasks, deadlines and the time left today. Give me a realistic order with breaks, and tell me if it doesn't fit.", label: "Daily plan" },
  weekly_review: { prompt: "Give me my weekly review: what I completed, what's unfinished, patterns you notice, likely bottlenecks, and 2-3 concrete improvements for next week.", feature: "weekly_reports", label: "Weekly AI review" },
  prioritize: { prompt: "Prioritize my open tasks and tell me what to do first, second and third, and why.", feature: "ai_prioritization", label: "AI task prioritization" },
  plan_week: { prompt: "Create a plan for this week around my deadlines and goals.", feature: "ai_long_plans", label: "Weekly and monthly AI plans" },
  behind: { prompt: "I'm falling behind today. Adjust my plan: what should I cut, move, or shrink so the most important thing still gets done?", feature: "ai_coach_advanced", label: "Adaptive accountability coaching" },
  report: { prompt: "Write my end-of-day report: what I completed, focus time, what's left, and one suggestion for tomorrow.", label: "End-of-day report" },
};

export async function sendCoachMessage(input: { message?: string; quick?: string }) {
  return act(async () => {
    const u = await actionUser();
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
    let output: CoachOutput;
    let source: "ai" | "planner" = "ai";
    let remaining: number | null = null;

    // Demo accounts never call the paid model: they get the built-in planner, so strangers trying the demo cost nothing.
    if (aiConfigured() && !u.is_demo) {
      remaining = await takeQuota(u.id, ctx.today, ent.plan.aiDaily);
      if (remaining === null) await logAi({ userId: u.id, kind, source: "ai", status: "quota" });
      if (remaining === null) throw new ActionError(`You’ve used all ${ent.plan.aiDaily} AI requests for today on the ${ent.plan.name} plan. They reset tomorrow, or upgrade for more.`);
      const history = await sql<{ role: "user" | "assistant"; content: string }[]>`
        select role, content from (select role, content, id from ai_messages where user_id = ${u.id} and created_at > now() - interval '7 days' order by id desc limit 16) h order by id`;
      try {
        const r = await runCoach({ userId: u.id, kind, plan: ent.plan, context: ctx.text + classNote, history, message, locale: u.locale, classIds: classes.map((c) => c.id) });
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
        for (const s of t.steps.slice(0, 8)) await tx`insert into tasks (user_id, parent_id, title, difficulty, created_at) values (${u.id}, ${row.id}, ${s.slice(0, 160)}, 'easy', clock_timestamp())`;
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
    if (!aiConfigured() || u.is_demo) {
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
  return act<{ type: string; testId?: string; classId?: string }>(async () => {
    const u = await actionUser();
    const id = z.coerce.number().int().parse(messageId);
    const i = z.number().int().min(0).max(10).parse(index);
    if (!(await rateLimit(`coach-apply:${u.id}`, 20, 60))) throw new ActionError("You’re doing that very quickly. Wait a moment and try again.");
    // Reserve the action first, so a double click can't run it twice.
    const a = await sql.begin(async (tx) => {
      const [m] = await tx<{ plan: CoachOutput | null }[]>`select plan from ai_messages where id = ${id} and user_id = ${u.id} and role = 'assistant' for update`;
      const action = m?.plan?.actions?.[i];
      if (!action) throw new ActionError("This suggestion isn’t available.");
      if (m.plan!.applied?.includes(i)) throw new ActionError("You’ve already applied this.");
      await tx`update ai_messages set plan = jsonb_set(plan, '{applied}', coalesce(plan->'applied', '[]'::jsonb) || ${tx.json([i])}) where id = ${id}`;
      return action;
    });
    const release = () => sql`update ai_messages set plan = jsonb_set(plan, '{applied}', coalesce((select jsonb_agg(x) from jsonb_array_elements(plan->'applied') x where x <> ${i}::text::jsonb), '[]'::jsonb)) where id = ${id}`;
    const need = <T>(r: { ok: true; data: T } | { ok: false; error: string }): T => { if (!r.ok) throw new ActionError(r.error); return r.data; };
    try {
      switch (a.type) {
        case "set_theme": {
          const theme = z.enum(["dark", "light", "system"]).parse(a.theme);
          await sql`update users set appearance = ${theme} where id = ${u.id}`;
          revalidatePath("/app", "layout");
          return { type: a.type };
        }
        case "create_test": {
          if (a.class_id && u.account_type !== "teacher") throw new ActionError("Only teachers can assign tests to a class.");
          const t = need(await createAiTest({ topic: a.topic, count: Math.min(20, Math.max(3, a.count || 10)), difficulty: (a.difficulty || "medium") as "easy" | "medium" | "hard" }));
          if (a.class_id) {
            need(await createAssignment(a.class_id, { kind: "test", title: (a.title || a.topic).slice(0, 120), testId: t.id, dueDate: a.due_date || null }));
            return { type: a.type, testId: t.id, classId: a.class_id };
          }
          return { type: a.type, testId: t.id };
        }
        case "class_assignment": {
          need(await createAssignment(a.class_id, { kind: a.kind === "homework" ? "homework" : "task", title: a.title, instructions: a.instructions, dueDate: a.due_date || null, estimateMin: a.estimate_min >= 5 ? a.estimate_min : null }));
          return { type: a.type, classId: a.class_id };
        }
        case "class_announcement": {
          need(await postAnnouncement(a.class_id, a.body));
          return { type: a.type, classId: a.class_id };
        }
      }
      throw new ActionError("This suggestion isn’t available.");
    } catch (e) {
      await release();
      throw e;
    } finally {
      revalidatePath("/app/coach");
    }
  });
}
