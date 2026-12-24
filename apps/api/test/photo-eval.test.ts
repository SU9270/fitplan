import { describe, expect, it } from 'vitest';
import { resolveAnswers, scorePhoto, summarize, verdict, type EvalFood, type ModelSummary, type PhotoAnswer, type PhotoScore } from '../scripts/photo-eval/score';

const food = (nameZh: string, aliases: string[] = []): EvalFood => ({ id: nameZh, nameZh, aliases });
const foods = [
  food('白米饭', ['米饭', 'rice']),
  food('短粒白米饭', ['米饭', '寿司米']),
  food('番茄（生）', ['西红柿']),
  food('炒蛋'),
  food('菜籽油'),
  food('大豆油'),
  food('酱油（生抽）', ['酱油']),
];
const resolve = (...rows: string[]) => resolveAnswers(['photo,food', ...rows].join('\n'), foods);
const answer = (...rows: string[]): PhotoAnswer => {
  const { photos, problems } = resolve(...rows.map((r) => `1.jpg,${r}`));
  expect(problems).toEqual([]);
  return photos[0]!;
};
const item = (foodId: string | null, name = foodId ?? '?') => ({ foodId, name });

describe('resolveAnswers', () => {
  it('finds foods by exact name, unique alias or alternatives, and groups them by photo', () => {
    const { photos, problems } = resolve('1.jpg,白米饭', '1.jpg,西红柿', '2.jpg,短粒白米饭|白米饭', '2.jpg,?老干妈|辣酱');
    expect(problems).toEqual([]);
    expect(photos).toEqual([
      {
        photo: '1.jpg',
        foods: [
          { label: '白米饭', ids: ['白米饭'] },
          { label: '番茄（生）', ids: ['番茄（生）'] },
        ],
      },
      {
        photo: '2.jpg',
        foods: [
          { label: '短粒白米饭', ids: ['短粒白米饭', '白米饭'] },
          { label: '老干妈', ids: [], alsoCalled: ['辣酱'] },
        ],
      },
    ]);
  });

  it('accepts any cooking oil for a cooking oil', () => {
    expect(answer('大豆油').foods[0]?.ids.sort()).toEqual(['大豆油', '菜籽油'].sort());
  });

  it('counts a food written on two rows once, because the model lists each food once', () => {
    expect(answer('番茄（生）', '菜籽油', '番茄（生）', '大豆油', '?老干妈', '?老干妈').foods).toEqual([
      { label: '番茄（生）', ids: ['番茄（生）'] },
      { label: '菜籽油', ids: ['菜籽油', '大豆油'] },
      { label: '老干妈', ids: [] },
    ]);
  });

  it('reports every unclear name with its row', () => {
    const { problems } = resolve('1.jpg,米饭', '1.jpg,米反', ',炒蛋');
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/row 2.*米饭.*白米饭.*短粒白米饭/);
    expect(problems[1]).toMatch(/row 3.*米反/);
    expect(problems[2]).toMatch(/row 4.*photo/);
  });
});

describe('scorePhoto', () => {
  it('counts main foods without oil', () => {
    const score = scorePhoto(answer('白米饭|短粒白米饭', '炒蛋', '菜籽油'), [item('短粒白米饭'), item('番茄（生）'), item('大豆油')], foods);
    expect(score).toEqual({ mainTotal: 2, mainRight: 1, missed: ['炒蛋'], extra: ['番茄（生）'], acceptedUnlisted: [] });
  });

  it('wants "not in the list" for a food the library lacks, one for one', () => {
    const truth = answer('白米饭', '?老干妈|辣酱', '?粉丝');
    expect(scorePhoto(truth, [item('白米饭'), item(null, '辣酱')], foods)).toMatchObject({ mainTotal: 3, mainRight: 2, missed: ['粉丝'] });
    // A similar food in its place is wrong.
    expect(scorePhoto(truth, [item('白米饭'), item('番茄（生）')], foods)).toMatchObject({ mainRight: 1, extra: ['番茄（生）'] });
  });

  it('does not reward calling a listed food unlisted', () => {
    // "米饭" is a name of a listed food, so it is a failed lookup and not the 杂粮饭 on the plate.
    const score = scorePhoto(answer('白米饭', '?杂粮饭'), [item(null, '米饭')], foods);
    expect(score).toMatchObject({ mainTotal: 2, mainRight: 0, missed: ['白米饭', '杂粮饭'], extra: ['米饭'] });
  });

  it('shows which unlisted name was accepted', () => {
    expect(scorePhoto(answer('?老干妈|辣酱'), [item(null, '辣椒酱')], foods).acceptedUnlisted).toEqual(['老干妈 = 辣椒酱']);
  });

  it('does not take one unlisted food for another', () => {
    // From a real photo: the pickles were not recognised, the beef was not found in the list.
    const score = scorePhoto(answer('炒蛋', '?腌菜'), [item(null, '炒牛肉条')], foods);
    expect(score).toEqual({ mainTotal: 2, mainRight: 0, missed: ['炒蛋', '腌菜'], extra: ['炒牛肉条'], acceptedUnlisted: [] });
  });

  it('pairs unlisted foods with the closest name, in any order', () => {
    const truth = answer('?咖喱酱汁', '?零度可乐', '?杂粮饭');
    const score = scorePhoto(truth, [item(null, '无糖可乐'), item(null, '杂粮紫米饭'), item(null, '咖喱块')], foods);
    expect(score).toMatchObject({ mainRight: 3, missed: [], extra: [] });
    expect(score.acceptedUnlisted).toEqual(['咖喱酱汁 = 咖喱块', '零度可乐 = 无糖可乐', '杂粮饭 = 杂粮紫米饭']);
  });

  it('matches the pickiest row first', () => {
    const truth = answer('炒蛋|白米饭', '白米饭');
    expect(scorePhoto(truth, [item('白米饭'), item('炒蛋')], foods)).toMatchObject({ mainTotal: 2, mainRight: 2, missed: [] });
  });

  it('does not count seasonings, which the model is told to leave out', () => {
    expect(scorePhoto(answer('白米饭', '酱油'), [item('白米饭')], foods)).toMatchObject({ mainTotal: 1, mainRight: 1 });
  });

  it('scores an unrecognised photo as all wrong', () => {
    expect(scorePhoto(answer('白米饭', '炒蛋'), [], foods)).toMatchObject({ mainTotal: 2, mainRight: 0 });
  });
});

describe('summarize', () => {
  const run = (over: Partial<PhotoScore>, ms = 1000) => ({
    score: { mainTotal: 10, mainRight: 8, missed: [], extra: ['x'], acceptedUnlisted: [], ...over },
    ms,
    usage: { input: 5000, output: 1000 },
  });
  const price = { input: 2, output: 10 };

  it('takes the hit rate over all foods, the median time and the cost of 1000 photos', () => {
    const summary = summarize([run({ mainTotal: 2, mainRight: 1 }, 1000), run({}, 4000), run({}, 3000)], price);
    expect(summary.hitRate).toBeCloseTo(17 / 22, 9);
    expect(summary.medianMs).toBe(3000);
    // 5000 × $2 + 1000 × $10 per million = $0.02 a photo.
    expect(summary.usdPer1000).toBeCloseTo(20, 9);
    expect(summary).toMatchObject({ photos: 3, extraPerPhoto: 1 });
  });

  it('passes exactly at the limits and fails just beyond either', () => {
    expect(summarize([run({}, 10_000)], price).passed).toBe(true);
    expect(summarize([run({ mainRight: 7 }, 10_000)], price).passed).toBe(false);
    expect(summarize([run({}, 10_001)], price).passed).toBe(false);
  });

  it('cannot pass without photos', () => {
    expect(summarize([], price)).toMatchObject({ photos: 0, passed: false });
  });
});

describe('verdict', () => {
  const summary = (over: Partial<ModelSummary>): ModelSummary => ({
    photos: 20,
    hitRate: 0.9,
    extraPerPhoto: 0,
    medianMs: 5000,
    usdPer1000: 1,
    passed: true,
    ...over,
  });

  it('picks the cheapest model that passes', () => {
    const models = new Map([
      ['big', summary({ usdPer1000: 40 })],
      ['middle', summary({ usdPer1000: 20 })],
      ['small', summary({ usdPer1000: 1, passed: false })],
    ]);
    expect(verdict(models)).toEqual({ kind: 'passes', model: 'middle' });
    expect(verdict(new Map([['small', summary({ passed: false })]]))).toEqual({ kind: 'none' });
  });

  it('needs 20 photos', () => {
    expect(verdict(new Map([['a', summary({ photos: 19 })]]))).toEqual({ kind: 'too_few_photos', photos: 19, needed: 20 });
  });
});
