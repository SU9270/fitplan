import { scaleNutrients, sumNutrients } from '@fitplan/core';
import { amountFromEntry, checkAmount, type AmountUnit } from '../diary/amount';
import type { MealPhotoItem, ReviewFood } from '../diary/api-types';

export interface RowAmount {
  unit: AmountUnit;
  quantity: string;
}

/** One line of the review page. `food` null: named by the model, but not in the food library. */
export type ReviewRow = { key: string; name: string } & (
  | { food: ReviewFood; amount: RowAmount }
  | { food: null; amount: null }
);

let nextKey = 0;
const newKey = () => String(nextKey++);

/** A food starts with its usual amount, whether the model found it or the user picked it. */
function rowOf(key: string, name: string, food: ReviewFood | null): ReviewRow {
  return food
    ? { key, name, food, amount: amountFromEntry(food.usual, food.portions) }
    : { key, name, food: null, amount: null };
}

export function rowsFrom(items: readonly MealPhotoItem[]): ReviewRow[] {
  return items.map((item) => rowOf(newKey(), item.name, item.food));
}

/** Puts `food` where the row `key` was, or at the end when `key` is null. */
export function addOrReplace(rows: readonly ReviewRow[], key: string | null, food: ReviewFood): ReviewRow[] {
  if (key === null) return [...rows, rowOf(newKey(), food.name, food)];
  return rows.map((row) => (row.key === key ? rowOf(key, food.name, food) : row));
}

export function removeRow(rows: readonly ReviewRow[], key: string): ReviewRow[] {
  return rows.filter((row) => row.key !== key);
}

export function changeAmount(rows: readonly ReviewRow[], key: string, amount: RowAmount): ReviewRow[] {
  return rows.map((row) => (row.key === key && row.food ? { ...row, amount } : row));
}

/** Rows that will not be logged because the library has no such food. */
export function missingCount(rows: readonly ReviewRow[]): number {
  return rows.filter((row) => row.food === null).length;
}

/** The `items` of POST /api/diary/entries/batch, or null while an amount is not valid. */
export function reviewItems(
  rows: readonly ReviewRow[],
): { foodId: string; portionId: string | null; quantity: number }[] | null {
  const items = [];
  for (const row of rows) {
    if (!row.food) continue;
    const check = checkAmount(row.amount.unit, row.amount.quantity);
    if (!check.ok) return null;
    items.push({ foodId: row.food.id, portionId: check.portionId, quantity: check.quantity });
  }
  return items;
}

/** Calories of the rows with a valid amount. `unknown`: at least one food has no calorie data. */
export function reviewTotal(rows: readonly ReviewRow[]): { kcal: number; unknown: boolean } {
  const { totals, unknown } = sumNutrients(
    rows.flatMap((row) => {
      if (!row.food) return [];
      const check = checkAmount(row.amount.unit, row.amount.quantity);
      return check.ok ? [scaleNutrients(row.food.per100g, check.grams)] : [];
    }),
  );
  return { kcal: totals.kcal, unknown: unknown.includes('kcal') };
}
