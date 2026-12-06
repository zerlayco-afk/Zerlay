// Fails (exit 1) when any locale in messages/ is missing a key that another locale has, or has an empty
// value, or uses different {placeholders}. Prints the full list. Run: node scripts/i18n-check.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "messages");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const flat = (o, p = "", out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    if (k === "_meta") continue;
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === "object") flat(v, key, out);
    else out[key] = String(v);
  }
  return out;
};
const data = Object.fromEntries(files.map((f) => [f.replace(".json", ""), flat(JSON.parse(readFileSync(join(dir, f), "utf8")))]));
const locales = Object.keys(data);
const allKeys = new Set(locales.flatMap((l) => Object.keys(data[l])));
// Argument names, including ICU forms such as {hours, plural, one {# hour} other {# hours}}.
// A brace right after a plural selector (one, few, other, =0, ...) is an option body, not an argument.
const vars = (s) => [...new Set([...s.matchAll(/(?<!(?:\b(?:zero|one|two|few|many|other)|=\d+)\s*)\{\s*(\w+)\s*[,}]/g)].map((m) => m[1]))].sort().join(",");
const problems = [];
for (const key of [...allKeys].sort()) {
  const present = locales.filter((l) => key in data[l]);
  for (const l of locales) {
    if (!(key in data[l])) problems.push(`${l}: missing  ${key}`);
    else if (!data[l][key].trim()) problems.push(`${l}: empty    ${key}`);
  }
  const ref = data.en?.[key] ?? data[present[0]][key];
  for (const l of present) if (vars(data[l][key]) !== vars(ref)) problems.push(`${l}: placeholders differ in ${key} ({${vars(data[l][key])}} vs {${vars(ref)}})`);
}
if (problems.length) {
  console.error(`i18n check failed: ${problems.length} problem(s)\n` + problems.map((p) => "  " + p).join("\n"));
  process.exit(1);
}
console.log(`i18n check passed: ${allKeys.size} keys in ${locales.join(", ")}`);
