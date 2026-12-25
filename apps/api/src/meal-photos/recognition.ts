import * as z from 'zod';
import type { FoodOption } from '../foods/food-options.ts';

/**
 * What the model returns. Structured outputs cannot enforce lengths, so those are checked in
 * `cleanRecognition`. There is deliberately no field for amounts, which the user fills in, or for
 * calories and nutrients, which come from the food database.
 */
export const recognitionSchema = z.object({
  items: z.array(
    z.object({
      code: z.number().nullable().describe('Code from the food list, or null when the food is not in the list'),
      name: z.string().describe('Short Chinese name of the food'),
    }),
  ),
});

export interface RecognizedItem {
  /** Null = not in our food list. */
  foodId: string | null;
  name: string;
}

const MAX_ITEMS = 15;
const MAX_NAME_LENGTH = 40;

/** Never trusts the model: unknown codes become "not in the list", names and their number are bounded. */
export function cleanRecognition(raw: z.infer<typeof recognitionSchema>, options: readonly FoodOption[]): RecognizedItem[] {
  const byCode = new Map(options.map((option) => [option.code, option]));
  const found = new Map<string, RecognizedItem>();
  for (const { code, name } of raw.items) {
    const option = code === null ? undefined : byCode.get(code);
    const shownName = option?.nameZh ?? name.trim().slice(0, MAX_NAME_LENGTH);
    if (shownName === '') continue;
    const key = option ? `id:${option.id}` : `name:${shownName}`;
    if (!found.has(key)) found.set(key, { foodId: option?.id ?? null, name: shownName });
  }
  return [...found.values()].slice(0, MAX_ITEMS);
}
