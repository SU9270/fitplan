import { inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { foods } from '../db/schema';
import { summaryColumns, toSummary, type FoodSummary } from './food-service';
import { loadAmounts, type FoodPortionView, type UsualAmount } from './usual-amount';

/** A food as the review page needs it: what it contains, and the amount to start from. */
export interface ReviewFood extends FoodSummary {
  portions: FoodPortionView[];
  usual: UsualAmount;
}

/** The foods by id; an unknown id is missing. `ids`: at most 100 (D1's limit of bound values). */
export async function loadReviewFoods(db: Db, userId: string, ids: readonly string[]): Promise<Map<string, ReviewFood>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const [rows, amountsOf] = await Promise.all([
    db.select(summaryColumns).from(foods).where(inArray(foods.id, unique)),
    loadAmounts(db, userId, unique),
  ]);
  return new Map(rows.map((row) => [row.id, { ...toSummary(row), ...amountsOf(row.id) }]));
}
