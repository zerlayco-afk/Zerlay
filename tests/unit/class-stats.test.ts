import { test } from "node:test";
import assert from "node:assert/strict";
import { cellFor, classStats, toCsv, weekOf, type Rows, type SAssignment } from "../../lib/classes/stats.ts";

const A: SAssignment[] = [
  { id: "t1", kind: "task", title: "Read ch. 4", topic: "Cells", due_date: "2026-12-01", created_at: "2026-11-20T10:00:00Z" },
  { id: "q1", kind: "test", title: "Quiz 1", topic: "Genetics", due_date: "2026-12-10", created_at: "2026-11-25T10:00:00Z" },
  { id: "h1", kind: "homework", title: "Essay", topic: "", due_date: null, created_at: "2026-12-02T10:00:00Z" },
  { id: "d1", kind: "deck", title: "Terms", topic: "Cells", due_date: null, created_at: "2026-12-03T10:00:00Z" },
];
const S = [{ user_id: "u1", display_name: "Aysel" }, { user_id: "u2", display_name: "Murad" }];
const R: Rows = {
  tasks: [{ assignment_id: "t1", user_id: "u1", done: true }, { assignment_id: "t1", user_id: "u2", done: false }],
  decks: [{ assignment_id: "d1", user_id: "u1", total: 4, studied: 4, mastered: 1 }, { assignment_id: "d1", user_id: "u2", total: 4, studied: 1, mastered: 0 }],
  attempts: [
    { assignment_id: "q1", user_id: "u1", pct: 50, day: "2026-12-02" }, { assignment_id: "q1", user_id: "u1", pct: 80, day: "2026-12-04" },
    { assignment_id: "q1", user_id: "u2", pct: 40, day: "2026-12-08" },
  ],
  submissions: [{ assignment_id: "h1", user_id: "u1", submitted: true, score: 90 }, { assignment_id: "h1", user_id: "u2", submitted: false, score: null }],
};
const today = "2026-12-07";

test("cells: done, started, score and overdue per kind", () => {
  assert.deepEqual(cellFor(A[0], "u2", R, today), { done: false, started: false, score: null, overdue: true });
  assert.deepEqual(cellFor(A[1], "u1", R, today), { done: true, started: true, score: 80, overdue: false }); // best attempt
  assert.deepEqual(cellFor(A[2], "u1", R, today), { done: true, started: true, score: 90, overdue: false });
  assert.deepEqual(cellFor(A[3], "u2", R, today), { done: false, started: true, score: null, overdue: false });
});

test("class stats: completion, averages, overdue, hardest topics, weekly trend", () => {
  const s = classStats(A, S, R, today);
  assert.equal(s.completion, 63); // 5 of 8 cells done
  assert.equal(s.avgScore, 70); // 80, 40, 90
  assert.deepEqual(s.perAssignment.map((a) => [a.id, a.completion, a.avgScore, a.overdue]), [["t1", 50, null, 1], ["q1", 100, 60, 0], ["h1", 50, 90, 0], ["d1", 50, null, 0]]);
  assert.deepEqual(s.perStudent.map((x) => [x.name, x.completion, x.avgScore, x.overdue]), [["Aysel", 100, 85, 0], ["Murad", 25, 40, 1]]);
  assert.deepEqual(s.overdueList.map((x) => x.name), ["Murad"]);
  assert.equal(s.topics[0].topic, "Genetics"); // lowest score first
  assert.deepEqual(s.topics.map((x) => x.topic), ["Genetics", "Essay", "Cells"]);
  assert.deepEqual(s.trend, [{ week: "2026-11-30", avg: 65 }, { week: "2026-12-07", avg: 40 }]);
});

test("filters by assignment, student and date", () => {
  assert.equal(classStats(A, S, R, today, { student: "u2" }).completion, 25);
  assert.deepEqual(classStats(A, S, R, today, { assignment: "q1" }).perAssignment.map((a) => a.id), ["q1"]);
  // Date filter uses the due date, else the creation day
  assert.deepEqual(classStats(A, S, R, today, { from: "2026-12-02", to: "2026-12-05" }).assignments.map((a) => a.id), ["h1", "d1"]);
  assert.equal(classStats([], S, R, today).completion, null);
});

test("week of and CSV escaping", () => {
  assert.equal(weekOf("2026-12-06"), "2026-11-30"); // Sunday → previous Monday
  assert.equal(weekOf("2026-12-07"), "2026-12-07");
  assert.equal(toCsv([["Name", "Note"], ["A \"B\"", "=1+1"], [null, -5]]), '"Name","Note"\r\n"A ""B""","\'=1+1"\r\n"","\'-5"\r\n');
});
