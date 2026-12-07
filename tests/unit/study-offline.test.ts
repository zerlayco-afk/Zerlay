import { test } from "node:test";
import assert from "node:assert/strict";
import { extractTerms, grade, matchShort, offlineNotes, publicQuestions, shuffle, testFromCards } from "../../lib/study/offline.ts";

const cards = [
  { front: "Mitosis", back: "Cell division into two identical cells" },
  { front: "Osmosis", back: "Water moving through a membrane" },
  { front: "Ribosome", back: "Makes proteins" },
  { front: "Mitochondrion", back: "Produces energy" },
  { front: "Nucleus", back: "Holds DNA" },
];

test("test from cards: one right option among 4, answers hidden from the browser", () => {
  const qs = testFromCards(cards, 3, 7);
  assert.equal(qs.length, 3);
  for (const q of qs) {
    assert.equal(q.type, "mcq");
    if (q.type !== "mcq") continue;
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    const card = cards.find((c) => c.front === q.prompt)!;
    assert.equal(q.options[q.answer], card.back);
  }
  const pub = publicQuestions(qs);
  assert.ok(pub.every((p) => !("answer" in p) && !("explanation" in p)));
});

test("test from cards needs 4 distinct answers", () => {
  assert.deepEqual(testFromCards(cards.slice(0, 3), 5, 1), []);
  assert.deepEqual(testFromCards([...cards.slice(0, 3), { front: "x", back: "Makes proteins" }], 5, 1), []);
});

test("shuffle is deterministic and keeps items", () => {
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], 9), shuffle([1, 2, 3, 4, 5], 9));
  assert.deepEqual([...shuffle([1, 2, 3, 4, 5], 9)].sort(), [1, 2, 3, 4, 5]);
});

test("short answers: exact, key words, wrong, empty", () => {
  assert.ok(matchShort("Produces energy", "produces ENERGY!"));
  assert.ok(matchShort("Water moving through a membrane", "water passes a membrane by moving"));
  assert.ok(!matchShort("Water moving through a membrane", "makes proteins"));
  assert.ok(!matchShort("Produces energy", ""));
});

test("grading counts MCQ exactly and short answers by matching", () => {
  const qs = [
    { type: "mcq" as const, prompt: "2+2", options: ["3", "4"], answer: 1, explanation: "" },
    { type: "short" as const, prompt: "Capital of France", answer: "Paris", explanation: "" },
    { type: "mcq" as const, prompt: "1+1", options: ["2", "3"], answer: 0, explanation: "" },
  ];
  const g = grade(qs, [1, "paris", 1]);
  assert.equal(g.score, 2);
  assert.equal(g.total, 3);
  assert.deepEqual(g.results.map((r) => r.correct), [true, true, false]);
  assert.equal(g.results[2].answer, "2");
  assert.equal(grade(qs, ["1", null, 0]).score, 1); // a string for an MCQ never counts
});

test("terms from lines and from 'X is Y' sentences", () => {
  const t = extractTerms("Osmosis - water through a membrane\nATP: energy currency of the cell\nPhotosynthesis is the process plants use to make sugar from light. Something else happened today.");
  assert.deepEqual(t.map((x) => x.term), ["Osmosis", "ATP", "Photosynthesis"]);
});

test("offline notes: summary from first sentences, key points from the rest", () => {
  const text = "The cell is the basic unit of life. Cells have membranes. Every living thing is made of cells. The nucleus contains genetic material and controls the cell. Mitochondria release energy from food through respiration. Ribosomes build proteins.";
  const n = offlineNotes(text);
  assert.ok(n.summary.startsWith("The cell is the basic unit of life."));
  assert.ok(n.keyPoints.length >= 2);
  assert.ok(n.keyPoints.every((k) => !n.summary.includes(k)));
});
