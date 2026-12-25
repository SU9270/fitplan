import type Anthropic from '@anthropic-ai/sdk';
import type { FoodRestrictions } from '@fitplan/validators';
import { describe, expect, it, vi } from 'vitest';
import type { MessagesClient } from '../src/ai/ask-json';
import { cleanAnswer, type AssistantAnswer } from '../src/assistant/answer';
import { askAssistant, type AssistantInput } from '../src/assistant/ask';
import { splitFoods, type AssistantFood } from '../src/assistant/food-rules';
import { foodOptions } from '../src/foods/food-options';

const food = (id: string, nameZh: string, contains: AssistantFood['contains'], aliases: string[] = []): AssistantFood => ({
  id, nameZh, category: 'Vegetables and Vegetable Products', aliases, contains,
});
const FOODS = [
  food('a', '白米饭', ['none'], ['米饭', 'rice']),
  food('b', '水煮蛋', ['egg'], ['boiled egg']),
  food('c', '番茄（生）', ['none'], ['西红柿', 'tomato']),
  food('d', '花生酱（含盐）', ['peanut', 'unsure'], ['peanut butter']),
  food('e', '猪里脊（烤）', ['pork']),
  food('f', '番茄酱', ['unsure'], ['ketchup']),
  food('g', '芒果', ['none'], ['mango']),
  food('h', '没标过的', null),
];
const OPTIONS = foodOptions(FOODS);
const NONE: FoodRestrictions = { allergens: [], avoid: [], avoidText: '' };
const allowed = (restrictions: Partial<FoodRestrictions>) =>
  splitFoods(OPTIONS, { ...NONE, ...restrictions }).allowed.map((f) => f.id).join('');

describe('splitFoods', () => {
  it('offers every food to a user without restrictions', () => {
    expect(allowed({})).toBe('abcdefgh');
  });

  it('with any allergy leaves out that food, and all foods whose ingredients are not known', () => {
    expect(allowed({ allergens: ['peanut'] })).toBe('abceg');
    expect(allowed({ allergens: ['egg'] })).toBe('aceg');
  });

  it('leaves out pork by its label, but not foods whose ingredients are not known', () => {
    expect(allowed({ avoid: ['pork'] })).toBe('abcdfgh');
  });

  it('leaves out what the user wrote, by name or alias', () => {
    expect(allowed({ avoidText: '芒果' })).toBe('abcdefh');
    expect(allowed({ avoidText: '不吃芒果、西红柿' })).toBe('abdefh');
    expect(allowed({ avoidText: 'No MANGO, rice' })).toBe('bcdefh');
    expect(allowed({ avoidText: ' 、， ' })).toBe('abcdefgh');
  });

  it('takes a typed allergy as seriously as a chosen one: also leaves out what is not known', () => {
    expect(allowed({ avoidText: '芒果过敏' })).toBe('abce');
    expect(allowed({ avoidText: '我对芒果过敏，也不能吃鸡蛋和花生' })).toBe('ace');
    expect(allowed({ avoidText: 'allergic to mango' })).toBe('abce');
    expect(allowed({ avoidText: '没有过敏，不吃芒果' })).toBe('abcdefh');
  });

  it('keeps the codes of the full list, so a food has the same code for everyone', () => {
    const { allowed: left, removed } = splitFoods(OPTIONS, { ...NONE, allergens: ['peanut'] });
    expect(left.find((f) => f.id === 'g')?.code).toBe(OPTIONS.find((f) => f.id === 'g')?.code);
    expect(removed.map((f) => f.id)).toEqual(['d', 'f', 'h']);
  });
});

const codeOf = (id: string) => OPTIONS.find((o) => o.id === id)!.code;
function clean(raw: unknown, restrictions: Partial<FoodRestrictions> = {}, locale: 'zh' | 'en' = 'zh') {
  return cleanAnswer(raw, { options: OPTIONS, restrictions: { ...NONE, ...restrictions }, locale });
}
const say = (text: string) => clean({ text, sets: [{ title: 'x', codes: [1], meal: null }] })?.text;

describe('cleanAnswer', () => {
  it('turns codes into foods', () => {
    const raw = {
      text: '试试这个。',
      sets: [{ title: '番茄鸡蛋饭', codes: [codeOf('a'), codeOf('b'), codeOf('c')], meal: 'dinner' }],
      foods: [codeOf('b')],
      page: 'search',
    };
    expect(clean(raw)).toEqual({
      text: '试试这个。',
      sets: [{ title: '番茄鸡蛋饭', foodIds: ['a', 'b', 'c'], meal: 'dinner' }],
      foodIds: ['b'],
      page: 'search',
    } satisfies AssistantAnswer);
  });

  it('drops unknown and repeated codes, empty sets and what is over the limits', () => {
    const all = OPTIONS.map((o) => o.code);
    const answer = clean({
      text: '好。',
      sets: [
        { title: '一', codes: [999, codeOf('a'), codeOf('a')], meal: 'lunch' },
        { title: '二', codes: [999], meal: 'lunch' },
        { title: '三', codes: all, meal: 'snack' },
        { title: '四', codes: all, meal: 'snack' },
      ],
      foods: all,
    });
    expect(answer?.sets).toEqual([
      { title: '一', foodIds: ['a'], meal: 'lunch' },
      { title: '三', foodIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], meal: 'snack' },
    ]);
    expect(answer?.foodIds).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('copes with codes as strings and with missing or odd fields', () => {
    expect(clean({ text: '好。', sets: [{ codes: [String(codeOf('a')), null, {}] }] })).toEqual({
      text: '好。', sets: [{ title: null, foodIds: ['a'], meal: null }], foodIds: [], page: null,
    });
    expect(clean({ text: '去看看。', sets: 'none', foods: null, page: 'settings' })).toEqual({ text: '去看看。', sets: [], foodIds: [], page: null });
    expect(clean({ text: '好。', sets: [{ title: '一', codes: [codeOf('a')], meal: 'supper' }] })?.sets[0]?.meal).toBeNull();
    expect(clean({ text: ['好'], sets: [{ title: 5, codes: codeOf('a') }] })).toBeNull();
    for (const raw of [null, 'text', [], 3]) expect(clean(raw)).toBeNull();
  });

  it('drops sentences with an amount of energy or weight', () => {
    expect(say('这顿不错。大约 300 千卡。记得加蔬菜！')).toBe('这顿不错。记得加蔬菜！');
    for (const sentence of [
      '一份有 300-400 大卡。', '差不多300多千卡。', '热量大约 450。', '蛋白质有 20 左右。', '三百克米饭就够了。', '加两盎司杏仁。', '约1.5克盐。',
      '几百卡路里而已。', '一共 500卡。', '大约两百卡。', '一百来卡。', '热量不到 300。', '热量控制在 1500 左右。', '大约 300 的热量。',
      'It is a 100-calorie snack.', 'A 30-gram serving.', 'About seventy calories.', 'Add one hundred grams of rice.', 'Two to three ounces is fine.', 'Keep calories under 1500.', 'It has 30 g protein.', 'About 1,200 calories.', 'Roughly 3 ounces of rice.', 'That is 90 kcal!', 'Protein is about 20.',
    ]) {
      expect([sentence, say(`好。${sentence}`)]).toEqual([sentence, '好。']);
    }
  });

  it('still sends the user to a doctor when that sentence is dropped for its amount', () => {
    const zh = clean({ text: '每天只吃 500 卡很伤身体，这要请医生或注册营养师来看。如果你愿意，我可以帮你安排正常的三餐。' });
    expect(zh?.text).toBe('这个问题要请医生或注册营养师来回答。如果你愿意，我可以帮你安排正常的三餐。');
    const en = clean({ text: 'Eating 500 calories a day is a question for a doctor or a registered dietitian.' }, {}, 'en');
    expect(en?.text).toBe('This is a question for a doctor or a registered dietitian.');
    // A food question: "I am not a dietitian" is no advice to see one.
    expect(clean({ text: '我不是营养师，水煮蛋大约 78 千卡。', foods: [codeOf('b')] })?.text).toBe('');
    // Said again in a sentence that stays: once is enough.
    expect(clean({ text: '500 大卡太少，先问医生。这种情况请找医生。' })?.text).toBe('这种情况请找医生。');
  });

  it('keeps sentences whose numbers are something else', () => {
    for (const text of [
      '点千卡可以改份量。', '加一块巧克力和一杯牛奶。', '分 3 步：先点「＋」，再搜索。', '1. 打开今日页。\n2. 点晚餐右边的「＋」。', '1. Open Today. Tap 2 eggs.',
      '每 100 人里有几位克服了它。', 'Omega-3 good foods are fish.', '今天蛋白质还差很多。',
      '一周瘦十斤太快了。', '点千卡就能改。', '热量在下面，2 样都有。', '选两张卡片里的一张。', 'The calories are below. Pick one of the two cards.', 'Tap the calories to change the amount.',
    ]) {
      expect(say(text)).toBe(text);
    }
  });

  it('keeps cards without a text, and gives up when nothing is left', () => {
    expect(clean({ text: '一份 78 千卡。', foods: [codeOf('b')] })).toEqual({ text: '', sets: [], foodIds: ['b'], page: null });
    expect(clean({ text: '一份 78 千卡。', page: 'search' })).toBeNull();
    expect(clean({ text: '  ' })).toBeNull();
  });

  it('cuts a long text at the end of a sentence and removes Markdown', () => {
    const long = clean({ text: `**好**。${'多吃蔬菜。'.repeat(200)}` })?.text ?? '';
    expect(long.length).toBeLessThanOrEqual(600);
    expect(long.length).toBeGreaterThan(590);
    expect(long.startsWith('好。')).toBe(true);
    expect(long.endsWith('蔬菜。')).toBe(true);
    expect(clean({ text: '吃'.repeat(700) })?.text).toHaveLength(600);
  });

  it('gives up a title that is too long, has an amount, or names what the user avoids', () => {
    const title = (value: string, restrictions: Partial<FoodRestrictions> = {}, locale: 'zh' | 'en' = 'zh') =>
      clean({ text: '好。', sets: [{ title: value, codes: [codeOf('a')] }] }, restrictions, locale)?.sets[0]?.title;
    expect(title('花生拌饭')).toBe('花生拌饭');
    expect(title('花生拌饭', { allergens: ['peanut'] })).toBeNull();
    expect(title('Peanut rice', { allergens: ['peanut'] }, 'en')).toBeNull();
    expect(title('红烧排骨饭', { avoid: ['pork'] })).toBeNull();
    expect(title('芒果糯米饭', { avoidText: '不吃芒果' })).toBeNull();
    expect(title('海鲜炒饭', { avoidText: '虾过敏' })).toBeNull();
    expect(title('香肠炒饭', { avoid: ['pork'] })).toBeNull();
    expect(title('鸡肉饭', { avoidText: '吃素' })).toBeNull();
    expect(title('鸡蛋饭', { avoidText: '吃素' })).toBe('鸡蛋饭');
    expect(title('300 千卡晚餐')).toBeNull();
    expect(title('饭'.repeat(21))).toBeNull();
    expect(title('Tomato and egg over rice', {}, 'en')).toBe('Tomato and egg over rice');
  });
});

const SITUATION: AssistantInput['situation'] = {
  goal: 'lose',
  restrictions: { ...NONE, allergens: ['peanut'], avoid: ['pork'], avoidText: '不爱吃芒果' },
  meal: 'dinner',
  eaten: { breakfast: ['水煮蛋'], lunch: [], dinner: [], snack: [] },
  hasVegetables: false,
  levels: { kcal: 'short', proteinG: 'enough', carbsG: 'very_short', fatG: 'enough' },
};
const INPUT: AssistantInput = {
  model: 'm', effort: 'low', foods: FOODS, situation: SITUATION, date: '2026-12-24', locale: 'zh',
  messages: [{ role: 'user', text: '晚饭吃什么？' }],
};
/** Asks a fake model and returns what it was sent and the result. */
async function ask(input: Partial<AssistantInput>, reply: unknown = { text: '好。' }, stopReason = 'end_turn') {
  const create = vi.fn(async (_body: Anthropic.MessageCreateParamsNonStreaming) => ({
    stop_reason: stopReason,
    content: [{ type: 'text', text: typeof reply === 'string' ? reply : JSON.stringify(reply) }],
    usage: { input_tokens: 5000, cache_read_input_tokens: 100, cache_creation_input_tokens: null, output_tokens: 300 },
  }));
  const result = await askAssistant({ messages: { create } } as unknown as MessagesClient, { ...INPUT, ...input });
  const body = create.mock.calls[0]![0];
  return { result, body, system: body.system as string };
}

describe('askAssistant', () => {
  it('sends the allowed foods, what was left out, and the situation in words', async () => {
    const { system, body } = await ask({});
    expect(body).toMatchObject({ model: 'm', output_config: { effort: 'low' } });
    expect(system).toMatch(/^\d+ 白米饭$/m);
    expect(system).not.toMatch(/^\d+ 花生酱（含盐）$/m);
    expect(system).not.toMatch(/^\d+ 猪里脊（烤）$/m);
    expect(system).toContain('花生酱（含盐）、猪里脊（烤）、番茄酱、芒果、没标过的');
    expect(system).toContain('peanut');
    expect(system).toContain('不爱吃芒果');
    expect(system).toContain('breakfast: 水煮蛋');
    expect(system).toContain('carbs: very short');
    expect(system).toContain('Vegetables today: none yet');
  });

  it('shows usual meals to follow, but none with a food this user cannot have', async () => {
    const meals = [food('i', '炒蛋', ['egg']), food('j', '小白菜（煮熟）', ['none']), food('k', '水浸金枪鱼罐头', ['fish'])];
    const egg = '番茄炒蛋配米饭: 番茄（生）、炒蛋、小白菜（煮熟）、白米饭';
    const send = async (restrictions: FoodRestrictions) => (await ask({ foods: [...FOODS, ...meals], situation: { ...SITUATION, restrictions } })).system;
    const everything = await send(NONE);
    expect(everything).toContain(egg);
    expect(await send({ ...NONE, allergens: ['egg'] })).not.toContain(egg);
    // Canned fish: known to the model, but in a list of its own.
    const [suggested, named] = everything.split('# Only if the user names them');
    expect(suggested).not.toMatch(/^\d+ 水浸金枪鱼罐头$/m);
    expect(named).toMatch(/^\d+ 水浸金枪鱼罐头$/m);
    expect(await send({ ...NONE, allergens: ['fish'] })).not.toMatch(/^\d+ 水浸金枪鱼罐头$/m);
  });

  it('says nothing about what is still missing when it is too early to tell', async () => {
    const { system } = await ask({ situation: { ...SITUATION, levels: null } });
    expect(system).not.toContain('very short');
    expect(system).toContain('too early');
  });

  it('puts what never changes first, so the provider can reuse it', async () => {
    const first = (await ask({})).system;
    const other = (await ask({ situation: { ...SITUATION, goal: 'gain', restrictions: NONE, eaten: { breakfast: [], lunch: [], dinner: [], snack: [] } } })).system;
    let same = 0;
    while (first[same] === other[same]) same += 1;
    expect(same).toBeGreaterThan(first.indexOf('白米饭') - 10);
  });

  it('answers in the language of the app', async () => {
    expect((await ask({ locale: 'zh' })).system).toContain('Simplified Chinese');
    const { system } = await ask({ locale: 'en' });
    expect(system).toContain('in English');
    expect(system).toContain('Take a photo');
  });

  it('sends the conversation, starting with a question, earlier answers as JSON', async () => {
    const { body } = await ask({
      messages: [
        { role: 'assistant', text: '早前的回答' },
        { role: 'user', text: '晚饭吃什么？' },
        { role: 'assistant', text: '试试番茄炒蛋。' },
        { role: 'user', text: '不要鸡蛋' },
      ],
    });
    expect(body.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(body.messages[1]?.content).toBe('{"text":"试试番茄炒蛋。"}');
    expect(body.messages[2]?.content).toMatch(/^不要鸡蛋\n\n/);
    expect(body.messages[2]?.content).toContain('JSON');
  });

  it('checks the answer: a food the user cannot have is not in the list', async () => {
    const reply = { text: '好。', sets: [{ title: '饭', codes: [codeOf('a'), codeOf('d'), codeOf('e')], meal: 'dinner' }] };
    const { result } = await ask({}, reply);
    expect(result).toEqual({
      kind: 'ok',
      answer: { text: '好。', sets: [{ title: '饭', foodIds: ['a'], meal: 'dinner' }], foodIds: [], page: null },
      usage: { input: 5100, output: 300 },
    });
  });

  it('fails on an answer it cannot use', async () => {
    expect((await ask({}, 'Sure! Eat rice.')).result).toMatchObject({ kind: 'failed', reason: 'bad_output' });
    expect((await ask({}, { text: '' })).result).toMatchObject({ kind: 'failed', reason: 'bad_output' });
    expect((await ask({}, { text: '好。' }, 'refusal')).result).toMatchObject({ kind: 'failed', reason: 'refused' });
  });
});
