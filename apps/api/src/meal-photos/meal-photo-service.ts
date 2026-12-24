import Anthropic from '@anthropic-ai/sdk';
import { MEAL_PHOTOS_PER_DAY, PHOTO_CONSENT_VERSION, type PhotoConsentInput } from '@fitplan/validators';
import { and, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { foods, mealPhotoUsage, photoConsents } from '../db/schema';
import type { Env } from '../env';
import { toSummary, type FoodSummary } from '../foods/food-service';
import { loadAmounts, type FoodPortionView, type UsualAmount } from '../foods/usual-amount';
import { DEEPSEEK } from './deepseek';
import { foodOptions, type FoodOption } from './food-options';
import type { RecognizedItem } from './recognition';
import { recognizeMeal, type Recognition } from './recognize';

// See docs/superpowers/specs/2026-12-23-photo-logging-design.md, sections 5 to 7.

export async function recordPhotoConsent(db: Db, userId: string, input: PhotoConsentInput, now = new Date()): Promise<void> {
  await db.insert(photoConsents).values({ id: crypto.randomUUID(), userId, ...input, createdAt: now.toISOString() });
}

/** The latest decision counts, and only for the current text (it names who gets the photo). */
export async function hasPhotoConsent(db: Db, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ granted: photoConsents.granted, version: photoConsents.version })
    .from(photoConsents)
    .where(eq(photoConsents.userId, userId))
    .orderBy(desc(photoConsents.createdAt), desc(sql`rowid`))
    .limit(1);
  return row?.granted === true && row.version === PHOTO_CONSENT_VERSION;
}

const utcDay = (now: Date) => now.toISOString().slice(0, 10);

export async function remainingPhotos(db: Db, userId: string, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ count: mealPhotoUsage.count })
    .from(mealPhotoUsage)
    .where(and(eq(mealPhotoUsage.userId, userId), eq(mealPhotoUsage.day, utcDay(now))));
  return Math.max(0, MEAL_PHOTOS_PER_DAY - (row?.count ?? 0));
}

/**
 * Takes one of today's photos, before the model is asked: failed requests cost money too. One
 * statement, so requests at the same moment cannot pass the limit together. False = none left.
 */
export async function takePhotoUse(db: Db, userId: string, now = new Date()): Promise<boolean> {
  const taken = await db
    .insert(mealPhotoUsage)
    .values({ userId, day: utcDay(now), count: 1 })
    .onConflictDoUpdate({
      target: [mealPhotoUsage.userId, mealPhotoUsage.day],
      set: { count: sql`${mealPhotoUsage.count} + 1` },
      setWhere: sql`${mealPhotoUsage.count} < ${MEAL_PHOTOS_PER_DAY}`,
    })
    .returning({ count: mealPhotoUsage.count });
  return taken.length > 0;
}

/** The shared foods the model may choose from; `photo:eval` reads the same ones. Users' own foods stay here. */
export async function loadFoodOptions(db: Db): Promise<FoodOption[]> {
  const rows = await db
    .select({ id: foods.id, nameZh: foods.nameZh, category: foods.category })
    .from(foods)
    .where(and(ne(foods.source, 'custom'), isNotNull(foods.nameZh), isNotNull(foods.kcal)));
  return foodOptions(rows.flatMap(({ nameZh, ...row }) => (nameZh === null ? [] : [{ ...row, nameZh }])));
}

/** Null when the request itself failed. Logs numbers only: no photo, food names or text of the model. */
export async function askDeepSeek(
  apiKey: string,
  env: Pick<Env, 'MEAL_PHOTO_MODEL'>,
  jpegBase64: string,
  options: readonly FoodOption[],
): Promise<Recognition | null> {
  const model = env.MEAL_PHOTO_MODEL;
  const startedAt = Date.now();
  // No retries: each request may cost money, and the daily limit counts one per photo.
  const client = new Anthropic({ apiKey, baseURL: DEEPSEEK.baseURL, maxRetries: 0 });
  try {
    const { effort, structuredOutputs } = DEEPSEEK;
    const recognition = await recognizeMeal(client, { model, jpegBase64, options, effort, structuredOutputs });
    const result = recognition.kind === 'ok' ? `${recognition.items.length} foods` : recognition.reason;
    console.log('[meal-photos]', { model, ms: Date.now() - startedAt, result, ...recognition.usage });
    return recognition;
  } catch (error) {
    // The message of an API error may repeat what was sent.
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error('[meal-photos]', { model, ms: Date.now() - startedAt, result: 'request failed', status });
    return null;
  }
}

/** A food as the review page needs it: what it contains, and the amount to start from. */
export interface ReviewFood extends FoodSummary {
  portions: FoodPortionView[];
  usual: UsualAmount;
}

export interface MealPhotoItem {
  name: string;
  /** Null = not in the food library; the user picks a replacement or drops it. */
  food: ReviewFood | null;
}

export async function withFoods(db: Db, userId: string, items: readonly RecognizedItem[]): Promise<MealPhotoItem[]> {
  const ids = items.flatMap((item) => item.foodId ?? []);
  if (ids.length === 0) return items.map(({ name }) => ({ name, food: null }));
  const [rows, amountsOf] = await Promise.all([
    db.select().from(foods).where(inArray(foods.id, ids)),
    loadAmounts(db, userId, ids),
  ]);
  return items.map(({ name, foodId }) => {
    const row = rows.find((r) => r.id === foodId);
    return { name, food: row ? { ...toSummary(row), ...amountsOf(row.id) } : null };
  });
}
