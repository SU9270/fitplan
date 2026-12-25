import { DAY_FEEDBACK_AFTER_MEAL, gapLevels, isSafeMode, MIN_AGE, type Meal } from '@fitplan/core';
import {
  ASSISTANT_CONSENT_VERSION,
  ASSISTANT_MESSAGES_PER_DAY,
  type AssistantConsentInput,
  type AssistantMessagesInput,
  type FoodRestrictions,
} from '@fitplan/validators';
import { eq } from 'drizzle-orm';
import { askDeepSeek } from '../ai/ask-deepseek';
import { hasConsent, recordConsent } from '../ai/consent-log';
import { remainingUses, takeUse } from '../ai/daily-use';
import { DEEPSEEK } from '../ai/deepseek';
import type { Db } from '../db/client';
import { assistantConsents, assistantUsage, foodRestrictions } from '../db/schema';
import { getDiaryDay } from '../diary/diary-service';
import type { Env } from '../env';
import { loadListedFoods } from '../foods/listed-foods';
import { loadReviewFoods, type ReviewFood } from '../foods/review-food';
import { getProfile } from '../profile-service';
import type { AssistantAnswer, AssistantPage } from './answer';
import { askAssistant, type AssistantReply } from './ask';
import { assistantFood } from './food-rules';
import type { Situation } from './prompt';

// See docs/superpowers/specs/2026-12-24-diet-assistant-design.md, sections 5 to 9.

export const hasAssistantConsent = (db: Db, userId: string) => hasConsent(db, assistantConsents, userId, ASSISTANT_CONSENT_VERSION);
export const remainingQuestions = (db: Db, userId: string) => remainingUses(db, assistantUsage, userId, ASSISTANT_MESSAGES_PER_DAY);
export const takeQuestion = (db: Db, userId: string) => takeUse(db, assistantUsage, userId, ASSISTANT_MESSAGES_PER_DAY);

/** Withdrawing also deletes the allergies and avoided foods: they were saved with this consent. */
export async function recordAssistantConsent(db: Db, userId: string, input: AssistantConsentInput): Promise<void> {
  // First the consent: should the second step fail, the assistant is off all the same.
  await recordConsent(db, assistantConsents, userId, input);
  if (!input.granted) await db.delete(foodRestrictions).where(eq(foodRestrictions.userId, userId));
}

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

/**
 * Users who said they had an eating disorder or follow a doctor's diet get the written help only,
 * because no rule can promise what the model says; so do minors, and users without answers.
 */
export async function isHelpOnly(db: Db, userId: string): Promise<boolean> {
  const { profile } = await getProfile(db, userId);
  return profile === null || profile.age < MIN_AGE || isSafeMode(profile.healthFlags);
}

/** Users name their own foods and quick entries: long or many names must not crowd out the rest. */
const MAX_NAME_LENGTH = 40;
const MAX_NAMES_PER_MEAL = 15;

async function loadSituation(
  db: Db,
  userId: string,
  { date, meal }: Pick<AssistantMessagesInput, 'date' | 'meal'>,
  restrictions: FoodRestrictions,
): Promise<Situation> {
  const [{ profile }, day] = await Promise.all([getProfile(db, userId), getDiaryDay(db, userId, date, meal)]);
  const namesIn = (name: Meal) => {
    const names = day.entries.filter((entry) => entry.meal === name).map((entry) => (entry.nameZh ?? entry.name).slice(0, MAX_NAME_LENGTH));
    return [...new Set(names)].slice(0, MAX_NAMES_PER_MEAL);
  };
  // Earlier the day is not over, and "short of protein" would say nothing.
  const lateEnough = meal === DAY_FEEDBACK_AFTER_MEAL || day.entries.some((entry) => entry.meal === DAY_FEEDBACK_AFTER_MEAL);
  return {
    goal: profile?.goal ?? 'lose',
    restrictions,
    meal,
    eaten: { breakfast: namesIn('breakfast'), lunch: namesIn('lunch'), dinner: namesIn('dinner'), snack: namesIn('snack') },
    hasVegetables: day.entries.some((entry) => entry.slot === 'vegetable'),
    levels: day.target && lateEnough ? gapLevels(day.target, day.totals) : null,
  };
}

/** Null when the request itself failed. */
export async function askForUser(
  apiKey: string,
  env: Pick<Env, 'ASSISTANT_MODEL'>,
  db: Db,
  userId: string,
  input: AssistantMessagesInput,
  restrictions: FoodRestrictions,
): Promise<AssistantReply | null> {
  const model = env.ASSISTANT_MODEL;
  const [situation, listed] = await Promise.all([loadSituation(db, userId, input, restrictions), loadListedFoods(db)]);
  const { date, locale, messages } = input;
  return askDeepSeek(
    '[assistant]',
    apiKey,
    model,
    (client) => askAssistant(client, { model, effort: DEEPSEEK.effort, foods: listed.map(assistantFood), situation, date, locale, messages }),
    (reply) => (reply.kind === 'ok' ? 'answered' : reply.reason),
  );
}

export interface AssistantAnswerView {
  /** Empty only together with meals or foods. */
  text: string;
  sets: { title: string | null; foods: ReviewFood[]; meal: Meal | null }[];
  foods: ReviewFood[];
  page: AssistantPage | null;
}

export async function withAnswerFoods(db: Db, userId: string, { text, sets, foodIds, page }: AssistantAnswer): Promise<AssistantAnswerView> {
  const foodOf = await loadReviewFoods(db, userId, [...sets.flatMap((set) => set.foodIds), ...foodIds]);
  const foods = (ids: readonly string[]) => ids.flatMap((id) => foodOf.get(id) ?? []);
  return { text, sets: sets.map((set) => ({ title: set.title, foods: foods(set.foodIds), meal: set.meal })), foods: foods(foodIds), page };
}
