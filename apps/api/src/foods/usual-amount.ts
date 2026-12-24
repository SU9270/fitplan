import { defaultPortion } from '@fitplan/core';
import { and, asc, desc, eq, inArray, sql, type SQLWrapper } from 'drizzle-orm';
import type { Db } from '../db/client';
import { diaryEntries, foodPortions } from '../db/schema';

/** The amount to start from when a user logs a food: a portion, or grams when `portionId` is null. */
export interface UsualAmount {
  portionId: string | null;
  portionLabel: string | null;
  quantity: number;
  grams: number;
}

export interface FoodPortionView {
  id: string;
  /** Null for a custom food's unnamed serving (the app shows "1 serving"). */
  label: string | null;
  grams: number;
}

/** The food page's default when a food has no portions. */
const DEFAULT_GRAMS = 100;

/**
 * Portions and usual amount of the given foods: the amount of the user's newest diary entry (the
 * rule of `getRecentFoods`), else its `defaultPortion` × 1, else 100 g. `foodIds`: a short list or a
 * subquery (D1 allows 100 bound parameters per query).
 */
export async function loadAmounts(
  db: Db,
  userId: string,
  foodIds: string[] | SQLWrapper,
): Promise<(foodId: string) => { portions: FoodPortionView[]; usual: UsualAmount }> {
  const [entries, portions] = await db.batch([
    db
      .select({
        foodId: diaryEntries.foodId,
        portionId: diaryEntries.portionId,
        quantity: diaryEntries.quantity,
        grams: diaryEntries.grams,
      })
      .from(diaryEntries)
      .where(and(eq(diaryEntries.userId, userId), inArray(diaryEntries.foodId, foodIds)))
      .orderBy(desc(diaryEntries.createdAt), desc(sql`${diaryEntries}.rowid`)),
    db
      .select({ id: foodPortions.id, foodId: foodPortions.foodId, label: foodPortions.label, grams: foodPortions.grams })
      .from(foodPortions)
      .where(inArray(foodPortions.foodId, foodIds))
      .orderBy(asc(foodPortions.sortOrder), asc(foodPortions.id)),
  ]);

  const newest = new Map<string | null, (typeof entries)[number]>();
  for (const entry of entries) if (!newest.has(entry.foodId)) newest.set(entry.foodId, entry);
  const portionsOf = new Map<string, FoodPortionView[]>();
  for (const { foodId, ...portion } of portions) portionsOf.set(foodId, [...(portionsOf.get(foodId) ?? []), portion]);

  const inGrams = (grams: number): UsualAmount => ({ portionId: null, portionLabel: null, quantity: grams, grams });
  // The add resolves the portion as it is now (a re-import or an edit may have changed its weight),
  // so give that weight, not the one an old entry was logged with.
  const inPortions = (portion: FoodPortionView, quantity: number): UsualAmount => ({
    portionId: portion.id,
    portionLabel: portion.label,
    quantity,
    grams: portion.grams * quantity,
  });

  return (foodId) => {
    const own = portionsOf.get(foodId) ?? [];
    const last = newest.get(foodId);
    const first = defaultPortion(own);
    if (!last) return { portions: own, usual: first ? inPortions(first, 1) : inGrams(DEFAULT_GRAMS) };
    // A deleted portion leaves its label behind on the entry: use grams instead.
    const portion = own.find((p) => p.id === last.portionId);
    return { portions: own, usual: portion ? inPortions(portion, last.quantity) : inGrams(last.grams) };
  };
}
