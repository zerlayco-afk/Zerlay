import "server-only";
import { sql } from "./db";
import { status, type CardStatus } from "@/lib/study/srs";

export type Deck = { id: string; title: string; subject: string; total: number; due: number; mastered: number; updated_at: Date };
export type Card = { id: string; deck_id: string; front: string; back: string; ease: number; interval_days: number; repetitions: number; lapses: number; due_at: Date; status: CardStatus };

export async function listDecks(userId: string): Promise<Deck[]> {
  return sql<Deck[]>`
    select d.id, d.title, d.subject, d.updated_at,
           count(c.id)::int as total,
           count(c.id) filter (where c.due_at <= now())::int as due,
           count(c.id) filter (where c.interval_days >= 21 and c.repetitions > 0)::int as mastered
    from flashcard_decks d left join flashcards c on c.deck_id = d.id
    where d.user_id = ${userId}
    group by d.id order by d.updated_at desc`;
}

export async function getDeck(userId: string, deckId: string) {
  const [d] = await sql<{ id: string; title: string; subject: string }[]>`select id, title, subject from flashcard_decks where id = ${deckId} and user_id = ${userId}`;
  return d ?? null;
}

const withStatus = (rows: Omit<Card, "status">[]): Card[] => rows.map((c) => ({ ...c, status: status({ repetitions: c.repetitions, intervalDays: c.interval_days, lapses: c.lapses }) }));

export async function listCards(userId: string, deckId: string): Promise<Card[]> {
  return withStatus(await sql<Omit<Card, "status">[]>`
    select id, deck_id, front, back, ease, interval_days, repetitions, lapses, due_at from flashcards
    where deck_id = ${deckId} and user_id = ${userId} order by created_at`);
}

/** Cards due now (oldest first), from one deck or all decks; capped so a session stays short. */
export async function dueCards(userId: string, deckId: string | null, limit = 50): Promise<Card[]> {
  return withStatus(await sql<Omit<Card, "status">[]>`
    select id, deck_id, front, back, ease, interval_days, repetitions, lapses, due_at from flashcards
    where user_id = ${userId} and due_at <= now() ${deckId ? sql`and deck_id = ${deckId}` : sql``}
    order by due_at limit ${limit}`);
}

export async function reviewStats(userId: string) {
  const [r] = await sql<{ today: number; week: number; days: string[] }[]>`
    select count(*) filter (where reviewed_at >= date_trunc('day', now() at time zone u.timezone) at time zone u.timezone)::int as today,
           count(*) filter (where reviewed_at >= now() - interval '7 days')::int as week,
           coalesce(array_agg(distinct ((reviewed_at at time zone u.timezone)::date)::text) filter (where reviewed_at >= now() - interval '60 days'), '{}') as days
    from users u left join flashcard_reviews r on r.user_id = u.id where u.id = ${userId} group by u.timezone`;
  return { today: r?.today ?? 0, week: r?.week ?? 0, days: r?.days ?? [] };
}
