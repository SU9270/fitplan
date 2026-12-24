import type { Meal } from '@fitplan/core';
import { z } from 'zod';
import type { FoodOption } from '../foods/food-options.ts';
import { namesAvoided, type Restrictions } from './food-rules.ts';

/** Pages an answer can lead to; the app has a route for each. */
export const PAGES = ['today', 'search', 'library', 'me'] as const;
export type AssistantPage = (typeof PAGES)[number];
/** Also in @fitplan/core, which Node scripts cannot import. */
const MEAL_NAMES = ['breakfast', 'lunch', 'dinner', 'snack'] as const satisfies readonly Meal[];

export interface MealIdea {
  /** Null = show the names of the foods instead. */
  title: string | null;
  foodIds: string[];
  /** The meal of today it can be added to; null = the question was not about today. */
  meal: Meal | null;
}

export interface AssistantAnswer {
  /** Empty only together with meals or foods. */
  text: string;
  sets: MealIdea[];
  /** Foods the user asked about, to be shown with their calories. */
  foodIds: string[];
  page: AssistantPage | null;
}

export type AnswerLocale = 'zh' | 'en';

export interface AnswerRules {
  /** The foods this user was offered. */
  options: readonly FoodOption[];
  restrictions: Restrictions;
  locale: AnswerLocale;
}

const MAX_TEXT_LENGTH = 600;
const MAX_TITLE_LENGTH: Record<AnswerLocale, number> = { zh: 20, en: 40 };
const MAX_SETS = 2;
const MAX_SET_FOODS = 8;
const MAX_FOODS = 5;

/** One odd field must not cost the whole answer, which was paid for. */
const codes = z.array(z.unknown()).catch([]);
const answerSchema = z.object({
  text: z.string().catch(''),
  sets: z
    .array(z.object({ title: z.string().nullable().catch(null), codes, meal: z.enum(MEAL_NAMES).nullable().catch(null) }).nullable().catch(null))
    .catch([]),
  foods: codes,
  page: z.enum(PAGES).nullable().catch(null),
});

const DIGITS = String.raw`\d(?:[\d.,]*\d)?`;
const CHINESE_NUMERALS = '[零一二两三四五六七八九十百千万半几]+';
const ENGLISH_NUMERALS = String.raw`\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|half|few|several|couple|dozen)`;
const MORE_OR_LESS = '(?:多|来|余|几)?';
const UNITS_ZH = '(?:千卡|大卡|卡路里|千焦|毫克|千克|克|盎司)';
const UNITS_EN = String.raw`(?:k?cals?|(?:kilo)?calories?|kj|mg|milligrams?|g|grams?|oz|ounces?)\b`;
const NUTRIENTS = '(?:热量|卡路里|蛋白质|碳水|脂肪|calories|protein|carbs|fat)';
const LINKING_WORDS = String.raw`(?:是|约|大约|大概|差不多|在|为|有|一共|共|:|：|is|are|about|around|roughly|of|\s)+`;

/** Nutrition numbers come from the food database only, so the model may not write any. */
const AMOUNTS = [
  new RegExp(String.raw`${DIGITS}[\s-]*${MORE_OR_LESS}\s*(?:${UNITS_ZH}|卡(?!片|路)|${UNITS_EN})`, 'i'),
  new RegExp(String.raw`${CHINESE_NUMERALS}${MORE_OR_LESS}\s*${UNITS_ZH}`),
  // "两百卡", but not "点千卡" or "两张卡片".
  new RegExp(String.raw`[一二两三四五六七八九十百半几][百千万十]*${MORE_OR_LESS}\s*卡(?!片|路)`),
  new RegExp(String.raw`${ENGLISH_NUMERALS}(?:[\s-]+(?:a|and|of|or|to|${ENGLISH_NUMERALS}))*[\s-]+${UNITS_EN}`, 'i'),
  new RegExp(String.raw`${NUTRIENTS}${LINKING_WORDS}\d`, 'i'),
  // "热量控制在 1500 左右", "calories under 1500", "300 的热量".
  new RegExp(String.raw`${NUTRIENTS}[^\d，。；！？,;!?\n]{0,16}\d{2}`, 'i'),
  new RegExp(String.raw`\d{2}\s*的?\s*${NUTRIENTS}`, 'i'),
];
export const hasAmount = (text: string) => AMOUNTS.some((amount) => amount.test(text));

/** Advice to see a professional must survive, also when the model put a number into the same sentence. */
const PROFESSIONAL = /医生|营养师|doctor|dietitian/i;
const SEE_A_PROFESSIONAL: Record<AnswerLocale, string> = {
  zh: '这个问题要请医生或注册营养师来回答。',
  en: 'This is a question for a doctor or a registered dietitian.',
};

/** Each sentence with its end mark. A full stop after a digit may be "1.5" or "1. Open Today". */
const sentencesOf = (text: string) => text.split(/(?<=[。！？!?\n])|(?<=[^\d.]\.)(?=\s)/);

function cleanText(raw: string, locale: AnswerLocale, withFoods: boolean): string {
  const sentences = sentencesOf(raw.replace(/\*\*|`/g, ''));
  const kept = sentences.filter((sentence) => !hasAmount(sentence)).join('').trim();
  // An answer with foods is about food, where a sentence like this only says "I am not a dietitian".
  const lost = !withFoods && sentences.some((sentence) => PROFESSIONAL.test(sentence)) && !PROFESSIONAL.test(kept);
  const text = lost ? [SEE_A_PROFESSIONAL[locale], kept].join(locale === 'en' ? ' ' : '').trim() : kept;
  if (text.length <= MAX_TEXT_LENGTH) return text;
  let short = '';
  for (const sentence of sentencesOf(text)) {
    if (short.length + sentence.length > MAX_TEXT_LENGTH) break;
    short += sentence;
  }
  return short.trim() || text.slice(0, MAX_TEXT_LENGTH);
}

function cleanTitle(raw: string | null, { restrictions, locale }: AnswerRules): string | null {
  const title = (raw ?? '').trim();
  if (title === '' || title.length > MAX_TITLE_LENGTH[locale]) return null;
  return hasAmount(title) || namesAvoided(title, restrictions) ? null : title;
}

/** Never trusts the model: only foods it was offered, no nutrition numbers, bounded lengths. Null = nothing left. */
export function cleanAnswer(raw: unknown, rules: AnswerRules): AssistantAnswer | null {
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return null;
  const idOf = new Map(rules.options.map((option) => [option.code, option.id]));
  const foodIds = (list: readonly unknown[], max: number) => {
    const ids = list.flatMap((code) => (typeof code === 'number' || typeof code === 'string' ? (idOf.get(Number(code)) ?? []) : []));
    return [...new Set(ids)].slice(0, max);
  };
  const { data } = parsed;
  const sets = data.sets
    .flatMap((set) => (set ? [{ title: cleanTitle(set.title, rules), foodIds: foodIds(set.codes, MAX_SET_FOODS), meal: set.meal }] : []))
    .filter((set) => set.foodIds.length > 0)
    .slice(0, MAX_SETS);
  const foods = foodIds(data.foods, MAX_FOODS);
  const answer: AssistantAnswer = {
    text: cleanText(data.text, rules.locale, sets.length + foods.length > 0),
    sets,
    foodIds: foods,
    page: data.page,
  };
  return answer.text === '' && answer.sets.length === 0 && answer.foodIds.length === 0 ? null : answer;
}
