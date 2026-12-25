import type { FoodOption } from '../foods/food-options.ts';

// What people who train usually eat, shown to the model as examples to follow: with only the rule
// "a staple, a protein food and a vegetable" it put canned tuna on a sweet potato. Put together from
// - 成人肥胖食养指南（2024年版）, spring menus for South China (https://m.thepaper.cn/newsDetail_forward_32981703):
//   egg noodle soup with spinach, pepper beef, carrot and pepper pork, bean sprouts with chicken, steamed fish, 芥蓝
// - a 5-day bodybuilding menu (https://www.berrystreet.co/blog/bodybuilding-meal-plan): oats and eggs,
//   steak, salmon with asparagus, chicken with broccoli, shrimp with peppers, yogurt with strawberries and almonds
// - Cornell Health's quick meals for students
//   (https://health.cornell.edu/sites/health/files/docs/External%20Weblinks/Nutrition_QuickMealIdeas.pdf):
//   what works with only a microwave
// adjusted to the foods the app has. The other dishes are common home cooking in the same pattern.

export interface UsualMeal {
  when: 'breakfast' | 'lunch or dinner' | 'only a microwave' | 'snack';
  title: string;
  /** Chinese names, exactly as in data/usda-zh.csv and data/cn-foods.csv. */
  foods: readonly string[];
}

const meals = (when: UsualMeal['when'], dishes: Record<string, readonly string[]>): UsualMeal[] =>
  Object.entries(dishes).map(([title, foods]) => ({ when, title, foods }));

export const USUAL_MEALS: readonly UsualMeal[] = [
  ...meals('breakfast', {
    燕麦粥配水煮蛋和香蕉: ['燕麦粥', '水煮蛋', '香蕉'],
    煎蛋全麦三明治配牛奶: ['全麦面包', '煎蛋', '番茄（生）', '低脂牛奶 1%'],
    馒头配鸡蛋和豆浆: ['馒头', '水煮蛋', '无糖豆浆'],
    玉米配鸡蛋和牛奶: ['甜玉米（煮熟）', '水煮蛋', '脱脂牛奶'],
    菠菜鸡蛋汤面: ['鸡蛋面（煮熟）', '水煮蛋', '菠菜（煮熟）'],
    花生酱全麦面包配酸奶: ['全麦面包', '花生酱（含盐）', '香蕉', '希腊酸奶（原味，脱脂）'],
    燕麦粥配蓝莓和核桃: ['燕麦粥', '蓝莓', '核桃'],
    燕麦粥配苹果和杏仁: ['燕麦粥', '苹果（带皮）', '杏仁'],
    玉米配鸡胸肉和黄瓜: ['甜玉米（煮熟）', '鸡胸肉（烤）', '黄瓜（生）'],
  }),
  ...meals('lunch or dinner', {
    番茄炒蛋配米饭: ['番茄（生）', '炒蛋', '小白菜（煮熟）', '白米饭'],
    青椒炒牛肉配米饭: ['侧腹牛排（瘦肉，烤）', '青椒（生）', '洋葱（生）', '菜籽油', '白米饭'],
    胡萝卜青椒炒肉配糙米饭: ['猪里脊（烤）', '胡萝卜（生）', '青椒（生）', '菜籽油', '糙米饭'],
    香菇鸡腿配青菜米饭: ['鸡腿肉（烤，去皮）', '香菇（熟）', '小白菜（煮熟）', '菜籽油', '白米饭'],
    豆芽炒鸡丝配糙米饭: ['鸡胸肉（炖煮）', '绿豆芽', '胡萝卜（生）', '菜籽油', '糙米饭'],
    鸡胸肉西兰花配米饭: ['鸡胸肉（烤）', '西兰花（煮熟）', '菜籽油', '白米饭'],
    清蒸鱼配芥蓝米饭: ['鳕鱼（熟）', '芥蓝（熟）', '菜籽油', '白米饭'],
    虾仁炒西葫芦配糙米饭: ['虾（煮熟）', '西葫芦（生）', '红椒（生）', '菜籽油', '糙米饭'],
    三文鱼配芦笋藜麦: ['三文鱼（养殖，熟）', '芦笋（生）', '橄榄油', '藜麦（熟）'],
    牛排配土豆和生菜: ['西冷牛排（瘦肉，烤）', '土豆（烤，带皮）', '罗马生菜（生）', '橄榄油'],
    番茄牛肉意面: ['意面（煮熟）', '牛肉末 90%瘦（炒熟）', '番茄（生）', '洋葱（生）', '橄榄油'],
    鸡丝荞麦面拌黄瓜: ['荞麦面（煮熟）', '鸡胸肉（炖煮）', '黄瓜（生）', '酱油（生抽）'],
    香菇青椒炒豆腐配糙米饭: ['北豆腐（老豆腐）', '香菇（熟）', '青椒（生）', '菜籽油', '糙米饭'],
    肉末豆腐配白菜米饭: ['嫩豆腐', '猪肉末（熟）', '大白菜（生）', '菜籽油', '白米饭'],
    番茄炖牛肉配米饭: ['牛胸肉（瘦肉，炖）', '番茄（生）', '胡萝卜（生）', '白米饭'],
    四季豆炒肉末配米饭: ['四季豆（生）', '猪肉末（熟）', '菜籽油', '白米饭'],
    番茄豆腐配青菜米饭: ['嫩豆腐', '番茄（生）', '小白菜（煮熟）', '菜籽油', '白米饭'],
    烤鸡腿配红薯和菜花: ['鸡腿肉（烤，去皮）', '红薯（烤）', '菜花（生）', '橄榄油'],
  }),
  ...meals('only a microwave', {
    超市烤鸡配米饭和西兰花: ['烤鸡胸肉（超市烤鸡）', '白米饭', '西兰花（煮熟）'],
    超市烤鸡配红薯和生菜: ['烤鸡胸肉（超市烤鸡）', '红薯（烤）', '罗马生菜（生）'],
    微波鸡蛋番茄饭: ['炒蛋', '番茄（生）', '白米饭'],
    熟虾仁配糙米饭和四季豆: ['虾（煮熟）', '糙米饭', '四季豆（生）'],
  }),
  ...meals('snack', {
    希腊酸奶配草莓和杏仁: ['希腊酸奶（原味，脱脂）', '草莓', '杏仁'],
    水煮蛋配苹果: ['水煮蛋', '苹果（带皮）'],
    香蕉蛋白奶昔: ['乳清蛋白粉', '脱脂牛奶', '香蕉'],
  }),
];

/** In the food database, but few users eat them (canned fish is salty): no suggestion of our own. */
export const ONLY_IF_NAMED: readonly string[] = ['水浸金枪鱼罐头', '沙丁鱼罐头（油浸）'];

/** From this many meals of one kind on, only every other one is shown on a day. */
const ENOUGH_FOR_TWO_DAYS = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Only meals of which the user can have every food, so no example names what they are allergic to.
 * The model mostly picks from these, so they take turns by date.
 */
export function usualMealsFor(allowed: readonly FoodOption[], date: string): UsualMeal[] {
  const names = new Set(allowed.map((food) => food.nameZh));
  const possible = USUAL_MEALS.filter((meal) => meal.foods.every((name) => names.has(name)));
  const turn = (Date.parse(date) / DAY_MS) % 2;
  return possible.filter((meal) => {
    const sameKind = possible.filter(({ when }) => when === meal.when);
    return sameKind.length < ENOUGH_FOR_TWO_DAYS || sameKind.indexOf(meal) % 2 === turn;
  });
}
