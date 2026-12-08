import { test } from "node:test";
import assert from "node:assert/strict";
import { grade, publicQuestions, type Question } from "../../lib/study/offline.ts";
import { improvement, topicBreakdown, weakTopics } from "../../lib/study/progress.ts";
import { readiness, rebalance, topicPlan } from "../../lib/study/readiness.ts";

const qs: Question[] = [
  { type: "mcq", prompt: "2+2", options: ["3", "4", "5", "6"], answer: 1, explanation: "", topic: "Arithmetic" },
  { type: "tf", prompt: "The sun is a star.", answer: true, explanation: "", topic: "Space" },
  { type: "tf", prompt: "Moon is a planet.", answer: false, explanation: "", topic: "Space" },
  { type: "short", prompt: "Capital of France", answer: "Paris", explanation: "" },
  { type: "written", prompt: "Explain gravity.", answer: "Mass attracts mass.", explanation: "" },
];

test("public questions hide answers for every type", () => {
  const pub = publicQuestions(qs);
  assert.deepEqual(pub[1], { type: "tf", prompt: "The sun is a star.", topic: "Space" });
  assert.deepEqual(pub[4], { type: "written", prompt: "Explain gravity." });
  assert.ok(!JSON.stringify(pub).includes("Mass attracts"));
});

test("true/false graded exactly; written stays pending without a grader", () => {
  const g = grade(qs, [1, 0, 0, "paris", "Things fall down because of mass."]);
  assert.deepEqual(g.results.map((r) => r.correct), [true, true, false, true, false]);
  assert.equal(g.results[4].pending, true);
  assert.equal(g.score, 3); assert.equal(g.total, 4); assert.equal(g.pending, 1);
});

test("blank written answer is wrong, not pending; a grader scores it", () => {
  assert.equal(grade(qs, [1, 0, 1, "paris", ""]).results[4].pending, false);
  const g = grade(qs, [1, 0, 1, "paris", "mass"], undefined, () => ({ correct: true, feedback: "Good." }));
  assert.equal(g.score, 5); assert.equal(g.total, 5); assert.equal(g.results[4].feedback, "Good.");
});

test("topic breakdown is weakest first and skips pending", () => {
  const t = topicBreakdown([{ correct: true, topic: "A" }, { correct: false, topic: "B" }, { correct: true, topic: "B" }, { correct: false, pending: true, topic: "C" }, { correct: true }]);
  assert.deepEqual(t.map((x) => `${x.topic}:${x.pct}`), ["B:50", "A:100", "General:100"]);
});

test("weak topics need enough questions and a low score", () => {
  const attempts = [
    { results: [{ correct: false, topic: "Fractions" }, { correct: false, topic: "Fractions" }, { correct: true, topic: "Decimals" }] },
    { results: [{ correct: true, topic: "Fractions" }, { correct: false, topic: "Decimals" }, { correct: false }, { correct: false }] },
  ];
  assert.deepEqual(weakTopics(attempts).map((t) => `${t.topic}:${t.pct}`), ["Fractions:33", "Decimals:50"]);
  assert.deepEqual(weakTopics(attempts, { minQuestions: 3 }).map((t) => t.topic), ["Fractions"]);
});

test("improvement compares first and last attempts", () => {
  assert.equal(improvement([{ day: "2026-01-01", pct: 50 }]), null);
  assert.deepEqual(improvement([{ day: "2026-01-03", pct: 80 }, { day: "2026-01-01", pct: 40 }, { day: "2026-01-02", pct: 60 }, { day: "2026-01-04", pct: 90 }]), { first: 50, last: 85, change: 35 });
});

test("readiness uses only real data and re-weights missing parts", () => {
  assert.equal(readiness({ cardsLearned: 0, cardsTotal: 0, testPcts: [], topicsTotal: 3, topicsTested: 0 }), null);
  assert.equal(readiness({ cardsLearned: 5, cardsTotal: 10, testPcts: [], topicsTotal: 0, topicsTested: 0 }), 50);
  assert.equal(readiness({ cardsLearned: 10, cardsTotal: 10, testPcts: [100], topicsTotal: 2, topicsTested: 2 }), 100);
  const r = readiness({ cardsLearned: 0, cardsTotal: 10, testPcts: [80], topicsTotal: 4, topicsTested: 2 })!;
  assert.ok(r > 30 && r < 60, String(r));
});

test("topic plan covers every topic before review days and ends with review", () => {
  const p = topicPlan({ today: "2026-12-07", examDate: "2026-12-17", topics: ["A", "B", "C", "D", "E"], newCards: 40, level: "some", minutesPerDay: 45 });
  assert.equal(p.length, 10);
  assert.equal(p[0].day, "2026-12-07"); assert.equal(p.at(-1)!.day, "2026-12-16");
  const learned = p.filter((d) => !d.review).flatMap((d) => d.topics);
  assert.deepEqual([...new Set(learned)].sort(), ["A", "B", "C", "D", "E"]);
  assert.deepEqual(p.slice(-2).map((d) => d.review), [true, true]);
  assert.equal(p.reduce((s, d) => s + d.newCards, 0), 40);
  assert.ok(p.find((d) => d.day === "2026-12-15")!.mock, "mock test two days before");
  assert.ok(p.every((d) => d.minutes === 45));
});

test("new students go through topics twice when there is room", () => {
  const p = topicPlan({ today: "2026-12-01", examDate: "2026-12-21", topics: ["A", "B", "C"], newCards: 0, level: "new", minutesPerDay: 30 });
  assert.equal(p.filter((d) => !d.review).flatMap((d) => d.topics).filter((x) => x === "A").length, 2);
  assert.deepEqual(topicPlan({ today: "2026-12-07", examDate: "2026-12-07", topics: ["A"], newCards: 0, level: "some", minutesPerDay: 30 }), []);
});

test("rebalance moves missed tasks forward, never past the day before the exam", () => {
  const m = rebalance([{ id: "b", due: "2026-12-03" }, { id: "a", due: "2026-12-02" }, { id: "c", due: "2026-12-07" }], { today: "2026-12-07", examDate: "2026-12-09" });
  assert.deepEqual([...m.entries()], [["a", "2026-12-07"], ["b", "2026-12-08"]]);
  const m2 = rebalance([{ id: "a", due: "2026-12-01" }, { id: "b", due: "2026-12-02" }, { id: "c", due: "2026-12-03" }], { today: "2026-12-07", examDate: "2026-12-09", perDay: 1 });
  assert.equal(m2.get("c"), "2026-12-08");
});
