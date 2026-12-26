import { setLocale, t } from '../i18n';
import { amountLabel, amountSummary, feedbackItems, feedbackSummary, groupBySlot, splitPlate, shareTotal, stepShare, suggestionText, type SuggestionView } from './plate-view';

afterEach(() => setLocale('en'));

const met = { status: 'met' as const, diff: 0 };

describe('groupBySlot', () => {
  it('orders the cells protein, staple, vegetable, other and keeps entry order', () => {
    const groups = groupBySlot([
      { id: 'a', slot: 'other' as const },
      { id: 'b', slot: 'protein' as const },
      { id: 'c', slot: 'protein' as const },
    ]);
    expect(groups.map((g) => [g.slot, g.entries.map((e) => e.id)])).toEqual([
      ['protein', ['b', 'c']],
      ['staple', []],
      ['vegetable', []],
      ['other', ['a']],
    ]);
  });
});

describe('feedbackItems', () => {
  it('says what is short, counts what is over as enough, and hints vegetables, each with its tone', () => {
    setLocale('zh');
    const items = feedbackItems(
      { hasVegetables: false, gap: { kcal: { status: 'over', diff: 120 }, proteinG: { status: 'short', diff: -25 }, carbsG: met, fatG: met } },
      t,
    );
    expect(items).toEqual([
      { text: '蛋白质还差 25 克', tone: 'short' },
      { text: '热量、碳水、脂肪已够', tone: 'met' },
      { text: '全天还没有蔬菜', tone: 'hint' },
    ]);
  });

  it('has no vegetable hint once the day has some', () => {
    const items = feedbackItems({ hasVegetables: true, gap: { kcal: met, proteinG: met, carbsG: met, fatG: met } }, t);
    expect(items.map((i) => i.text)).toEqual(['Calories, Protein, Carbs, Fat: enough']);
  });
});

describe('feedbackSummary', () => {
  const short = (diff: number) => ({ status: 'short' as const, diff });
  const over = (diff: number) => ({ status: 'over' as const, diff });

  it('names what is short without numbers, and leaves calories to the rings', () => {
    setLocale('zh');
    const summary = feedbackSummary({ hasVegetables: false, gap: { kcal: short(-677), proteinG: short(-33), carbsG: short(-94), fatG: met } }, t);
    expect(summary).toEqual({ text: '全天还差：蛋白质 · 碳水 · 蔬菜', tone: 'short' });
  });

  it('names calories when nothing else is short', () => {
    setLocale('zh');
    const summary = feedbackSummary({ hasVegetables: true, gap: { kcal: short(-543), proteinG: met, carbsG: met, fatG: met } }, t);
    expect(summary).toEqual({ text: '全天还差：热量', tone: 'short' });
  });

  it('says nothing when nothing is short, however much is above the target', () => {
    setLocale('zh');
    const gap = { kcal: over(120), proteinG: met, carbsG: met, fatG: over(9) };
    expect(feedbackSummary({ hasVegetables: true, gap }, t)).toBeNull();
    expect(feedbackSummary({ hasVegetables: false, gap }, t)).toEqual({ text: '全天还差：蔬菜', tone: 'short' });
  });

  it('says nothing when the day is on target', () => {
    const gap = { kcal: met, proteinG: met, carbsG: met, fatG: met };
    expect(feedbackSummary({ hasVegetables: true, gap }, t)).toBeNull();
  });
});

describe('splitPlate', () => {
  it('separates the cells with entries from the empty ones, in plate order', () => {
    const entries = [
      { id: 'a', slot: 'vegetable' as const },
      { id: 'b', slot: 'protein' as const },
      { id: 'c', slot: 'protein' as const },
    ];
    const { filled, missing } = splitPlate(entries);
    expect(filled.map((c) => [c.slot, c.entries.map((e) => e.id)])).toEqual([
      ['protein', ['b', 'c']],
      ['vegetable', ['a']],
    ]);
    expect(missing).toEqual(['staple', 'other']);
  });
});

describe('amountLabel', () => {
  afterEach(() => setLocale('zh'));

  it('counts portions in Chinese, and keeps a label it cannot translate', () => {
    setLocale('zh');
    expect(amountLabel(2, 'p', '1 cup, sliced', t)).toBe('2 杯切片');
    expect(amountLabel(2, 'p', '1 碗', t)).toBe('2 × 1 碗');
    expect(amountLabel(2, 'p', null, t)).toBe('2 份');
    expect(amountLabel(150, null, null, t)).toBe('150 克');
  });

  it("keeps USDA's own label in English", () => {
    setLocale('en');
    expect(amountLabel(2, 'p', '1 cup, sliced', t)).toBe('2 × 1 cup, sliced');
  });
});

describe('amountSummary', () => {
  it('adds the grams to a portion, and does not repeat them for grams', () => {
    setLocale('zh');
    const ear = { id: 'p', label: '1 ear small (5-1/2" to 6-1/2" long)', grams: 89 };
    expect(amountSummary({ kind: 'portion', portion: ear }, { quantity: 2, grams: 178 }, t)).toBe('2 根小的 · 178 克');
    expect(amountSummary({ kind: 'grams' }, { quantity: 80, grams: 80 }, t)).toBe('80 克');
  });
});

describe('suggestionText', () => {
  const name = (item: { name: string; nameZh: string | null }) => item.nameZh ?? item.name;
  const base = { name: 'Egg, whole, cooked, hard-boiled', nameZh: '水煮蛋', portionId: 'p', portionLabel: '1 large' };

  it('describes an addition with what it brings', () => {
    setLocale('zh');
    const add = {
      ...base,
      kind: 'add',
      reason: 'protein',
      foodId: 'usda-1',
      quantity: 3,
      change: { kcal: 232.5, proteinG: 18.87, carbsG: 1.68, fatG: 15.9 },
    } as SuggestionView;
    expect(suggestionText(add, name, t)).toEqual({ action: '加 3 个大的 水煮蛋', effect: '+19 克蛋白质' });
  });

  it('says how much fat a fat food brings', () => {
    setLocale('zh');
    const add = {
      name: 'Avocados, raw, all commercial varieties',
      nameZh: '牛油果',
      kind: 'add',
      reason: 'fat',
      foodId: 'usda-2',
      portionId: 'p',
      portionLabel: '1 avocado, NS as to Florida or California',
      quantity: 0.5,
      change: { kcal: 160.8, proteinG: 2.01, carbsG: 8.57, fatG: 14.73 },
    } as SuggestionView;
    expect(suggestionText(add, name, t)).toEqual({ action: '加 0.5 个 牛油果', effect: '+15 克脂肪' });
  });
});

describe('suggestionText for a top-up', () => {
  it('reads "加到" with the amount after the change', () => {
    setLocale('zh');
    const more = {
      name: 'Rice, white, long-grain, regular, enriched, cooked',
      nameZh: '白米饭',
      kind: 'adjust',
      reason: 'staple',
      entryId: 'e1',
      portionId: 'p',
      portionLabel: '1 cup',
      quantity: 1.5,
      change: { kcal: 102.7, proteinG: 2.1, carbsG: 22.25, fatG: 0.2 },
    } as SuggestionView;
    expect(suggestionText(more, (i) => i.nameZh ?? i.name, t)).toEqual({ action: '白米饭 加到 1.5 杯', effect: '+22 克碳水' });
  });
});

describe('meal shares', () => {
  const shares = { breakfast: 25, lunch: 30, dinner: 30, snack: 15 };

  it('steps by 5 within 0–100', () => {
    expect(stepShare(shares, 'lunch', 1)).toEqual({ ...shares, lunch: 35 });
    expect(stepShare({ ...shares, snack: 0 }, 'snack', -1)).toEqual({ ...shares, snack: 0 });
    expect(stepShare({ ...shares, dinner: 100 }, 'dinner', 1).dinner).toBe(100);
  });

  it('totals the four meals', () => {
    expect(shareTotal(shares)).toBe(100);
    expect(shareTotal(stepShare(shares, 'lunch', 1))).toBe(105);
  });
});
