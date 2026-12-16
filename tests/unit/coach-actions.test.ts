import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanActions } from "../../lib/coach-actions.ts";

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

test("at most four actions", () => {
  assert.equal(cleanActions(Array.from({ length: 6 }, () => A({ theme: "dark" })), []).length, 4);
});
