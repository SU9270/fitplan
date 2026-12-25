import { formatNumber } from '../diary/amount';

/**
 * Chinese for USDA's portion labels ('1 cup, sliced' → '1 杯切片'). They are translated when shown,
 * not stored, so old diary entries read in Chinese too and no re-import is needed.
 */

/** What is counted. */
const UNITS: Record<string, string> = {
  cup: '杯',
  'tbsp|tablespoon': '汤匙',
  tsp: '茶匙',
  oz: '盎司',
  'fl oz': '液量盎司',
  lb: '磅',
  quart: '夸脱',
  pint: '品脱',
  'cubic inch': '立方英寸',
  'serving|nlea serving|order|portion|unit': '份',
  'piece|fillet|steak|chop|patty|breast|breast breast|thigh|block|cookie|wedge|cake': '块',
  roast: '整块',
  pat: '小块',
  'slice|leaf|chip|cracker|wedge or slice': '片',
  'tortilla|pancake|pita|wrapper|sheet|enchilada': '张',
  'ear|spear|stalk|root|bean|pod|pea pod|gourd|radish|frankfurter': '根',
  'strip|stick|bar|sardine': '条',
  ring: '圈',
  clove: '瓣',
  'cherry|grape|berrie|raspberrie|almond|kernel|sprout': '颗',
  floweret: '小朵',
  head: '棵',
  bunch: '把',
  'package|bag': '包',
  'packet|individual packet|serving packet': '小包',
  container: '盒',
  'can|can or bottle': '罐',
  bottle: '瓶',
  drink: '杯',
  scoop: '勺',
  'item|fruit|egg|melon|cucumber|eggplant|potato|sweetpotato|mushroom|avocado|bagel|muffin|croissant|doughnut|honeybun|italian tomato|plum tomato|watermelon ball|cantaloupe ball':
    '个',
  duck: '只',
  'spear tip': '个嫩尖',
  'doughnut hole': '个甜甜圈球',
  'doughnut stick': '条',
};

/** How big it is or how it is cut; said after the unit, in the label's order. */
const DETAILS: Record<string, string> = {
  'extra large': '特大的',
  jumbo: '超大的',
  'large|big': '大的',
  medium: '中等的',
  small: '小的',
  'extra small': '特小的',
  'mini|baby': '迷你的',
  'bite size': '一口大小的',
  'kids|child': '儿童的',
  regular: '普通大小的',
  'snack-size': '很小的',
  'thin|thin/small': '薄的',
  'very thin': '很薄的',
  'thick/large': '厚的',
  inner: '内层的',
  outer: '外层的',
  'long type': '长条的',
  square: '方的',
  round: '圆的',
  rectangle: '长方的',
  oyster: '小圆的',
  'sliced|slices': '切片',
  chopped: '切碎',
  'diced|dice': '切丁',
  'cubes|chunks|pieces': '切块',
  'shredded|grated': '切丝',
  strips: '切条',
  slivered: '切细条',
  quartered: '切四瓣',
  halves: '对半切',
  sections: '分瓣',
  balls: '挖成球',
  cut: '切好的',
  chips: '碎片',
  crumbs: '碎屑',
  crushed: '压碎',
  ground: '磨碎',
  mashed: '压成泥',
  pureed: '打成泥',
  solid: '整块',
  melted: '融化的',
  whipped: '打发的',
  drained: '沥干的',
  'with juice': '带汁',
  boneless: '去骨的',
  'bone and skin removed': '去骨去皮的',
  'with skin and bone': '带皮带骨的',
  'with skin|unpeeled': '带皮的',
  'without skin|peeled': '去皮的',
  'with pits': '带核的',
  'without pits': '去核的',
  'in shell': '带壳的',
  shelled: '去壳的',
  'crust not eaten': '不吃边',
  'without flavor packet': '不含调料包',
  packed: '，压实',
  'not packed': '，不压实',
  'cherry tomatoes': '小番茄',
  spaghetti: '细长面',
  elbows: '弯管面',
  penne: '斜管面',
  farfalle: '蝴蝶面',
  rotini: '螺旋面',
  shells: '贝壳面',
  'lasagna|lasagne': '千层面',
  'oyster crackers': '小圆饼干',
  eggroll: '春卷皮',
  wonton: '馄饨皮',
  or: '或',
};

/** Words that say nothing a user needs next to the grams. */
const SILENT = ['yields', 'yield', 'edible yield', 'cooked', 'excluding refuse', 'without refuse', 'as purchased', 'approx', 'yield from', 'ns as to florida or california'];

/** Labels whose leading number is a size, not a count. */
const SIZED: Record<string, string> = { '6 inch sub': '个（6 英寸）', '12 inch sub': '个（12 英寸）' };

type Word = { unit?: string; detail?: string };

const WORDS = new Map<string, Word>();
for (const [names, unit] of Object.entries(UNITS)) for (const name of names.split('|')) WORDS.set(name, { unit });
for (const [names, detail] of Object.entries(DETAILS)) for (const name of names.split('|')) WORDS.set(name, { detail });
for (const name of SILENT) WORDS.set(name, {});
const LONGEST = Math.max(...[...WORDS.keys()].map((name) => name.split(' ').length));

/** Only units have plurals here ("10 grapes"); "slices" and "pieces" after a unit are cuts. */
const lookUp = (name: string, counted: boolean): Word | undefined => {
  const singular = WORDS.get(name.replace(/s$/, ''));
  if (!counted && singular?.unit) return singular;
  return WORDS.get(name) ?? singular;
};

/**
 * `quantity` portions called `label`, in Chinese. Null when a word is unknown (also a user's own
 * "1 碗"): show the label as it is rather than half of it.
 */
export function portionZh(label: string, quantity = 1): string | null {
  const text = label.trim().toLowerCase();
  const sized = SIZED[text];
  if (sized) return `${formatNumber(quantity, 2)} ${sized}`;

  const match = /^(\d+(?:\.\d+)?) +(.+)$/.exec(text);
  if (!match) return null;
  const packing = /\((not packed)\)/.exec(text)?.[1] ?? '';
  // Drop sizes in inches and package weights: wherever a portion is chosen, its grams stand next to it.
  const rest = match[2]!.replace(/\([^)]*\)/g, ' ').replace(/(?: or)? \d.*$/, ' ');
  const words = `${rest} ${packing}`.split(/[\s,]+/).filter(Boolean);

  let unit = '';
  const details: string[] = [];
  for (let i = 0; i < words.length; ) {
    let length = Math.min(LONGEST, words.length - i);
    let word: Word | undefined;
    for (; length > 0; length--) {
      word = lookUp(words.slice(i, i + length).join(' '), unit !== '');
      if (word) break;
    }
    if (words[i] === 'whole' && !word) {
      // "1 cup, whole" is a way to fill the cup; "1 large whole" only says it is not cut.
      if (['杯', '汤匙', '茶匙'].includes(unit)) details.push('整颗');
      i += 1;
      continue;
    }
    if (!word) return null;
    if (word.unit && unit === '') unit = word.unit;
    // USDA sometimes names the unit twice: "1 can can 12 fl oz".
    else if (word.unit && word.unit !== unit) return null;
    if (word.detail) details.push(word.detail);
    i += length;
  }
  return `${formatNumber(Number(match[1]) * quantity, 2)} ${unit || '个'}${details.join('')}`;
}
