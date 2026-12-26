import {
  DAY_FEEDBACK_AFTER_MEAL,
  MEALS,
  NUTRIENT_BASIS_G,
  currentStreak,
  dayGap,
  plateSlot,
  scaleNutrients,
  suggestDayAdjustments,
  sumNutrients,
  type DayGap,
  type DayPlateEntry,
  type MacroTargets,
  type NutrientKey,
  type Nutrients,
  type PlateSlot,
  type Suggestion,
  type SuggestionCandidate,
} from '@fitplan/core';
import {
  MAX_ENTRY_GRAMS,
  isDateWithinLogWindow,
  type DiaryBatchInput,
  type DiaryCopyInput,
  type DiaryEntryInput,
  type DiaryEntryPatch,
  type Meal,
  type QuickAddInput,
} from '@fitplan/validators';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { assistantFood, splitFoods, type AssistantFood } from '../assistant/food-rules';
import { getRestrictions } from '../assistant/restrictions';
import type { Db } from '../db/client';
import { insertChunks } from '../db/insert-chunks';
import { diaryEntries, foodPortions, foods } from '../db/schema';
import { findVisibleFood, summaryColumns, visibleTo } from '../foods/food-service';
import { getLatestTargets } from '../profile-service';

export interface DiaryEntryView {
  id: string;
  date: string;
  meal: Meal;
  /** Null once a custom food was deleted; the entry keeps its own copy of the name and values. */
  foodId: string | null;
  name: string;
  nameZh: string | null;
  portionId: string | null;
  portionLabel: string | null;
  quantity: number;
  grams: number;
  /** What was eaten (scaled to `grams`), unrounded; null = unknown. */
  nutrients: Nutrients;
  /** The plate cell (from the category and per-100 g snapshot). */
  slot: PlateSlot;
  /** A nutrient-only "快速添加" entry: no amount to show or change. */
  quick: boolean;
}

/** A suggestion with what the app needs to show it. `change` is unrounded. */
export type SuggestionView = Suggestion & {
  name: string;
  nameZh: string | null;
  /** Null for an adjustment of an entry logged in grams. */
  portionLabel: string | null;
};

export interface MealView {
  meal: Meal;
  /** Rounded meal totals. */
  totals: MacroTargets;
}

/** The whole day against the daily target, with what could be done about it. */
export interface DayFeedback {
  gap: DayGap;
  /** Whether any meal of the day has a vegetable. */
  hasVegetables: boolean;
  /** The meal the suggestions go to. */
  meal: Meal;
  /** Up to three, see `suggestDayAdjustments`. */
  suggestions: SuggestionView[];
}

export interface DiaryDay {
  date: string;
  entries: DiaryEntryView[];
  /** Rounded day totals; unknown values count as 0 and are listed in `unknown`. */
  totals: MacroTargets;
  unknown: NutrientKey[];
  /** The latest goal's daily targets (not necessarily the one in effect on `date`). */
  target: MacroTargets | null;
  /** Breakfast, lunch, dinner, snack. */
  meals: MealView[];
  /** Null without a target, and until dinner has an entry (see DAY_FEEDBACK_AFTER_MEAL). */
  feedback: DayFeedback | null;
}

/** Field-level problems the schema cannot see (they need the clock or the database). */
export type EntryProblem =
  | { kind: 'not_found' }
  | { kind: 'invalid'; fields: Record<string, string> };

export type EntryResult = { kind: 'ok'; entry: DiaryEntryView } | EntryProblem;

export interface DiaryStats {
  /** Days with at least one entry, up to `today`. */
  loggedDays: number;
  /** See `currentStreak` in @fitplan/core. */
  currentStreak: number;
  /** Entries up to `today`. */
  totalEntries: number;
}

type EntryRow = typeof diaryEntries.$inferSelect;

function per100gOf(row: EntryRow): Nutrients {
  return { kcal: row.kcal, proteinG: row.proteinG, carbsG: row.carbsG, fatG: row.fatG };
}

function toView(row: EntryRow): DiaryEntryView {
  return {
    id: row.id,
    date: row.date,
    meal: row.meal,
    foodId: row.foodId,
    name: row.foodName,
    nameZh: row.foodNameZh,
    portionId: row.portionId,
    portionLabel: row.portionLabel,
    quantity: row.quantity,
    grams: row.grams,
    nutrients: scaleNutrients(per100gOf(row), row.grams),
    slot: plateSlot({ category: row.foodCategory, per100g: per100gOf(row) }),
    quick: row.isQuick,
  };
}

type Candidate = SuggestionCandidate & { name: string; nameZh: string | null; portionLabel: string | null; labels: AssistantFood };

/** Foods curated as suggestions (`suggest_portion` in data/usda-zh.csv and data/cn-foods.csv), with that portion. */
async function suggestionCandidates(db: Db): Promise<Candidate[]> {
  const rows = await db
    .select({ food: { ...summaryColumns, aliases: foods.aliases, contains: foods.contains }, portion: { id: foodPortions.id, grams: foodPortions.grams, label: foodPortions.label } })
    .from(foods)
    .innerJoin(foodPortions, eq(foodPortions.id, foods.suggestPortionId))
    .where(isNotNull(foods.suggestPortionId));
  return rows.map(({ food, portion }) => {
    const per100g = { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG };
    return {
      foodId: food.id,
      category: food.category,
      slot: plateSlot({ category: food.category, per100g }),
      per100g,
      portion: { id: portion.id, grams: portion.grams },
      name: food.name,
      nameZh: food.nameZh,
      portionLabel: portion.label,
      labels: assistantFood({ ...food, nameZh: food.nameZh ?? food.name }),
    };
  });
}

/** The foods logged in a meal, under the id of their entry, with what the allergy rules look at. */
async function loggedFoods(db: Db, userId: string, date: string, meal: Meal): Promise<AssistantFood[]> {
  const rows = await db
    .select({
      id: diaryEntries.id,
      nameZh: sql<string>`coalesce(${diaryEntries.foodNameZh}, ${diaryEntries.foodName})`,
      category: diaryEntries.foodCategory,
      aliases: foods.aliases,
      contains: foods.contains,
    })
    .from(diaryEntries)
    .leftJoin(foods, eq(foods.id, diaryEntries.foodId))
    .where(and(eq(diaryEntries.userId, userId), eq(diaryEntries.date, date), eq(diaryEntries.meal, meal)));
  return rows.map(assistantFood);
}

/**
 * Ids of the candidates and of the meal's entries that this user is allergic to or avoids, by the
 * assistant's rules. Empty for users who never told it.
 */
async function avoidedIds(db: Db, userId: string, date: string, meal: Meal, candidates: readonly Candidate[]): Promise<Set<string>> {
  const restrictions = await getRestrictions(db, userId);
  if (restrictions === null) return new Set();
  const logged = await loggedFoods(db, userId, date, meal);
  return new Set(splitFoods([...candidates.map((c) => c.labels), ...logged], restrictions).removed.map((food) => food.id));
}

function describe(suggestion: Suggestion, candidates: readonly Candidate[], rows: readonly EntryRow[]): SuggestionView | null {
  if (suggestion.kind === 'add') {
    const c = candidates.find((x) => x.foodId === suggestion.foodId);
    return c ? { ...suggestion, name: c.name, nameZh: c.nameZh, portionLabel: c.portionLabel } : null;
  }
  const row = rows.find((r) => r.id === suggestion.entryId);
  return row ? { ...suggestion, name: row.foodName, nameZh: row.foodNameZh, portionLabel: row.portionLabel } : null;
}

function mealViews(entries: readonly DiaryEntryView[]): MealView[] {
  return MEALS.map((meal) => ({
    meal,
    totals: sumNutrients(entries.filter((e) => e.meal === meal).map((e) => e.nutrients)).totals,
  }));
}

/**
 * `suggestFor`: the meal the day's suggestions go to (the app sends the meal of the current
 * time); dinner by default, the meal the feedback waits for.
 */
export async function getDiaryDay(
  db: Db,
  userId: string,
  date: string,
  suggestFor: Meal = DAY_FEEDBACK_AFTER_MEAL,
): Promise<DiaryDay> {
  const [rows, target] = await Promise.all([
    db
      .select()
      .from(diaryEntries)
      .where(and(eq(diaryEntries.userId, userId), eq(diaryEntries.date, date)))
      .orderBy(asc(diaryEntries.createdAt), asc(sql`rowid`)),
    getLatestTargets(db, userId),
  ]);
  const entries = rows.map(toView);
  const { totals, unknown } = sumNutrients(entries.map((e) => e.nutrients));
  const day = { date, entries, totals, unknown, target, meals: mealViews(entries) };
  if (!target || !rows.some((r) => r.meal === DAY_FEEDBACK_AFTER_MEAL)) return { ...day, feedback: null };

  const candidates = await suggestionCandidates(db);
  const avoided = await avoidedIds(db, userId, date, suggestFor, candidates);
  const plate: DayPlateEntry[] = rows.map((r) => ({
    id: r.id,
    meal: r.meal,
    foodId: r.foodId,
    slot: plateSlot({ category: r.foodCategory, per100g: per100gOf(r) }),
    per100g: per100gOf(r),
    grams: r.grams,
    quantity: r.quantity,
    portionId: r.portionId,
    avoided: avoided.has(r.id),
  }));
  const allowed = candidates.filter((c) => !avoided.has(c.foodId));
  const suggestions = suggestDayAdjustments({ meal: suggestFor, target, entries: plate, candidates: allowed })
    .map((s) => describe(s, candidates, rows))
    .filter((s): s is SuggestionView => s !== null);
  return {
    ...day,
    feedback: {
      gap: dayGap(target, totals),
      hasVegetables: plate.some((e) => e.slot === 'vegetable'),
      meal: suggestFor,
      suggestions,
    },
  };
}

/** Totals for the profile page. `today` is the user's local date; later dates are ignored. */
export async function getDiaryStats(db: Db, userId: string, today: string): Promise<DiaryStats> {
  const upToToday = and(eq(diaryEntries.userId, userId), lte(diaryEntries.date, today));
  const [days, [entries]] = await db.batch([
    db.selectDistinct({ date: diaryEntries.date }).from(diaryEntries).where(upToToday),
    db.select({ n: count() }).from(diaryEntries).where(upToToday),
  ]);
  const dates = days.map((d) => d.date);
  return { loggedDays: dates.length, currentStreak: currentStreak(dates, today), totalEntries: entries?.n ?? 0 };
}

type Amount = { portionId: string | null; quantity: number };
type ResolvedAmount = { portionId: string | null; portionLabel: string | null; quantity: number; grams: number };
type PortionRow = typeof foodPortions.$inferSelect;
type AmountResult = { kind: 'ok'; amount: ResolvedAmount } | { kind: 'invalid'; fields: Record<string, string> };

/** The amount as logged. `portion`: the row `amount.portionId` points at, when the food has it. */
function amountWith(portion: PortionRow | undefined, amount: Amount): AmountResult {
  if (amount.portionId === null) {
    return { kind: 'ok', amount: { portionId: null, portionLabel: null, quantity: amount.quantity, grams: amount.quantity } };
  }
  if (!portion) return { kind: 'invalid', fields: { portionId: 'not_found' } };
  const grams = portion.grams * amount.quantity;
  if (grams > MAX_ENTRY_GRAMS) return { kind: 'invalid', fields: { quantity: 'too_big' } };
  return {
    kind: 'ok',
    amount: { portionId: portion.id, portionLabel: portion.label, quantity: amount.quantity, grams },
  };
}

/** grams = portion grams × quantity, or quantity itself when there is no portion. */
async function resolveAmount(
  db: Db,
  foodId: string | null,
  amount: Amount,
): Promise<AmountResult> {
  const [portion] =
    foodId === null || amount.portionId === null
      ? []
      : await db
          .select()
          .from(foodPortions)
          .where(and(eq(foodPortions.id, amount.portionId), eq(foodPortions.foodId, foodId)))
          .limit(1);
  return amountWith(portion, amount);
}

export async function addDiaryEntry(db: Db, userId: string, input: DiaryEntryInput, now = new Date()): Promise<EntryResult> {
  if (!isDateWithinLogWindow(input.date, now)) return { kind: 'invalid', fields: { date: 'date_in_future' } };
  const [food, resolved] = await Promise.all([
    findVisibleFood(db, userId, input.foodId),
    resolveAmount(db, input.foodId, input),
  ]);
  if (!food) return { kind: 'not_found' };
  if (resolved.kind !== 'ok') return resolved;

  const nowIso = now.toISOString();
  const [row] = await db
    .insert(diaryEntries)
    .values({
      id: crypto.randomUUID(),
      userId,
      date: input.date,
      meal: input.meal,
      foodId: food.id,
      foodName: food.name,
      foodNameZh: food.nameZh,
      foodCategory: food.category,
      ...resolved.amount,
      kcal: food.kcal,
      proteinG: food.proteinG,
      carbsG: food.carbsG,
      fatG: food.fatG,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();
  if (!row) throw new Error('diary entry insert returned no row');
  return { kind: 'ok', entry: toView(row) };
}

const ownEntry = (userId: string, id: string) => and(eq(diaryEntries.id, id), eq(diaryEntries.userId, userId));

/** Changes the meal and/or amount. The nutrient snapshot stays as logged; only grams change. */
export async function updateDiaryEntry(
  db: Db,
  userId: string,
  id: string,
  patch: DiaryEntryPatch,
  now = new Date(),
): Promise<EntryResult> {
  const [entry] = await db.select().from(diaryEntries).where(ownEntry(userId, id)).limit(1);
  if (!entry) return { kind: 'not_found' };

  let amount: ResolvedAmount | null = null;
  if (patch.quantity !== undefined && entry.isQuick) {
    return { kind: 'invalid', fields: { quantity: 'quick_entry' } };
  }
  if (patch.quantity !== undefined && patch.portionId !== undefined) {
    const resolved = await resolveAmount(db, entry.foodId, { portionId: patch.portionId, quantity: patch.quantity });
    if (resolved.kind !== 'ok') return resolved;
    amount = resolved.amount;
  }

  const [row] = await db
    .update(diaryEntries)
    .set({ ...(patch.meal ? { meal: patch.meal } : {}), ...(amount ?? {}), updatedAt: now.toISOString() })
    .where(ownEntry(userId, id))
    .returning();
  if (!row) return { kind: 'not_found' };
  return { kind: 'ok', entry: toView(row) };
}

export async function deleteDiaryEntry(db: Db, userId: string, id: string): Promise<boolean> {
  const deleted = await db.delete(diaryEntries).where(ownEntry(userId, id)).returning({ id: diaryEntries.id });
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// Logging efficiency (docs/superpowers/specs/2026-11-03-logging-efficiency-design.md)
// ---------------------------------------------------------------------------

/** The columns that make an entry's snapshot (shared by copies and "我的餐"). */
export type EntrySnapshot = Pick<
  EntryRow,
  | 'foodId'
  | 'foodName'
  | 'foodNameZh'
  | 'foodCategory'
  | 'isQuick'
  | 'portionId'
  | 'portionLabel'
  | 'quantity'
  | 'grams'
  | 'kcal'
  | 'proteinG'
  | 'carbsG'
  | 'fatG'
>;

export function snapshotOf(row: EntrySnapshot): EntrySnapshot {
  return {
    foodId: row.foodId,
    foodName: row.foodName,
    foodNameZh: row.foodNameZh,
    foodCategory: row.foodCategory,
    isQuick: row.isQuick,
    portionId: row.portionId,
    portionLabel: row.portionLabel,
    quantity: row.quantity,
    grams: row.grams,
    kcal: row.kcal,
    proteinG: row.proteinG,
    carbsG: row.carbsG,
    fatG: row.fatG,
  };
}

/** Insert snapshots as new entries of `date` / `meal`, in the given order, all or none. Returns the count. */
export async function insertSnapshots(
  db: Db,
  userId: string,
  date: string,
  items: readonly { meal: Meal; snapshot: EntrySnapshot }[],
  now: Date,
): Promise<number> {
  const nowIso = now.toISOString();
  const rows = items.map(({ meal, snapshot }) => ({
    id: crypto.randomUUID(),
    userId,
    date,
    meal,
    ...snapshot,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
  const [first, ...rest] = insertChunks(rows).map((chunk) => db.insert(diaryEntries).values(chunk));
  if (!first) return 0;
  await db.batch([first, ...rest]);
  return rows.length;
}

export type BatchResult = { kind: 'ok'; added: number } | { kind: 'invalid'; fields: Record<string, string> };

/** Log several foods into one meal, all or none. Problems are named by item: `items.2.foodId`. */
export async function addDiaryEntries(db: Db, userId: string, input: DiaryBatchInput, now = new Date()): Promise<BatchResult> {
  if (!isDateWithinLogWindow(input.date, now)) return { kind: 'invalid', fields: { date: 'date_in_future' } };
  const foodIds = [...new Set(input.items.map((item) => item.foodId))];
  const portionIds = [...new Set(input.items.flatMap((item) => item.portionId ?? []))];
  const [foodRows, portionRows] = await db.batch([
    db.select().from(foods).where(and(inArray(foods.id, foodIds), visibleTo(userId))),
    db.select().from(foodPortions).where(inArray(foodPortions.id, portionIds)),
  ]);

  const fields: Record<string, string> = {};
  const snapshots: EntrySnapshot[] = [];
  for (const [index, item] of input.items.entries()) {
    const food = foodRows.find((row) => row.id === item.foodId);
    if (!food) {
      fields[`items.${index}.foodId`] = 'not_found';
      continue;
    }
    const resolved = amountWith(portionRows.find((row) => row.id === item.portionId && row.foodId === food.id), item);
    if (resolved.kind === 'invalid') {
      for (const [field, code] of Object.entries(resolved.fields)) fields[`items.${index}.${field}`] = code;
      continue;
    }
    snapshots.push({
      foodId: food.id,
      foodName: food.name,
      foodNameZh: food.nameZh,
      foodCategory: food.category,
      isQuick: false,
      ...resolved.amount,
      kcal: food.kcal,
      proteinG: food.proteinG,
      carbsG: food.carbsG,
      fatG: food.fatG,
    });
  }
  if (Object.keys(fields).length > 0) return { kind: 'invalid', fields };
  const added = await insertSnapshots(db, userId, input.date, snapshots.map((snapshot) => ({ meal: input.meal, snapshot })), now);
  return { kind: 'ok', added };
}

/** "快速添加": nutrients only, stored per 100 g with grams 100 so totals need no special case. */
export async function addQuickEntry(db: Db, userId: string, input: QuickAddInput, now = new Date()): Promise<EntryResult> {
  if (!isDateWithinLogWindow(input.date, now)) return { kind: 'invalid', fields: { date: 'date_in_future' } };
  const nowIso = now.toISOString();
  const [row] = await db
    .insert(diaryEntries)
    .values({
      id: crypto.randomUUID(),
      userId,
      date: input.date,
      meal: input.meal,
      foodId: null,
      foodName: input.name,
      foodNameZh: null,
      foodCategory: null,
      isQuick: true,
      portionId: null,
      portionLabel: null,
      quantity: 1,
      grams: NUTRIENT_BASIS_G,
      kcal: input.kcal,
      proteinG: input.proteinG,
      carbsG: input.carbsG,
      fatG: input.fatG,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();
  if (!row) throw new Error('quick entry insert returned no row');
  return { kind: 'ok', entry: toView(row) };
}

export type CopyResult = { kind: 'ok'; copied: number } | { kind: 'invalid'; fields: Record<string, string> };

/** Copy a day (or one meal of it) to another day, same meals, as snapshots. */
export async function copyDiary(db: Db, userId: string, input: DiaryCopyInput, now = new Date()): Promise<CopyResult> {
  if (!isDateWithinLogWindow(input.toDate, now)) return { kind: 'invalid', fields: { toDate: 'date_in_future' } };
  const rows = await db
    .select()
    .from(diaryEntries)
    .where(
      and(
        eq(diaryEntries.userId, userId),
        eq(diaryEntries.date, input.fromDate),
        input.meal ? eq(diaryEntries.meal, input.meal) : undefined,
      ),
    )
    .orderBy(asc(diaryEntries.createdAt), asc(sql`rowid`));
  const copied = await insertSnapshots(
    db,
    userId,
    input.toDate,
    rows.map((r) => ({ meal: r.meal, snapshot: snapshotOf(r) })),
    now,
  );
  return { kind: 'ok', copied };
}

export interface RecentFood {
  foodId: string;
  /** The food's current names and plate cell. */
  name: string;
  nameZh: string | null;
  slot: PlateSlot;
  /** The last amount logged: a portion (when it still exists) or grams. */
  portionId: string | null;
  portionLabel: string | null;
  quantity: number;
  grams: number;
  /** kcal of that amount with the food's current values; null = unknown. */
  kcal: number | null;
  /** Entries in the last 30 days. */
  count: number;
}

/** Look back over this many of the user's latest entries. */
const RECENT_SCAN_LIMIT = 500;
const FREQUENT_WINDOW_DAYS = 30;
const FREQUENT_MIN_COUNT = 2;
const FREQUENT_MAX = 5;
const RECENT_MAX = 10;
/** Added as their own line to nearly every photographed dish, so they would always come first. */
const COOKING_OILS_ZH = ['菜籽油', '大豆油'];

/**
 * Foods the user logs often (>= 2 times in 30 days, by count) and lately (by last time, not
 * repeating the frequent ones), with the last amount for a one-tap re-log. Only foods the user
 * can still see; quick-add entries have no food and are skipped, and so are cooking oils.
 */
export async function getRecentFoods(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<{ frequent: RecentFood[]; recent: RecentFood[] }> {
  const rows = await db
    .select({
      entry: {
        portionId: diaryEntries.portionId,
        portionLabel: diaryEntries.portionLabel,
        quantity: diaryEntries.quantity,
        grams: diaryEntries.grams,
        createdAt: diaryEntries.createdAt,
      },
      food: summaryColumns,
    })
    .from(diaryEntries)
    .innerJoin(foods, eq(foods.id, diaryEntries.foodId))
    .where(
      and(
        eq(diaryEntries.userId, userId),
        visibleTo(userId),
        or(isNull(foods.nameZh), notInArray(foods.nameZh, COOKING_OILS_ZH)),
      ),
    )
    .orderBy(desc(diaryEntries.createdAt), desc(sql`${diaryEntries}.rowid`))
    .limit(RECENT_SCAN_LIMIT);

  const cutoff = new Date(now.getTime() - FREQUENT_WINDOW_DAYS * 86_400_000).toISOString();
  const byFood = new Map<string, RecentFood & { lastAt: string }>();
  for (const { entry, food } of rows) {
    const existing = byFood.get(food.id);
    const inWindow = entry.createdAt >= cutoff ? 1 : 0;
    if (existing) {
      existing.count += inWindow;
      continue;
    }
    // The newest entry decides the amount. A deleted portion leaves its label behind: use grams.
    const byPortion = entry.portionId !== null;
    const per100g = { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG };
    byFood.set(food.id, {
      foodId: food.id,
      name: food.name,
      nameZh: food.nameZh,
      slot: plateSlot({ category: food.category, per100g }),
      portionId: entry.portionId,
      portionLabel: byPortion ? entry.portionLabel : null,
      quantity: byPortion ? entry.quantity : entry.grams,
      grams: entry.grams,
      kcal: scaleNutrients(per100g, entry.grams).kcal,
      count: inWindow,
      lastAt: entry.createdAt,
    });
  }

  const all = [...byFood.values()];
  const frequent = all
    .filter((f) => f.count >= FREQUENT_MIN_COUNT)
    .sort((a, b) => b.count - a.count || (a.lastAt < b.lastAt ? 1 : -1))
    .slice(0, FREQUENT_MAX);
  const shown = new Set(frequent.map((f) => f.foodId));
  const recent = all.filter((f) => !shown.has(f.foodId)).slice(0, RECENT_MAX);
  const strip = ({ lastAt: _lastAt, ...food }: RecentFood & { lastAt: string }): RecentFood => food;
  return { frequent: frequent.map(strip), recent: recent.map(strip) };
}
