import type { ReviewFood } from '../diary/api-types';
import { currentMeal, deliverFood, forgetFoodRequest, forgetMeal, requestFood, setCurrentMeal } from './hand-over';

const food = (id: string) => ({ id }) as ReviewFood;
const page = (focused: boolean) => ({ isFocused: () => focused });

it('hands the food to the row that asked, once', () => {
  const got: string[] = [];
  requestFood((f) => got.push(f.id));
  expect(deliverFood(food('rice'), page(true))).toBe(true);
  deliverFood(food('egg'), page(true));
  expect(got).toEqual(['rice']);
});

it('drops a food that arrives after the user left the page, also when another row asks by then', () => {
  const got: string[] = [];
  requestFood(() => got.push('row A'));
  requestFood((f) => got.push(`row B: ${f.id}`));
  expect(deliverFood(food('for row A'), page(false))).toBe(false);
  expect(got).toEqual([]);
  expect(deliverFood(food('egg'), page(true))).toBe(true);
  expect(got).toEqual(['row B: egg']);
});

it('calls nothing once the page that asked is gone', () => {
  const got: string[] = [];
  requestFood((f) => got.push(f.id));
  forgetFoodRequest();
  deliverFood(food('rice'), page(true));
  expect(got).toEqual([]);
});

it('keeps the foods of a card opened while the page of the last one is still closing', () => {
  const first = [food('rice')];
  const second = [food('egg')];
  setCurrentMeal(first);
  setCurrentMeal(second);
  forgetMeal(first);
  expect(currentMeal()).toBe(second);
  forgetMeal(second);
  expect(currentMeal()).toBeNull();
});
