import type { FoodRestrictions } from '@fitplan/validators';
import { CONTAINS_SEPARATOR, type Allergen, type AvoidMeat, type ContainsLabel } from '../foods/contains.ts';
import type { ListedFood } from '../foods/food-options.ts';
import { ALIAS_SEPARATOR } from '../foods/search-text.ts';
import { readAvoidText, singular } from './avoid-text.ts';

// Which foods the assistant and the Today page may suggest to a user with allergies or foods they
// avoid (design doc 2026-12-24-diet-assistant-design.md, section 6). The model never decides this.

export type Restrictions = Readonly<FoodRestrictions>;

export interface AssistantFood extends ListedFood {
  aliases: readonly string[];
  /** Null = not labelled, treated like `unsure`. */
  contains: readonly ContainsLabel[] | null;
}

/** From the columns of `foods`, where lists are stored as one text. */
export function assistantFood(row: ListedFood & { aliases: string | null; contains: string | null }): AssistantFood {
  return {
    ...row,
    aliases: row.aliases?.split(ALIAS_SEPARATOR) ?? [],
    // Written by the import, which checks every label.
    contains: (row.contains?.split(CONTAINS_SEPARATOR) as ContainsLabel[] | undefined) ?? null,
  };
}

const MEAT_LABELS = ['pork', 'beef', 'fish', 'shellfish'] as const;
/** Meat without a label of its own, by its Chinese name: poultry and lamb, but not "鸡蛋" or "无肉". */
const MEAT_NAMES = /(?<!无)肉|鸡(?!蛋)|鸭|羊/;

/** What the user chose and what they wrote, together. */
function leftOutFor({ allergens, avoid, avoidText }: Restrictions) {
  const written = readAvoidText(avoidText);
  return {
    labels: new Set<ContainsLabel>([
      ...allergens,
      ...avoid,
      ...written.labels,
      ...(written.meat ? MEAT_LABELS : []),
      ...(allergens.length > 0 || written.allergy ? (['unsure'] as const) : []),
    ]),
    words: written.words,
    meat: written.meat,
  };
}

/** The foods keep their order and fields: in the assistant's numbered list a food has the same number whoever asks. */
export function splitFoods<T extends AssistantFood>(foods: readonly T[], restrictions: Restrictions): { allowed: T[]; removed: T[] } {
  const { labels, words, meat } = leftOutFor(restrictions);
  const namesOf = new Map(foods.map((food) => [food, [food.nameZh, ...food.aliases].map((name) => singular(name.toLowerCase()))]));
  const isNamed = (names: readonly string[], word: string) => names.some((name) => name.includes(word));
  // Several foods written as one word ("芒果菠萝") are in no name; look for the names in the word instead.
  const [known, joined] = [true, false].map((inAName) => words.filter((word) => [...namesOf.values()].some((names) => isNamed(names, word)) === inAName));
  const removed = new Set(
    foods.filter((food) => {
      const names = namesOf.get(food)!;
      return (
        (food.contains ?? ['unsure']).some((label) => labels.has(label)) ||
        (meat && MEAT_NAMES.test(food.nameZh)) ||
        known!.some((word) => isNamed(names, word)) ||
        joined!.some((word) => names.some((name) => word.includes(name)))
      );
    }),
  );
  return { allowed: foods.filter((food) => !removed.has(food)), removed: foods.filter((food) => removed.has(food)) };
}

/** Imitation crab: fish, with egg white, wheat starch and soy in the usual recipe. */
const SURIMI = ['蟹棒', '蟹柳', '蟹肉棒', 'surimi', 'imitation crab'] as const;

/**
 * Words that name a restricted food. A title with one of them is replaced by the names of the
 * foods, so a word too many here costs little ("贝果" holds "贝") and a missing one more.
 */
const NAMES: Record<Allergen | AvoidMeat, readonly string[]> = {
  peanut: ['花生', 'peanut'],
  tree_nut: ['坚果', '杏仁', '核桃', '腰果', '开心果', '榛', '碧根', '夏威夷果', '松子', '巴旦', '栗', ' nut', 'nuts', 'almond', 'walnut', 'cashew', 'pistachio', 'hazelnut', 'pecan', 'macadamia', 'chestnut'],
  milk: ['奶', '乳酪', '芝士', '起司', '冰淇淋', '雪糕', '黄油', '拿铁', 'milk', 'chees', 'butter', 'yogurt', 'yoghurt', 'cream', 'latte', 'whey', '开菲尔', 'kefir'],
  egg: ['蛋', 'egg', 'omelet', 'mayo', ...SURIMI],
  fish: ['鱼', '三文', '鲑', '鳕', '鲭', '鲶', '鳗', 'fish', 'salmon', 'tuna', 'cod', 'tilapia', 'mackerel', 'sardine', 'trout', 'sole', 'flounder', 'bass', '海鲜', 'seafood', ...SURIMI],
  shellfish: ['虾', '蟹', '贝', '蛤', '鱿', '蚝', '蚌', '牡蛎', '章鱼', '海鲜', 'shrimp', 'prawn', 'crab', 'lobster', 'clam', 'scallop', 'squid', 'oyster', 'mussel', 'seafood'],
  soy: ['豆腐', '豆浆', '豆干', '毛豆', '大豆', '黄豆', '腐竹', '酱油', '生抽', '老抽', '味噌', '纳豆', 'soy', 'tofu', 'edamame', 'miso', 'teriyaki', 'natto', '千张', '百叶', '豆皮', '天贝', 'tempeh', ...SURIMI],
  wheat: ['面', '麦', '馒头', '包子', '饺', '馄饨', '饼', '吐司', '三明治', '汉堡', '贝果', '披萨', '意粉', 'wheat', 'bread', 'noodle', 'pasta', 'spaghetti', 'toast', 'sandwich', 'burger', 'bagel', 'dumpling', 'wonton', 'bun', 'pizza', 'tortilla', 'wrap', '酱油', '生抽', '老抽', 'soy sauce', 'teriyaki', ...SURIMI],
  sesame: ['芝麻', '麻酱', '香油', 'sesame', 'tahini', 'hummus', '鹰嘴豆泥'],
  pork: ['猪', '排骨', '五花', '培根', '火腿', '叉烧', '腊肠', '香肠', 'pork', 'bacon', 'ham', 'sausage'],
  beef: ['牛肉', '牛排', '牛腩', '肥牛', '牛腱', '牛杂', 'beef', 'steak', 'brisket'],
};

export function namesAvoided(text: string, restrictions: Restrictions): boolean {
  const lower = ` ${text.toLowerCase()}`;
  const { labels, words, meat } = leftOutFor(restrictions);
  const listed = (Object.keys(NAMES) as (Allergen | AvoidMeat)[]).filter((label) => labels.has(label)).flatMap((label) => NAMES[label]);
  return listed.some((word) => lower.includes(word)) || words.some((word) => singular(lower).includes(word)) || (meat && MEAT_NAMES.test(text));
}
