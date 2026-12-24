import type { Allergen, AvoidMeat } from '../foods/contains.ts';

// What a user writes under "other foods to avoid" ("我对芒果过敏，也不吃香菜", "no peaches"). When in
// doubt it is read as more than was meant: a food too few on the cards costs less than one too many.

export interface AvoidedInWords {
  /** Allergens and meats that are named; their foods are left out by label, whatever they are called. */
  labels: readonly (Allergen | AvoidMeat)[];
  /** The foods that are named, lowercase, English ones in the singular. */
  words: readonly string[];
  meat: boolean;
  /** An allergy is mentioned, so foods whose ingredients are not known are out too. */
  allergy: boolean;
}

/** Around a food: "我对芒果严重过敏", "不吃香菜", "有芒果过敏史". */
const HISTORY = /^有(?=.+(?:过敏|不耐受))/;
const BEFORE_FOOD = /^(?:我|也|还|都|绝对|完全)*(?:不能吃|不可以吃|不要吃|不想吃|不爱吃|不喜欢吃|不喜欢|不吃|不要|讨厌|忌口|忌|对|吃)?/;
const AFTER_FOOD = /(?:(?:很|非常|比较|有点|有些|严重|轻微|轻度|中度|重度|会)*(?:过敏史|过敏|不耐受|之类的?|等等?)(?:很|非常|比较)?(?:严重|轻微)?)+$/;
const FILLER_WORDS = new Set([
  'and', 'any', 'all', 'the', 'not', 'but', 'also', 'are', 'can', "can't", 'can’t', 'cannot', 'don’t', "don't", 'dont', 'eat', 'eating', 'avoid', 'have', 'has',
  'allergic', 'allergy', 'allergies', 'intolerant', 'intolerance', 'severe', 'severely', 'mild', 'very', 'with', 'hate', 'like', 'free', 'food', 'foods', 'products',
]);

const ALLERGY = /过敏|不耐受|乳糜泻|allerg|intoleran|coeliac|celiac/;
const NO_ALLERGY = /(?:没有?|无|不|no |not )(?:任何|any |known )*(?:过敏|allerg\p{L}*)/gu;

/** Words for a whole allergen or meat. One food of it ("豆腐", "三文鱼") is only left out by its name. */
const LABEL_WORDS: Record<Allergen | AvoidMeat, RegExp> = {
  peanut: /花生|^peanut$/,
  tree_nut: /坚果|^nut$/,
  milk: /牛奶|牛乳|奶制品|乳制品|奶类|乳糖|^奶$|^(?:milk|dairy|lactose)$/,
  egg: /鸡蛋|蛋类|^蛋$|^egg$/,
  fish: /鱼类|鱼虾|鱼肉|海鲜|水产|河鲜|^鱼$|^(?:fish|seafood)$/,
  shellfish: /虾|蟹|贝类|甲壳|海鲜|水产|河鲜|^(?:shellfish|seafood|shrimp|prawn|crab|lobster|kosher)$/,
  soy: /大豆|黄豆|豆制品|豆类|^(?:soy|soya|soybean)$/,
  wheat: /小麦|麸质|麦麸|面筋|面食|乳糜泻|^(?:wheat|gluten|celiac|coeliac)$/,
  sesame: /芝麻|^sesame$/,
  pork: /猪|红肉|清真|^(?:pork|halal|kosher)$/,
  beef: /牛肉|牛羊|红肉|^牛$|^beef$/,
};
const MEAT = /素食|茹素|全素|纯素|^素$|^肉类?$|^(?:vegetarian|vegan|meat)$/;
const VEGAN = /全素|纯素|^vegan$/;

/** "strawberries" → "strawberry", "peaches" → "peach"; the same for a word and for the names it is compared with. */
export const singular = (word: string) =>
  word.replace(/ies\b/g, 'y').replace(/(ch|sh|s|x|o)es\b/g, '$1').replace(/([^s\W])s\b/g, '$1');

export function readAvoidText(avoidText: string): AvoidedInWords {
  const text = avoidText.toLowerCase();
  const words = text
    .split(/[\s、，,；;。.\/-]+|和|以及|还有|或者/)
    .map((word) => word.replace(HISTORY, '').replace(AFTER_FOOD, '').replace(BEFORE_FOOD, ''))
    .filter((word) => word !== '' && !FILLER_WORDS.has(word))
    .map(singular)
    // One or two Latin letters ("no", "i") would match half of the list.
    .filter((word) => !/^[\x20-\x7e]{1,2}$/.test(word));
  const named = (pattern: RegExp) => words.some((word) => pattern.test(word));
  const labels = (Object.keys(LABEL_WORDS) as (Allergen | AvoidMeat)[]).filter((label) => named(LABEL_WORDS[label]));
  return {
    labels: named(VEGAN) ? [...new Set([...labels, 'milk', 'egg'] as const)] : labels,
    words: named(VEGAN) ? [...words, '蜂蜜'] : words,
    meat: named(MEAT),
    allergy: ALLERGY.test(text.replace(NO_ALLERGY, '')),
  };
}
