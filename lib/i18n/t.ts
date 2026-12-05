// Client-safe translator over a message tree passed from the server (no JSON imports here,
// so a page only ships the one locale and namespace it needs).
export type MessageTree = { [k: string]: string | MessageTree };

export function makeT(tree: MessageTree) {
  return (key: string, vars: Record<string, string | number> = {}) => {
    let cur: string | MessageTree | undefined = tree;
    for (const part of key.split(".")) {
      if (!cur || typeof cur === "string") { cur = undefined; break; }
      cur = cur[part];
    }
    const s = typeof cur === "string" ? cur : key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  };
}
export type T = ReturnType<typeof makeT>;
