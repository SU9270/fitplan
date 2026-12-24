import type { ReviewFood } from '../diary/api-types';
import { addOrReplace, changeAmount, missingCount, removeRow, reviewItems, reviewTotal, rowsFrom, type ReviewRow } from './review';

const cup = { id: 'cup', label: '1 cup', grams: 158 };
const food = (id: string, kcal: number | null, extra: Partial<ReviewFood> = {}): ReviewFood => ({
  id,
  source: 'usda',
  name: id,
  nameZh: null,
  slot: 'other',
  per100g: { kcal, proteinG: 1, carbsG: 1, fatG: 1 },
  portions: [],
  usual: { portionId: null, portionLabel: null, quantity: 100, grams: 100 },
  ...extra,
});
const rice = food('rice', 130, { portions: [cup], usual: { portionId: 'cup', portionLabel: '1 cup', quantity: 1, grams: 158 } });
const beef = food('beef', 200, { usual: { portionId: null, portionLabel: null, quantity: 120, grams: 120 } });

const rows = () => rowsFrom([{ name: '白米饭', food: rice }, { name: '老干妈', food: null }, { name: '牛肉', food: beef }]);
const keyOf = (list: readonly ReviewRow[], index: number) => list[index]?.key ?? 'none';

describe('the review of a recognised meal', () => {
  it('starts every food with its usual amount and logs only foods we have', () => {
    const list = rows();
    expect(reviewItems(list)).toEqual([
      { foodId: 'rice', portionId: 'cup', quantity: 1 },
      { foodId: 'beef', portionId: null, quantity: 120 },
    ]);
    expect(missingCount(list)).toBe(1);
    expect(reviewTotal(list)).toEqual({ kcal: Math.round(1.3 * 158 + 240), unknown: false });
  });

  it('follows a changed amount', () => {
    const list = rows();
    const changed = changeAmount(list, keyOf(list, 0), { unit: { kind: 'grams' }, quantity: '200' });
    expect(reviewItems(changed)?.[0]).toEqual({ foodId: 'rice', portionId: null, quantity: 200 });
    expect(reviewTotal(changed).kcal).toBe(500);
  });

  it.each(['', '0', 'abc', '99999'])('cannot be saved while an amount is %j', (quantity) => {
    const list = rows();
    const changed = changeAmount(list, keyOf(list, 0), { unit: { kind: 'grams' }, quantity });
    expect(reviewItems(changed)).toBeNull();
    expect(reviewTotal(changed).kcal).toBe(240);
  });

  it('puts a picked food where the old one was, with its own usual amount', () => {
    const list = rows();
    const replaced = addOrReplace(list, keyOf(list, 1), beef);
    expect(reviewItems(replaced)?.map((i) => i.foodId)).toEqual(['rice', 'beef', 'beef']);
    expect(missingCount(replaced)).toBe(0);
    expect(reviewItems(addOrReplace(list, keyOf(list, 0), beef))?.[0]).toEqual({ foodId: 'beef', portionId: null, quantity: 120 });
  });

  it('adds a food at the end, and removes one', () => {
    const list = rows();
    const added = addOrReplace(list, null, beef);
    expect(added).toHaveLength(4);
    expect(new Set(added.map((r) => r.key)).size).toBe(4);
    expect(reviewItems(removeRow(added, keyOf(added, 0)))?.map((i) => i.foodId)).toEqual(['beef', 'beef']);
  });

  it('has nothing to save when no food is left', () => {
    expect(reviewItems(rowsFrom([{ name: '老干妈', food: null }]))).toEqual([]);
  });

  it('says when a food has no calorie data instead of counting it as 0', () => {
    expect(reviewTotal(rowsFrom([{ name: 'x', food: food('x', null) }]))).toEqual({ kcal: 0, unknown: true });
  });
});
