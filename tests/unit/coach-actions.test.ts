import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanActions, sizedSteps, stepParts } from "../../lib/coach-actions.ts";

const blank = { type: "set_theme", theme: "", topic: "", count: 0, difficulty: "", class_id: "", kind: "", title: "", instructions: "", due_date: "", estimate_min: 0, body: "" } as const;
const A = (o: object) => ({ ...blank, ...o }) as Parameters<typeof cleanActions>[0][number];

test("keeps a theme switch, drops one without a theme", () => {
  assert.equal(cleanActions([A({ theme: "light" }), A({})], []).length, 1);
});

test("drops actions for classes the teacher doesn't own", () => {
  const r = cleanActions([
    A({ type: "class_announcement", class_id: "mine", body: "No lesson on Friday" }),
    A({ type: "class_announcement", class_id: "someone-else", body: "Hi" }),
    A({ type: "class_assignment", class_id: "mine", kind: "homework", title: "Essay" }),
  ], ["mine"]);
  assert.deepEqual(r.map((a) => a.type), ["class_announcement", "class_assignment"]);
});

test("clamps test size, defaults difficulty, needs a topic", () => {
  const [t] = cleanActions([A({ type: "create_test", topic: "Photosynthesis", count: 99 }), A({ type: "create_test", topic: "x" })], []);
  assert.equal(t.count, 20);
  assert.equal(t.difficulty, "medium");
  assert.equal(cleanActions([A({ type: "create_test", topic: "x" })], []).length, 0);
});

test("assignments need a class, a kind and a title; bad dates are cleared", () => {
  assert.equal(cleanActions([A({ type: "class_assignment", class_id: "c", title: "Read" })], ["c"]).length, 0);
  const [a] = cleanActions([A({ type: "class_assignment", class_id: "c", kind: "task", title: "Read", due_date: "tomorrow", estimate_min: 2 })], ["c"]);
  assert.equal(a.due_date, "");
  assert.equal(a.estimate_min, 0);
});

test("at most five actions", () => {
  assert.equal(cleanActions(Array.from({ length: 8 }, () => A({ theme: "dark" })), []).length, 5);
});

const refs = { T1: { id: "task-uuid-1", label: "Essay" }, P1: { id: "proj-uuid", label: "School" }, D1: { id: "deck-uuid", label: "Bio" } };

test("params are read from JSON text and checked per type", () => {
  const [m] = cleanActions([A({ type: "move_task", ref: "t1", params: '{"date":"2026-12-18"}' })], [], refs);
  assert.equal(m.ref, "T1");
  assert.deepEqual(m.args, { date: "2026-12-18" });
  assert.equal(m.params, "");
  assert.equal(cleanActions([A({ type: "move_task", ref: "T1", params: '{"date":"friday"}' })], [], refs).length, 0);
  assert.equal(cleanActions([A({ type: "set_focus_timer", params: '{"focus":40}' })], []).length, 1);
  assert.equal(cleanActions([A({ type: "set_focus_timer", params: '{"focus":2}' })], []).length, 0);
  assert.equal(cleanActions([A({ type: "set_focus_timer", params: "not json" })], []).length, 0);
});

test("labels must exist and be the right kind", () => {
  assert.equal(cleanActions([A({ type: "complete_task", ref: "T9" })], [], refs).length, 0);
  assert.equal(cleanActions([A({ type: "delete_deck", ref: "T1" })], [], refs).length, 0);
  assert.equal(cleanActions([A({ type: "delete_deck", ref: "D1" })], [], refs).length, 1);
  // start_focus works with or without a task, but not with a wrong label
  assert.equal(cleanActions([A({ type: "start_focus", params: '{"minutes":30}' })], [], refs).length, 1);
  assert.equal(cleanActions([A({ type: "start_focus", ref: "D1", params: '{"minutes":30}' })], [], refs).length, 0);
});

test("unknown project label is dropped from a new task, known one kept", () => {
  const [a, b] = cleanActions([
    A({ type: "create_task", params: '{"title":"Read ch. 3","minutes":35,"project":"P7"}' }),
    A({ type: "create_task", params: '{"title":"Lab","project":"p1"}' }),
  ], [], refs);
  assert.equal(a.args?.project, undefined);
  assert.equal(a.args?.minutes, 35);
  assert.equal(b.args?.project, "P1");
});

test("teacher-only actions need a teacher", () => {
  assert.equal(cleanActions([A({ type: "create_class", params: '{"name":"9A"}' })], []).length, 0);
  assert.equal(cleanActions([A({ type: "create_class", params: '{"name":"9A"}' })], [], {}, { teacher: true }).length, 1);
});

test("shield needs a real change; domains are cleaned", () => {
  assert.equal(cleanActions([A({ type: "shield_sites", params: "{}" })], []).length, 0);
  const [s] = cleanActions([A({ type: "shield_sites", params: '{"add":["https://www.YouTube.com/watch"]}' })], []);
  assert.ok(s);
});

test("steps keep their own minutes; old string steps still read", () => {
  assert.deepEqual(stepParts("Outline (10 min)"), { title: "Outline", minutes: 10 });
  assert.deepEqual(stepParts("Just a step"), { title: "Just a step", minutes: 0 });
  assert.deepEqual(stepParts({ title: "Draft", minutes: 40 }), { title: "Draft", minutes: 40 });
  const r = sizedSteps([{ title: "Outline", minutes: 10 }, { title: "Draft", minutes: 40 }, { title: "Edit", minutes: 15 }], 25);
  assert.deepEqual(r.steps.map((s) => s.minutes), [10, 40, 15]);
  assert.equal(r.estimate_min, 65);
  const c = sizedSteps([{ title: "Tiny", minutes: 1 }, { title: "Huge", minutes: 900 }], 0);
  assert.deepEqual(c.steps.map((s) => s.minutes), [5, 120]);
  assert.equal(sizedSteps([], 0).estimate_min, 15);
  assert.equal(sizedSteps(["a", "b"], 50).estimate_min, 50);
});
