import { describe, expect, it } from 'vitest';
import cnFoods from '../data/cn-foods.csv?raw';
import usdaZh from '../data/usda-zh.csv?raw';
import { ONLY_IF_NAMED, USUAL_MEALS, usualMealsFor } from '../src/assistant/usual-meals';
import { assistantFood, splitFoods } from '../src/assistant/food-rules';
import { foodOptions } from '../src/foods/food-options';
import { csvRecords } from '../src/foods/csv';

const listed = [usdaZh, cnFoods].flatMap((file) => [...csvRecords(file)]).map((row) =>
  // The files hold no category; as a vegetable no food is left out for being raw, so the tests look at that themselves.
  assistantFood({ id: row.name_zh!, nameZh: row.name_zh!, category: 'Vegetables and Vegetable Products', aliases: null, contains: row.contains || null }),
);
const OPTIONS = foodOptions(listed);
const byName = new Map(OPTIONS.map((food) => [food.nameZh, food]));
const DAYS = ['2026-12-24', '2026-12-25'];
const mealsWithout = (allergens: Parameters<typeof splitFoods>[1]['allergens'], avoidText = '', date = DAYS[0]!) =>
  usualMealsFor(splitFoods(OPTIONS, { allergens, avoid: [], avoidText }).allowed, date);

describe('usual meals', () => {
  it('are made of foods the app has, cooked where that matters', () => {
    const names = [...USUAL_MEALS.flatMap((meal) => meal.foods), ...ONLY_IF_NAMED];
    expect(names.filter((name) => !byName.has(name))).toEqual([]);
    expect(names.filter((name) => /(?:肉|排|鱼|虾|蛋|米|面|麦).*（.*(?:生|干)/.test(name))).toEqual([]);
  });

  it('have a title without numbers that fits on a card, and no two are the same', () => {
    const titles = USUAL_MEALS.map((meal) => meal.title);
    expect(titles.filter((title) => title.length > 20 || /\d/.test(title))).toEqual([]);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(USUAL_MEALS.map((meal) => [...meal.foods].sort().join())).size).toBe(USUAL_MEALS.length);
  });

  it('vary: no vegetable or protein food is in more than a quarter of the lunches and dinners', () => {
    const dishes = USUAL_MEALS.filter((meal) => meal.when === 'lunch or dinner');
    const often = [...new Set(dishes.flatMap((meal) => meal.foods))].filter((name) => dishes.filter((meal) => meal.foods.includes(name)).length > dishes.length / 4);
    expect(often.filter((name) => !/米饭|油/.test(name))).toEqual([]);
  });

  it('never use the foods that are only for users who name them', () => {
    expect(USUAL_MEALS.filter((meal) => meal.foods.some((name) => ONLY_IF_NAMED.includes(name)))).toEqual([]);
  });

  it('change from day to day, so the model does not suggest the same dishes every evening', () => {
    const [today, tomorrow] = DAYS.map((date) => mealsWithout([], '', date).filter((meal) => meal.when === 'lunch or dinner'));
    expect(today!.filter((meal) => tomorrow!.includes(meal))).toEqual([]);
    expect(today!.length + tomorrow!.length).toBe(USUAL_MEALS.filter((meal) => meal.when === 'lunch or dinner').length);
    expect(mealsWithout([], '', '2026-12-26')).toEqual(mealsWithout([], '', DAYS[0]));
  });

  it('leave out every meal with a food the user cannot have', () => {
    for (const allergen of ['egg', 'milk', 'fish', 'shellfish', 'soy', 'wheat', 'peanut', 'tree_nut', 'sesame'] as const) {
      const foods = DAYS.flatMap((date) => mealsWithout([allergen], '', date)).flatMap((meal) => meal.foods);
      expect(foods.filter((name) => byName.get(name)!.contains?.some((label) => label === allergen || label === 'unsure'))).toEqual([]);
    }
  });

  it.each(DAYS)('leave a choice with any single allergy, with milk and egg together, and for vegetarians (%s)', (date) => {
    const count = (meals: typeof USUAL_MEALS, when: string) => meals.filter((meal) => meal.when === when).length;
    for (const allergens of [['egg'], ['milk'], ['fish'], ['shellfish'], ['soy'], ['wheat'], ['peanut'], ['tree_nut'], ['sesame'], ['milk', 'egg']] as const) {
      const meals = mealsWithout([...allergens], '', date);
      expect([allergens, count(meals, 'breakfast') >= 2, count(meals, 'lunch or dinner') >= 4]).toEqual([allergens, true, true]);
    }
    expect(count(mealsWithout([], '我吃素', date), 'lunch or dinner')).toBeGreaterThanOrEqual(2);
  });
});
