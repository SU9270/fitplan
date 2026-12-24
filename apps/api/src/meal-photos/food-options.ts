/** A shared food with a Chinese name, as stored in `foods`. */
export interface ListedFood {
  id: string;
  nameZh: string;
  /** USDA food category, e.g. "Vegetables and Vegetable Products". */
  category: string | null;
}

/** A food the model may choose, under a short code (database ids would cost more tokens). */
export interface FoodOption {
  code: number;
  id: string;
  nameZh: string;
}

/**
 * A photo shows cooked weight, so an entry per 100 g dry or raw would overstate the calories
 * several times (dry instant noodles: about 440 kcal per 100 g). Vegetables stay because the
 * difference is small, nuts because they are eaten as listed.
 */
const RAW_IS_FINE = new Set(['Vegetables and Vegetable Products', 'Nut and Seed Products']);

/** "鸡腿肉（生，去皮）" and "方便面（干）", but not "酱油（生抽）" or "豆干". */
function isDryOrRaw(nameZh: string): boolean {
  return [...nameZh.matchAll(/（([^）]*)）/g)].some(([, words = '']) =>
    words.split('，').some((word) => word === '生' || word === '干'),
  );
}

/** The foods offered to the model. Sorted by id, so the same foods always get the same codes. */
export function foodOptions(foods: readonly ListedFood[]): FoodOption[] {
  return foods
    .filter((food) => !isDryOrRaw(food.nameZh) || RAW_IS_FINE.has(food.category ?? ''))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((food, index) => ({ code: index + 1, id: food.id, nameZh: food.nameZh }));
}
