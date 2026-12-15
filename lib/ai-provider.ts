/**
 * Which AI service answers: Anthropic (ANTHROPIC_API_KEY) or Google Gemini (GEMINI_API_KEY). AI_PROVIDER picks one
 * when both keys are set; with neither, the app uses its offline planner. Pure, so it can be unit-tested; it only
 * looks at whether keys exist, never at their values.
 */
export type AiProvider = "anthropic" | "gemini";
type Env = Record<string, string | undefined>;

export function pickAiProvider(env: Env): AiProvider | null {
  const want = env.AI_PROVIDER?.trim().toLowerCase();
  if (want === "gemini") return env.GEMINI_API_KEY ? "gemini" : null;
  if (want === "anthropic") return env.ANTHROPIC_API_KEY ? "anthropic" : null;
  if (env.ANTHROPIC_API_KEY) return "anthropic";
  if (env.GEMINI_API_KEY) return "gemini";
  return null;
}
