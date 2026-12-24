// Scoring for scripts/eval-photos.ts: how close a model's answer is to what was really on the
// plate. Pure functions; the rules are in section 9 of the photo logging design doc.
import { csvRecords } from '../../src/foods/csv.ts';
import type { RecognizedItem } from '../../src/meal-photos/recognition.ts';
import type { TokenUsage } from '../../src/meal-photos/recognize.ts';

/** A food offered to the model, with what scoring needs. */
export interface EvalFood {
  id: string;
  nameZh: string;
  aliases: readonly string[];
}

export interface AnswerFood {
  label: string;
  /** Accepted foods. Empty = the library has no such food. */
  ids: string[];
  /** Other names for a food the library lacks. */
  alsoCalled?: string[];
}

export interface PhotoAnswer {
  photo: string;
  foods: AnswerFood[];
}

/** Hard to see and the same calories: any of them is right for any other. */
const COOKING_OILS = new Set(['菜籽油', '大豆油', '橄榄油']);
/** The prompt tells the model to leave these out, so not naming them is not a miss. */
const SEASONINGS = new Set(['酱油（生抽）', '蚝油', '海鲜酱', '苹果醋', '大蒜（生）', '生姜', '白砂糖', '熟芝麻']);

/** The limits the owner approved on 2026-12-23 (calories dropped on 2026-12-24, with the grams). */
const MIN_HIT_RATE = 0.8;
const MAX_MEDIAN_MS = 10_000;
/** The design asks for 20 photos; fewer say little. */
const MIN_PHOTOS = 20;

const isOil = (food: AnswerFood) => COOKING_OILS.has(food.label);

/** The model lists each food once, so the same food in two dishes is one food. */
function addFood(answer: PhotoAnswer, food: AnswerFood): void {
  const same = answer.foods.find((f) => f.label === food.label || (isOil(f) && isOil(food)));
  if (!same) {
    answer.foods.push(food);
    return;
  }
  same.ids = [...new Set([...same.ids, ...food.ids])];
  const names = new Set([...(same.alsoCalled ?? []), ...(food.alsoCalled ?? [])]);
  if (names.size > 0) same.alsoCalled = [...names];
}

/**
 * Reads answers.csv (`photo,food`). `food` is a library name or an alias only one food has;
 * `a|b` accepts either; `?name` is a food the library lacks, `?name|other` one with two names. Unclear rows are reported, not
 * guessed: a wrong answer sheet would be scored as a wrong model.
 */
export function resolveAnswers(csv: string, foods: readonly EvalFood[]): { photos: PhotoAnswer[]; problems: string[] } {
  const oilIds = foods.filter((f) => COOKING_OILS.has(f.nameZh)).map((f) => f.id);
  const photos = new Map<string, PhotoAnswer>();
  const problems: string[] = [];
  let row = 1;
  for (const record of csvRecords(csv)) {
    row += 1;
    const photo = (record.photo ?? '').trim();
    const written = (record.food ?? '').trim();
    if (photo === '' || written === '') {
      problems.push(`row ${row}: photo and food are both needed`);
      continue;
    }
    const answer = photos.get(photo) ?? { photo, foods: [] };
    photos.set(photo, answer);
    if (/^[?？]/.test(written)) {
      const [label = '', ...alsoCalled] = written.slice(1).split('|').map((n) => n.trim());
      addFood(answer, { label, ids: [], ...(alsoCalled.length > 0 ? { alsoCalled } : {}) });
      continue;
    }
    const found: EvalFood[] = [];
    for (const name of written.split('|').map((n) => n.trim())) {
      const exact = foods.filter((f) => f.nameZh === name);
      const matches = exact.length > 0 ? exact : foods.filter((f) => f.aliases.includes(name));
      if (matches.length === 1 && matches[0]) {
        found.push(matches[0]);
        continue;
      }
      const similar = matches.length > 0 ? matches : foods.filter((f) => f.nameZh.includes(name));
      const hint = similar.length > 0 ? `; could be ${similar.map((f) => f.nameZh).join(', ')}` : '';
      problems.push(`row ${row}: "${name}" is not one food in the list${hint} (write ?${name} if the library lacks it)`);
    }
    const [first] = found;
    if (!first) continue;
    const ids = oilIds.includes(first.id) ? [first.id, ...oilIds.filter((id) => id !== first.id)] : found.map((f) => f.id);
    addFood(answer, { label: first.nameZh, ids });
  }
  return { photos: [...photos.values()], problems };
}

export interface PhotoScore {
  /** Foods on the plate without oil and seasonings, and how many of them the model got right. */
  mainTotal: number;
  mainRight: number;
  missed: string[];
  /** Foods the model named that are not on the plate. */
  extra: string[];
  /** "on the plate = what the model called it", for foods the library lacks: check these by eye. */
  acceptedUnlisted: string[];
}

/** How many different characters the model's name has in common with the food's closest name. */
function sharedCharacters(food: AnswerFood, name: string): number {
  return Math.max(...[food.label, ...(food.alsoCalled ?? [])].map((n) => [...new Set(n)].filter((c) => name.includes(c)).length));
}

export function scorePhoto(answer: PhotoAnswer, items: readonly RecognizedItem[], foods: readonly EvalFood[]): PhotoScore {
  const listedNames = new Set(foods.flatMap((f) => [f.nameZh, ...f.aliases]));

  const left = [...items];
  const matches = new Map<AnswerFood, RecognizedItem>();
  // Rows that accept fewer foods choose first, so a flexible row cannot take their only match.
  for (const food of answer.foods.filter((f) => f.ids.length > 0).sort((a, b) => a.ids.length - b.ids.length)) {
    const index = left.findIndex((item) => item.foodId !== null && food.ids.includes(item.foodId));
    const [match] = index === -1 ? [] : left.splice(index, 1);
    if (match) matches.set(food, match);
  }
  // A food the library lacks is right when the model said "not in the list" under a similar name.
  // One shared character is enough (肥牛 = 炖牛肉块), closest names first. A listed food's own name
  // here is a failed lookup of that food, not this one.
  const pairs = answer.foods
    .filter((food) => food.ids.length === 0)
    .flatMap((food) =>
      left.filter((item) => item.foodId === null && !listedNames.has(item.name)).map((item) => ({ food, item, shared: sharedCharacters(food, item.name) })),
    )
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared);
  for (const { food, item } of pairs) {
    if (matches.has(food) || !left.includes(item)) continue;
    matches.set(food, item);
    left.splice(left.indexOf(item), 1);
  }

  const main = answer.foods.filter((f) => !isOil(f) && !SEASONINGS.has(f.label));
  const missed = answer.foods.filter((f) => !matches.has(f) && !SEASONINGS.has(f.label)).map((f) => f.label);
  const acceptedUnlisted = answer.foods.flatMap((food) => {
    const match = matches.get(food);
    return match && food.ids.length === 0 ? [`${food.label} = ${match.name}`] : [];
  });
  return {
    mainTotal: main.length,
    mainRight: main.filter((f) => matches.has(f)).length,
    missed,
    extra: left.map((i) => i.name),
    acceptedUnlisted,
  };
}

export interface ModelSummary {
  photos: number;
  hitRate: number;
  extraPerPhoto: number;
  medianMs: number;
  usdPer1000: number;
  /** Foods and time are within the limits. */
  passed: boolean;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

const mean = (values: readonly number[]) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

/** `price` is USD per million tokens. */
export function summarize(
  runs: readonly { score: PhotoScore; ms: number; usage: TokenUsage }[],
  price: { input: number; output: number },
): ModelSummary {
  const scores = runs.map((r) => r.score);
  const total = scores.reduce((sum, s) => sum + s.mainTotal, 0);
  const hitRate = total === 0 ? 0 : scores.reduce((sum, s) => sum + s.mainRight, 0) / total;
  const medianMs = median(runs.map((r) => r.ms));
  return {
    photos: runs.length,
    hitRate,
    extraPerPhoto: mean(scores.map((s) => s.extra.length)),
    medianMs,
    // USD per million tokens × tokens per photo = USD per million photos; ÷ 1000 for 1000 photos.
    usdPer1000: mean(runs.map((r) => r.usage.input * price.input + r.usage.output * price.output)) / 1000,
    passed: runs.length > 0 && hitRate >= MIN_HIT_RATE && medianMs <= MAX_MEDIAN_MS,
  };
}

export type Verdict =
  | { kind: 'passes'; model: string }
  | { kind: 'none' }
  | { kind: 'too_few_photos'; photos: number; needed: number };

/** The decision of the design's section 9: the cheapest model that is good enough. */
export function verdict(summaries: ReadonlyMap<string, ModelSummary>): Verdict {
  const photos = Math.min(...[...summaries.values()].map((s) => s.photos));
  if (photos < MIN_PHOTOS) return { kind: 'too_few_photos', photos, needed: MIN_PHOTOS };
  const byPrice = [...summaries].sort(([, a], [, b]) => a.usdPer1000 - b.usdPer1000);
  const passes = byPrice.find(([, s]) => s.passed);
  return passes ? { kind: 'passes', model: passes[0] } : { kind: 'none' };
}
