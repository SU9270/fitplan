import { MEAL_PHOTOS_PER_DAY, PHOTO_CONSENT_VERSION, type PhotoConsentInput } from '@fitplan/validators';
import { askDeepSeek } from '../ai/ask-deepseek';
import { hasConsent, recordConsent } from '../ai/consent-log';
import { remainingUses, takeUse } from '../ai/daily-use';
import { DEEPSEEK } from '../ai/deepseek';
import type { Db } from '../db/client';
import { mealPhotoUsage, photoConsents } from '../db/schema';
import type { Env } from '../env';
import { foodOptions, type FoodOption } from '../foods/food-options';
import { loadListedFoods } from '../foods/listed-foods';
import { loadReviewFoods, type ReviewFood } from '../foods/review-food';
import type { RecognizedItem } from './recognition';
import { recognizeMeal, type Recognition } from './recognize';

// See docs/superpowers/specs/2026-12-23-photo-logging-design.md, sections 5 to 7.

export const recordPhotoConsent = (db: Db, userId: string, input: PhotoConsentInput) => recordConsent(db, photoConsents, userId, input);
export const hasPhotoConsent = (db: Db, userId: string) => hasConsent(db, photoConsents, userId, PHOTO_CONSENT_VERSION);
export const remainingPhotos = (db: Db, userId: string) => remainingUses(db, mealPhotoUsage, userId, MEAL_PHOTOS_PER_DAY);
export const takePhotoUse = (db: Db, userId: string) => takeUse(db, mealPhotoUsage, userId, MEAL_PHOTOS_PER_DAY);

/** The shared foods the model may choose from; `photo:eval` reads the same ones. */
export const loadFoodOptions = async (db: Db): Promise<FoodOption[]> => foodOptions(await loadListedFoods(db));

/** Null when the request itself failed. */
export function recognizePhoto(
  apiKey: string,
  env: Pick<Env, 'MEAL_PHOTO_MODEL'>,
  jpegBase64: string,
  options: readonly FoodOption[],
): Promise<Recognition | null> {
  const model = env.MEAL_PHOTO_MODEL;
  const { effort, structuredOutputs } = DEEPSEEK;
  return askDeepSeek(
    '[meal-photos]',
    apiKey,
    model,
    (client) => recognizeMeal(client, { model, jpegBase64, options, effort, structuredOutputs }),
    (recognition) => (recognition.kind === 'ok' ? `${recognition.items.length} foods` : recognition.reason),
  );
}

export interface MealPhotoItem {
  name: string;
  /** Null = not in the food library; the user picks a replacement or drops it. */
  food: ReviewFood | null;
}

export async function withFoods(db: Db, userId: string, items: readonly RecognizedItem[]): Promise<MealPhotoItem[]> {
  const foodOf = await loadReviewFoods(db, userId, items.flatMap((item) => item.foodId ?? []));
  return items.map(({ name, foodId }) => ({ name, food: (foodId && foodOf.get(foodId)) || null }));
}
