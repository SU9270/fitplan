import type { FoodRestrictions } from '@fitplan/validators';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { foodRestrictions } from '../db/schema';

// The allergies and foods to avoid a user told the assistant. They also apply to the suggestions
// on the Today page (2026-12-26); which foods they leave out is decided in food-rules.ts.

const SEPARATOR = '|';
const join = (values: readonly string[]) => values.join(SEPARATOR);
const split = <T extends string>(text: string) => text.split(SEPARATOR).filter((value) => value !== '') as T[];

/** Null until the user has answered; an empty list of allergies is an answer. */
export async function getRestrictions(db: Db, userId: string): Promise<FoodRestrictions | null> {
  const [row] = await db.select().from(foodRestrictions).where(eq(foodRestrictions.userId, userId));
  return row ? { allergens: split(row.allergens), avoid: split(row.avoid), avoidText: row.avoidText } : null;
}

export async function saveRestrictions(db: Db, userId: string, input: FoodRestrictions, now = new Date()): Promise<void> {
  const values = {
    allergens: join(input.allergens),
    avoid: join(input.avoid),
    avoidText: input.avoidText,
    updatedAt: now.toISOString(),
  };
  await db.insert(foodRestrictions).values({ userId, ...values }).onConflictDoUpdate({ target: foodRestrictions.userId, set: values });
}
