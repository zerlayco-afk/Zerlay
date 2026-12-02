import "server-only";
import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
  var __zerlaySql: postgres.Sql | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See README → Environment variables.");
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE || 5),
    idle_timeout: 20,
    prepare: !/pooler\.supabase\.com:6543/.test(url), // Supabase transaction pooler doesn't support prepared statements
    onnotice: () => {},
    transform: { undefined: null },
  });
}

/** Lazily created so builds without DATABASE_URL still succeed. */
export const sql: postgres.Sql = new Proxy((() => {}) as unknown as postgres.Sql, {
  get(_t, prop) {
    globalThis.__zerlaySql ??= create();
    return Reflect.get(globalThis.__zerlaySql, prop);
  },
  apply(_t, thisArg, args) {
    globalThis.__zerlaySql ??= create();
    return Reflect.apply(globalThis.__zerlaySql as unknown as (...a: unknown[]) => unknown, thisArg, args);
  },
});

export type Tx = postgres.TransactionSql;
export type Db = postgres.Sql | postgres.TransactionSql;

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}
