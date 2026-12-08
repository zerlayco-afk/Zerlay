"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { awardFlashReview } from "@/lib/server/engine";
import { ActionError, actionUser } from "@/lib/server/auth";
import { parseBulk, schedule, type Grade } from "@/lib/study/srs";
import { act } from "./result";

// Fair-use caps (not a paid-plan limit): keep a runaway script from filling the database.
const MAX_DECKS = 100, MAX_CARDS_PER_DECK = 1000;

const uuid = z.uuid("Invalid id.");
const DeckInput = z.object({
  title: z.string().trim().min(1, "Give the deck a name.").max(80, "Keep the deck name under 80 characters."),
  subject: z.string().trim().max(60).optional().default(""),
});
const CardInput = z.object({
  front: z.string().trim().min(1, "Write the question side.").max(500, "Keep the question under 500 characters."),
  back: z.string().trim().min(1, "Write the answer side.").max(1000, "Keep the answer under 1,000 characters."),
});

async function ownDeck(userId: string, deckId: string) {
  const [d] = await sql`select id from flashcard_decks where id = ${deckId} and user_id = ${userId}`;
  if (!d) throw new ActionError("Deck not found.");
}
async function roomFor(deckId: string, adding: number) {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from flashcards where deck_id = ${deckId}`;
  if (n + adding > MAX_CARDS_PER_DECK) throw new ActionError("A deck can hold up to 1,000 cards. Start a new deck for the rest.");
}
const touch = (deckId: string) => sql`update flashcard_decks set updated_at = now() where id = ${deckId}`;

export async function createDeck(input: z.input<typeof DeckInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = DeckInput.parse(input);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from flashcard_decks where user_id = ${u.id}`;
    if (n >= MAX_DECKS) throw new ActionError("You can have up to 100 decks.");
    const [row] = await sql<{ id: string }[]>`insert into flashcard_decks (user_id, title, subject) values (${u.id}, ${d.title}, ${d.subject}) returning id`;
    revalidatePath("/app/flashcards");
    return { id: row.id };
  });
}

export async function updateDeck(deckId: string, input: z.input<typeof DeckInput>) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(deckId); const d = DeckInput.parse(input);
    await ownDeck(u.id, id);
    await sql`update flashcard_decks set title = ${d.title}, subject = ${d.subject}, updated_at = now() where id = ${id}`;
    revalidatePath("/app/flashcards"); revalidatePath(`/app/flashcards/${id}`);
    return null;
  });
}

export async function deleteDeck(deckId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(deckId);
    await ownDeck(u.id, id);
    await sql`delete from flashcard_decks where id = ${id}`;
    revalidatePath("/app/flashcards");
    return null;
  });
}

export async function addCard(deckId: string, input: z.input<typeof CardInput>) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(deckId); const c = CardInput.parse(input);
    await ownDeck(u.id, id); await roomFor(id, 1);
    await sql`insert into flashcards (deck_id, user_id, front, back) values (${id}, ${u.id}, ${c.front}, ${c.back})`;
    await touch(id);
    revalidatePath(`/app/flashcards/${id}`);
    return null;
  });
}

/** Adds many cards from pasted lines ("question - answer" per line). Returns how many were added. */
export async function addCardsBulk(deckId: string, text: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(deckId);
    const cards = parseBulk(String(text ?? "").slice(0, 200_000));
    if (!cards.length) throw new ActionError("No cards found. Put one card per line: question - answer.");
    await ownDeck(u.id, id); await roomFor(id, cards.length);
    await sql`insert into flashcards ${sql(cards.map((c) => ({ deck_id: id, user_id: u.id, front: c.front, back: c.back })))}`;
    await touch(id);
    revalidatePath(`/app/flashcards/${id}`);
    return { added: cards.length };
  });
}

export async function updateCard(cardId: string, input: z.input<typeof CardInput>) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(cardId); const c = CardInput.parse(input);
    const [row] = await sql<{ deck_id: string }[]>`update flashcards set front = ${c.front}, back = ${c.back} where id = ${id} and user_id = ${u.id} returning deck_id`;
    if (!row) throw new ActionError("Card not found.");
    revalidatePath(`/app/flashcards/${row.deck_id}`);
    return null;
  });
}

export async function deleteCard(cardId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(cardId);
    const [row] = await sql<{ deck_id: string }[]>`delete from flashcards where id = ${id} and user_id = ${u.id} returning deck_id`;
    if (!row) throw new ActionError("Card not found.");
    revalidatePath(`/app/flashcards/${row.deck_id}`);
    return null;
  });
}

/** Records an answer and schedules the next review. The schedule is computed on the server only. */
export async function reviewCard(cardId: string, grade: number) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(cardId);
    const g = z.number().int().min(0).max(3).parse(grade) as Grade;
    return sql.begin(async (tx) => {
      const [c] = await tx<{ ease: number; interval_days: number; repetitions: number; lapses: number }[]>`
        select ease, interval_days, repetitions, lapses from flashcards where id = ${id} and user_id = ${u.id} for update`;
      if (!c) throw new ActionError("Card not found.");
      const next = schedule({ ease: c.ease, intervalDays: c.interval_days, repetitions: c.repetitions, lapses: c.lapses }, g, new Date());
      await tx`update flashcards set ease = ${next.ease}, interval_days = ${next.intervalDays}, repetitions = ${next.repetitions}, lapses = ${next.lapses},
               due_at = ${next.dueAt}, last_reviewed_at = now() where id = ${id}`;
      const [rev] = await tx<{ id: number }[]>`insert into flashcard_reviews (card_id, user_id, grade, interval_days) values (${id}, ${u.id}, ${g}, ${next.intervalDays}) returning id`;
      const reward = await awardFlashReview(tx, u.id, Number(rev.id));
      return { dueAt: next.dueAt.toISOString(), intervalDays: next.intervalDays, reward };
    });
  });
}
