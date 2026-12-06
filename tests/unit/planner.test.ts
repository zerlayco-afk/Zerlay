// Landing demo planner (lib/planner.ts) in English, Russian and Azerbaijani.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planFor, refit, parseBudget, fmt } from "../../lib/planner.ts";

test("English plan keeps its titles, order and reply", () => {
  const p = planFor("I have a maths assignment, two chapters to study, and an English presentation to prepare.");
  assert.deepEqual(p.tasks.map((t) => t.title), ["Maths assignment", "Chapter 1", "Chapter 2", "English presentation"]);
  assert.equal(p.tasks[0].prio, "High");
  assert.match(p.intro, /^Got it\. Let’s organise everything\. I’ve split your 4 responsibilities into small steps: about 3 h 35 min of focus\.$/);
  assert.match(p.outro, /Start with “do the first three exercises” for “Maths assignment” \(25 min\)/);
});

test("Russian plan recognises subjects, chapters and a time budget", () => {
  const p = planFor("У меня задание по математике, две главы прочитать и презентация по английскому.", "ru");
  assert.deepEqual(p.tasks.map((t) => t.title), ["Математика: задание", "Глава 1", "Глава 2", "Английский: презентация"]);
  assert.match(p.intro, /ваши 4 дела/);
  assert.equal(parseBudget("У меня только 45 минут вечером", "ru"), 45);
  assert.equal(parseBudget("У меня всего час", "ru"), 60);
  const r = refit(p, "У меня только 45 минут вечером", "ru");
  assert.ok(r);
  assert.match(r.intro, /10 шагов перенесены на завтра/);
  assert.equal(fmt(95, "ru"), "1 ч 35 мин");
});

test("Azerbaijani plan recognises subjects, chapters and a time budget", () => {
  const p = planFor("Riyaziyyatdan tapşırığım, oxumaq üçün iki fəsil və ingilis dilindən təqdimatım var.", "az");
  assert.deepEqual(p.tasks.map((t) => t.title), ["Riyaziyyat: tapşırıq", "Fəsil 1", "Fəsil 2", "İngilis dili: təqdimat"]);
  assert.equal(parseBudget("Bu axşam cəmi 45 dəqiqəm var", "az"), 45);
  assert.equal(parseBudget("Yalnız bir saatım var", "az"), 60);
  assert.equal(fmt(60, "az"), "1 saat");
});

test("Week plans and greetings in every language", () => {
  assert.equal(planFor("Plan my week").tasks[0].title, "Monday");
  assert.equal(planFor("Спланируй мою неделю", "ru").tasks[0].title, "Понедельник");
  assert.equal(planFor("Həftəmi planla", "az").tasks[0].title, "Bazar ertəsi");
  for (const [q, lang] of [["hi", "en"], ["привет", "ru"], ["salam", "az"]] as const) assert.equal(planFor(q, lang).tasks.length, 0);
});

test("A worry is not turned into a task", () => {
  const p = planFor("Не знаю, с чего начать: убрать комнату и прочитать 3 главы книги", "ru");
  assert.equal(p.tasks[0].title, "Убрать комнату");
  assert.equal(p.tasks.length, 4);
});
