import { MEALS, type Meal } from '@fitplan/core';
import { z } from 'zod';

// The meal list lives in core (meal targets and plates need it); re-exported for existing imports.
export { MEALS };
export type { Meal };
export const mealSchema = z.enum(MEALS);

/** Upper bound for one diary entry, after a portion × quantity is resolved to grams. */
export const MAX_ENTRY_GRAMS = 5000;
/** Earliest date a diary entry may be logged for. */
export const MIN_DIARY_DATE = '2000-01-01';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written as `YYYY-MM-DD` (rejects 2026-02-30). */
export function isCalendarDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/**
 * The user's local date. Only the shape and range are checked here; "not after tomorrow (UTC)"
 * depends on the clock and is checked by the server (`isDateWithinLogWindow`).
 */
export const isoDateSchema = z
  .string()
  .refine(isCalendarDate, { message: 'invalid_date' })
  .refine((v) => v >= MIN_DIARY_DATE, { message: 'date_out_of_range' });

/**
 * A diary date may be at most one day after the server's UTC date: a user west of UTC is
 * still on "yesterday", one east of it may already be on "tomorrow".
 */
export function isDateWithinLogWindow(date: string, now: Date): boolean {
  const tomorrow = new Date(now.getTime());
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return date <= tomorrow.toISOString().slice(0, 10);
}

/** Query string of GET /api/foods (values arrive as strings). */
export const foodSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type FoodSearchQuery = z.infer<typeof foodSearchQuerySchema>;

/**
 * Query string of GET /api/diary. `meal`: the meal the day's suggestions go to (the app sends the
 * meal of the current time, which the server cannot know); dinner when left out.
 */
export const diaryDayQuerySchema = z.object({ date: isoDateSchema, meal: mealSchema.optional() });

/** Query string of GET /api/diary/stats: the user's local today (the server has no time zone). */
export const diaryStatsQuerySchema = z.object({ today: isoDateSchema });

const gramsPerServing = z.number().gt(0).max(2000);
const macroGrams = z.number().min(0).max(1000);

/** A custom food as written on a nutrition label: values per serving of `servingGrams` g. */
export const customFoodInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    /** e.g. "1 bar", "1 包"; null → the app shows a generic "1 serving". */
    servingLabel: z.string().trim().min(1).max(40).nullable().default(null),
    servingGrams: gramsPerServing,
    kcal: z.number().min(0).max(5000),
    proteinG: macroGrams,
    carbsG: macroGrams,
    fatG: macroGrams,
  })
  .refine((f) => f.proteinG + f.carbsG + f.fatG <= f.servingGrams, {
    message: 'macros_exceed_serving',
    path: ['servingGrams'],
  });
export type CustomFoodInput = z.infer<typeof customFoodInputSchema>;

const foodId = z.string().min(1).max(64);
/** `portionId: null` → `quantity` is grams; otherwise grams = portion grams × quantity. */
const portionId = z.string().min(1).max(64).nullable();
const quantity = z.number().gt(0).max(MAX_ENTRY_GRAMS);

export const diaryEntryInputSchema = z.object({
  date: isoDateSchema,
  meal: mealSchema,
  foodId,
  portionId,
  quantity,
});
export type DiaryEntryInput = z.infer<typeof diaryEntryInputSchema>;

/** At most this many foods are logged in one request (a recognised photo has up to 15). */
export const MAX_BATCH_ITEMS = 20;

/** POST /api/diary/entries/batch: several foods into one meal, all or none. */
export const diaryBatchInputSchema = z.object({
  date: isoDateSchema,
  meal: mealSchema,
  items: z.array(z.object({ foodId, portionId, quantity })).min(1).max(MAX_BATCH_ITEMS),
});
export type DiaryBatchInput = z.infer<typeof diaryBatchInputSchema>;

/** Change the meal and/or the amount. The amount is `portionId` + `quantity`, always together. */
export const diaryEntryPatchSchema = z
  .object({
    meal: mealSchema.optional(),
    portionId: portionId.optional(),
    quantity: quantity.optional(),
  })
  .refine((p) => (p.portionId === undefined) === (p.quantity === undefined), {
    message: 'portion_and_quantity_together',
    path: ['quantity'],
  })
  .refine((p) => p.meal !== undefined || p.quantity !== undefined, {
    message: 'nothing_to_update',
    path: ['_root'],
  });
export type DiaryEntryPatch = z.infer<typeof diaryEntryPatchSchema>;

/** POST /api/diary/quick: a nutrient-only entry (no food). Unknown macros stay null, never 0. */
export const quickAddInputSchema = z.object({
  date: isoDateSchema,
  meal: mealSchema,
  /** Empty → the app shows "快速添加". */
  name: z.string().trim().max(80).default(''),
  kcal: z.number().min(0).max(5000),
  proteinG: macroGrams.nullable().default(null),
  carbsG: macroGrams.nullable().default(null),
  fatG: macroGrams.nullable().default(null),
});
export type QuickAddInput = z.infer<typeof quickAddInputSchema>;

/** POST /api/diary/copy: copy a day (or one meal of it) to another day, same meal. */
export const diaryCopyInputSchema = z.object({
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  meal: mealSchema.optional(),
});
export type DiaryCopyInput = z.infer<typeof diaryCopyInputSchema>;

/** POST /api/meal-templates: save one meal of a day as a "我的餐". */
export const mealTemplateInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  date: isoDateSchema,
  meal: mealSchema,
});
export type MealTemplateInput = z.infer<typeof mealTemplateInputSchema>;

/** POST /api/meal-templates/:id/apply: add a "我的餐" to a day and meal. */
export const mealTemplateApplySchema = z.object({ date: isoDateSchema, meal: mealSchema });
export type MealTemplateApply = z.infer<typeof mealTemplateApplySchema>;
