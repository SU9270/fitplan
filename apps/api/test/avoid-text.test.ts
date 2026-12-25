import { describe, expect, it } from 'vitest';
import cnFoods from '../data/cn-foods.csv?raw';
import usdaZh from '../data/usda-zh.csv?raw';
import { namesAvoided, splitFoods } from '../src/assistant/food-rules';
import { ALLERGENS } from '../src/foods/contains';
import { foodOptions } from '../src/foods/food-options';
import { parseCnFoods, parseZhNames } from '../src/foods/usda-import';

// What users write under "other foods to avoid", against the real food list. The category only
// decides which raw foods are offered; as vegetables they all are.
const FOODS = foodOptions(
  parseZhNames(usdaZh).map(({ ndbNumber, nameZh, aliases, contains }) => ({
    id: ndbNumber, nameZh, aliases, contains, category: 'Vegetables and Vegetable Products',
  })),
);
const names = (avoidText: string) => {
  const { allowed, removed } = splitFoods(FOODS, { allergens: [], avoid: [], avoidText });
  return { left: allowed.map((food) => food.nameZh), out: removed.map((food) => food.nameZh) };
};

describe('other foods to avoid, in the user’s own words', () => {
  it.each([
    ['strawberry', ['草莓']],
    ['Cherry, blueberry', ['樱桃', '蓝莓']],
    ['mushrooms', ['白蘑菇（生）', '香菇（熟）', '金针菇（生）', '平菇（生）']],
    ['蘑菇', ['白蘑菇（生）', '香菇（熟）', '金针菇（生）', '平菇（生）']],
    ['no peaches, tomatoes or mangoes', ['桃子', '番茄（生）', '芒果']],
    ['bananas and apples', ['香蕉', '苹果（带皮）']],
    ['海鲜过敏', ['虾（煮熟）', '蛤蜊（煮熟）', '扇贝（蒸）', '三文鱼（养殖，熟）', '虾仁炒蔬菜（中餐馆）', '蚝油']],
    ['seafood', ['虾（煮熟）', '鳕鱼（熟）']],
    ['我不吃猪肉牛肉', ['猪里脊（烤）', '火腿（去骨，烤）', '牛胸肉（瘦肉，炖）', '麦当劳巨无霸']],
    ['不吃牛羊肉', ['牛胸肉（瘦肉，炖）', '羊肉末（熟）']],
    ['猪肉', ['培根（煎）', '火腿（去骨，烤）', '猪肋排（炖）', '馄饨汤（中餐馆）']],
    ['花生过敏', ['花生酱（含盐）', '宫保鸡丁（中餐馆）', '福来鸡鸡柳']],
    ['对花生严重过敏', ['花生酱（含盐）', '宫保鸡丁（中餐馆）']],
    ['芒果轻微过敏', ['芒果']],
    ['有芒果过敏史', ['芒果']],
    ['吃芒果会过敏', ['芒果']],
    ['芒果菠萝', ['芒果', '菠萝']],
    ['葱姜蒜', ['生姜', '大蒜（生）']],
    ['乳糖不耐受', ['全脂牛奶', '切达奶酪', '香草冰淇淋']],
    ['dairy', ['全脂牛奶', '切达奶酪']],
    ['gluten-free', ['全麦面包', '酱油（生抽）', '意面（煮熟）']],
    ['nuts', ['杏仁', '核桃']],
    ['我吃素', ['鸡胸肉（烤）', '鸭肉（烤，去皮）', '羊肉末（熟）', '三文鱼（养殖，熟）', '虾（煮熟）', '宫保鸡丁（中餐馆）', '麦当劳薯条', '蚝油']],
    ['vegetarian', ['鸡翅（烤，带皮）', '猪里脊（烤）']],
    ['不吃肉', ['鸡胸肉（烤）', '猪里脊（烤）']],
    ['vegan', ['鸡胸肉（烤）', '水煮蛋', '全脂牛奶', '蜂蜜']],
  ])('%s', (text, expected) => {
    expect(names(text).out).toEqual(expect.arrayContaining(expected));
  });

  it('leaves the rest', () => {
    expect(names('strawberry').out).toEqual(['草莓']);
    expect(names('芒果').out).toEqual(['芒果']);
    expect(names('不吃豆腐').left).toEqual(expect.arrayContaining(['毛豆（冷冻）', '酱油（生抽）']));
    expect(names('番茄酱').left).toContain('番茄（生）');
    expect(names('我吃素').left).toEqual(expect.arrayContaining(['水煮蛋', '全脂牛奶', '北豆腐（老豆腐）', '牛油果', '牛角面包', '贝果', '黄油（含盐）', '白米饭']));
    expect(names('').out).toEqual([]);
    expect(names('没有').out).toEqual([]);
  });
});

describe('a card title that names a food the user cannot have', () => {
  // The foods themselves are taken out by label; the title is the model's own text.
  it.each([
    ['soy', ['千张炒青菜', '天贝沙拉', '纳豆拌饭', 'tempeh bowl']],
    ['fish', ['蟹棒沙拉', '清蒸鲈鱼', 'imitation crab salad', 'baked sole']],
    ['egg', ['蟹棒沙拉', '鹌鹑蛋沙拉']],
    ['milk', ['开菲尔配蓝莓', 'kefir with berries']],
    ['sesame', ['鹰嘴豆泥配黄瓜']],
    ['tree_nut', ['开心果酸奶杯', '碧根果燕麦']],
  ] as const)('%s', (allergen, titles) => {
    const restrictions = { allergens: [allergen], avoid: [], avoidText: '' };
    expect(titles.filter((title) => !namesAvoided(title, restrictions))).toEqual([]);
  });

  it('knows the name of every unmixed food with an allergen', () => {
    const missed = [...parseZhNames(usdaZh), ...parseCnFoods(cnFoods)].flatMap(({ nameZh, contains }) =>
      ALLERGENS.filter((allergen) => contains.includes(allergen) && !contains.includes('unsure') && !namesAvoided(nameZh, { allergens: [allergen], avoid: [], avoidText: '' }))
        .map((allergen) => `${nameZh}: ${allergen}`));
    expect(missed).toEqual([]);
  });
});
