import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import usdaZhCsv from '../data/usda-zh.csv?raw';
import { parseZhNames } from '../src/foods/usda-import';
import { foodOptions, type FoodOption } from '../src/foods/food-options';
import { JSON_FORMAT, systemPrompt, USER_PROMPT } from '../src/meal-photos/prompt';
import { cleanRecognition } from '../src/meal-photos/recognition';
import type { MessagesClient } from '../src/ai/ask-json';
import { recognizeMeal } from '../src/meal-photos/recognize';

const VEGETABLES = 'Vegetables and Vegetable Products';
const listed = (nameZh: string, category: string | null = null) => ({ id: `id-${nameZh}`, nameZh, category });

describe('foodOptions', () => {
  it('drops foods listed dry or raw, except vegetables and nuts', () => {
    const names = foodOptions([
      listed('方便面（干）', 'Cereal Grains and Pasta'),
      listed('五花肉（生）', 'Pork Products'),
      listed('鸡腿肉（生，去皮）', 'Poultry Products'),
      listed('三文鱼（养殖，生）', 'Finfish and Shellfish Products'),
      listed('绿豆（干）', 'Legumes and Legume Products'),
      listed('番茄（生）', VEGETABLES),
      listed('腰果（生）', 'Nut and Seed Products'),
      listed('酱油（生抽）', 'Legumes and Legume Products'),
      listed('生姜', VEGETABLES),
      listed('豆干', 'Legumes and Legume Products'),
    ]).map((o) => o.nameZh);
    expect(names.sort()).toEqual(['番茄（生）', '腰果（生）', '酱油（生抽）', '生姜', '豆干'].sort());
  });

  it('gives the same codes whatever the input order', () => {
    const foods = [listed('b'), listed('a'), listed('c')];
    const expected = [
      { code: 1, id: 'id-a', nameZh: 'a' },
      { code: 2, id: 'id-b', nameZh: 'b' },
      { code: 3, id: 'id-c', nameZh: 'c' },
    ];
    expect(foodOptions(foods)).toMatchObject(expected);
    expect(foodOptions([...foods].reverse())).toMatchObject(expected);
  });

  it('leaves no dry noodles or raw meat of the shipped names', () => {
    const names = foodOptions(parseZhNames(usdaZhCsv).map((z) => listed(z.nameZh))).map((o) => o.nameZh);
    expect(names.length).toBeGreaterThan(150);
    expect(names.filter((n) => /方便面|粉丝|五花肉|鱿鱼/.test(n))).toEqual([]);
  });
});

const options: FoodOption[] = Array.from({ length: 30 }, (_, i) => ({ code: i + 1, id: `food-${i + 1}`, nameZh: `食物${i + 1}` }));
const clean = (...items: { code: number | null; name: string }[]) => cleanRecognition({ items }, options);

describe('cleanRecognition', () => {
  it('takes the list name of a listed food and keeps the name of an unknown code', () => {
    expect(clean({ code: 2, name: 'whatever' }, { code: 9999, name: ' 老干妈 ' })).toEqual([
      { foodId: 'food-2', name: '食物2' },
      { foodId: null, name: '老干妈' },
    ]);
  });

  it('lists a repeated food once, listed or not', () => {
    expect(
      clean({ code: 1, name: '' }, { code: null, name: '老干妈' }, { code: 1, name: '' }, { code: null, name: '老干妈' }),
    ).toEqual([
      { foodId: 'food-1', name: '食物1' },
      { foodId: null, name: '老干妈' },
    ]);
  });

  it('cuts long names, drops nameless foods and stops at 15 items', () => {
    expect(clean({ code: null, name: '长'.repeat(60) })[0]?.name).toHaveLength(40);
    expect(clean({ code: null, name: '  ' })).toEqual([]);
    expect(clean(...options.slice(0, 20).map((o) => ({ code: o.code, name: '' })))).toHaveLength(15);
  });
});

describe('systemPrompt', () => {
  it('lists every food as "code name"', () => {
    const lines = systemPrompt(options).split('\n');
    for (const o of options) expect(lines).toContain(`${o.code} ${o.nameZh}`);
  });

  it('does not ask for amounts, which the person fills in', () => {
    expect(`${systemPrompt([])}\n${USER_PROMPT}\n${JSON_FORMAT}`).not.toMatch(/gram|weigh/i);
  });
});

/** A client that records the request and answers with one message. */
function fakeClient(stopReason: string, text: string | null, cached = 0) {
  const calls: Parameters<MessagesClient['messages']['create']>[] = [];
  const client = {
    messages: {
      create: async (...args: Parameters<MessagesClient['messages']['create']>) => {
        calls.push(args);
        return {
          stop_reason: stopReason,
          content: [{ type: 'thinking', thinking: '', signature: '' }, ...(text === null ? [] : [{ type: 'text', text, citations: null }])],
          usage: { input_tokens: 5000, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: cached },
        };
      },
    },
  } as unknown as MessagesClient;
  return { client, calls };
}

describe('recognizeMeal', () => {
  const input = { model: 'claude-test', jpegBase64: 'AAAA', options };
  const usage = { input: 5000, output: 300 };

  it('sends the photo before the text and returns cleaned items', async () => {
    const { client, calls } = fakeClient('end_turn', JSON.stringify({ items: [{ code: 1, name: 'x' }] }));
    expect(await recognizeMeal(client, input)).toEqual({
      kind: 'ok',
      items: [{ foodId: 'food-1', name: '食物1' }],
      usage,
    });
    const [body] = calls[0]!;
    expect(body.model).toBe('claude-test');
    expect(body.output_config?.effort).toBe('medium');
    expect(body.output_config?.format?.type).toBe('json_schema');
    const content = body.messages[0]?.content as { type: string; source?: unknown }[];
    expect(content.map((b) => b.type)).toEqual(['image', 'text']);
    expect(content[0]?.source).toEqual({ type: 'base64', media_type: 'image/jpeg', data: 'AAAA' });
  });

  it.each([
    ['refusal', null, 'refused'],
    ['max_tokens', '{"items":[', 'cut_off'],
    ['schema_enforcement_failed', '{"items":[]}', 'bad_output'],
    ['end_turn', '{"items":[', 'bad_output'],
    ['end_turn', '{"foods":[]}', 'bad_output'],
    ['end_turn', null, 'bad_output'],
  ])('%s with %s is a failure: %s', async (stopReason, text, reason) => {
    expect(await recognizeMeal(fakeClient(stopReason, text).client, input)).toEqual({ kind: 'failed', reason, usage });
  });

  it('counts input read from a cache, which is reported separately', async () => {
    const { client } = fakeClient('end_turn', '{"items":[]}', 700);
    expect((await recognizeMeal(client, input)).usage).toEqual({ input: 5700, output: 300 });
  });

  describe('for a provider without structured outputs', () => {
    const plain = { ...input, structuredOutputs: false };
    const items = [{ foodId: 'food-1', name: '食物1' }];
    const json = '{"items":[{"code":1,"name":"x"}]}';

    it('describes the JSON in the message instead of sending a schema', async () => {
      const { client, calls } = fakeClient('end_turn', json);
      expect(await recognizeMeal(client, plain)).toEqual({ kind: 'ok', items, usage });
      const [body] = calls[0]!;
      expect(body.output_config).toEqual({ effort: 'medium' });
      const text = (body.messages[0]?.content as { type: string; text?: string }[])[1]?.text ?? '';
      expect(text).toMatch(/JSON/);
      for (const key of ['"items"', '"code"', '"name"']) expect(text).toContain(key);
    });

    it.each([`\`\`\`json\n${json}\n\`\`\``, `Here is the list:\n${json}\nEnjoy!`])(
      'finds the JSON inside %j',
      async (text) => {
        expect(await recognizeMeal(fakeClient('end_turn', text).client, plain)).toEqual({ kind: 'ok', items, usage });
      },
    );

    it.each(['I see rice.', '{"items":[{"code":"1","name":"x"}]}', '} {', ''])('rejects %j', async (text) => {
      expect(await recognizeMeal(fakeClient('end_turn', text).client, plain)).toEqual({ kind: 'failed', reason: 'bad_output', usage });
    });
  });

  it('gives up on an answer that starts in time but does not finish', async () => {
    // DeepSeek answers 200 at once and then sends blank lines until the model is done.
    const client = new Anthropic({
      apiKey: 'test',
      maxRetries: 0,
      fetch: async (_url, init) => {
        let timer: ReturnType<typeof setInterval>;
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            timer = setInterval(() => controller.enqueue(new TextEncoder().encode('\n')), 20);
            init?.signal?.addEventListener('abort', () => {
              clearInterval(timer);
              controller.error(new DOMException('aborted', 'AbortError'));
            });
          },
          cancel: () => clearInterval(timer),
        });
        return new Response(body, { headers: { 'content-type': 'application/json' } });
      },
    });
    expect(await recognizeMeal(client, input, 150)).toEqual({ kind: 'failed', reason: 'too_slow', usage: { input: 0, output: 0 } });
  }, 2000);

  it('lets API errors through and accepts the real SDK client', async () => {
    const client: MessagesClient = new Anthropic({
      apiKey: 'test',
      maxRetries: 0,
      fetch: async () => new Response('{"type":"error","error":{"type":"overloaded_error","message":"busy"}}', { status: 529 }),
    });
    await expect(recognizeMeal(client, input)).rejects.toBeInstanceOf(Anthropic.APIError);
  });
});
