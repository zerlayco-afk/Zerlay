import { test } from "node:test";
import assert from "node:assert/strict";
import { pickAiProvider } from "../../lib/ai-provider.ts";

test("no key: offline planner", () => {
  assert.equal(pickAiProvider({}), null);
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "" }), null);
});

test("one key picks that service", () => {
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "a" }), "anthropic");
  assert.equal(pickAiProvider({ GEMINI_API_KEY: "g" }), "gemini");
});

test("both keys: Anthropic unless AI_PROVIDER says gemini", () => {
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" }), "anthropic");
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g", AI_PROVIDER: "gemini" }), "gemini");
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g", AI_PROVIDER: " Gemini " }), "gemini");
});

test("AI_PROVIDER without its key: offline, never the other service", () => {
  assert.equal(pickAiProvider({ ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" }), null);
  assert.equal(pickAiProvider({ GEMINI_API_KEY: "g", AI_PROVIDER: "anthropic" }), null);
});

test("unknown AI_PROVIDER falls back to the keys", () => {
  assert.equal(pickAiProvider({ GEMINI_API_KEY: "g", AI_PROVIDER: "openai" }), "gemini");
});
