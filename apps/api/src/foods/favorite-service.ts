import { scaleNutrients } from '@fitplan/core';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { favoriteFoods, foods } from '../db/schema';
import { findVisibleFood, summaryColumns, toSummary, visibleTo, type FoodSummary } from './food-service';
import { loadAmounts, type UsualAmount } from './usual-amount';

// See docs/superpowers/specs/2026-11-22-my-food-library-design.md.

/** With the amount a one-tap add logs. */
export interface FavoriteFood extends FoodSummary, UsualAmount {
  /** Image key in the food library tab; null = no picture. */
  libraryKey: string | null;
  /** kcal of that amount with the food's current values; null = unknown. */
  kcal: number | null;
}

/** Star a food. False when the user cannot see it (not found, or someone else's custom food). */
export async function addFavorite(db: Db, userId: string, foodId: string, now = new Date()): Promise<boolean> {
  const food = await findVisibleFood(db, userId, foodId);
  if (!food) return false;
  await db.insert(favoriteFoods).values({ userId, foodId: food.id, createdAt: now.toISOString() }).onConflictDoNothing();
  return true;
}

/** Unstar a food; a food that was not starred is left as it is. */
export async function removeFavorite(db: Db, userId: string, foodId: string): Promise<void> {
  await db.delete(favoriteFoods).where(and(eq(favoriteFoods.userId, userId), eq(favoriteFoods.foodId, foodId)));
}

/**
 * The user's starred foods, newest first, each with the amount a one-tap add logs (`loadAmounts`).
 */
export async function listFavorites(db: Db, userId: string): Promise<FavoriteFood[]> {
  const starred = db.select({ id: favoriteFoods.foodId }).from(favoriteFoods).where(eq(favoriteFoods.userId, userId));
  const [rows, amountsOf] = await Promise.all([
    db
      .select({ ...summaryColumns, libraryKey: foods.libraryKey })
      .from(favoriteFoods)
      .innerJoin(foods, eq(foods.id, favoriteFoods.foodId))
      .where(and(eq(favoriteFoods.userId, userId), visibleTo(userId)))
      .orderBy(desc(favoriteFoods.createdAt), desc(sql`${favoriteFoods}.rowid`)),
    loadAmounts(db, userId, starred),
  ]);
  return rows.map((food) => {
    const summary = toSummary(food);
    const { usual } = amountsOf(food.id);
    return { ...summary, libraryKey: food.libraryKey, ...usual, kcal: scaleNutrients(summary.per100g, usual.grams).kcal };
  });
}
