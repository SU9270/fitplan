import { env } from 'cloudflare:workers';
import {
  ASSISTANT_CONSENT_VERSION,
  ASSISTANT_MESSAGES_PER_DAY,
  CONSENT_VERSION,
  type AssistantMessagesInput,
  type FoodRestrictions,
  VOICE_RECORDINGS_PER_DAY,
} from '@fitplan/validators';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { authed, seedUsdaFood, signedInUser, unique } from './helpers';

const today = () => new Date().toISOString().slice(0, 10);
const NONE: FoodRestrictions = { allergens: [], avoid: [], avoidText: '' };
const profile = {
  age: 23, sex: 'male', heightCm: 175, weightKg: 71.3, activityLevel: 3, trainingDaysPerWeek: 3, trainingExperience: 'beginner',
  goal: 'gain', pace: 'standard', healthFlags: { pregnantOrNursing: false, eatingDisorderHistory: false, medicalDiet: false },
  unitSystem: 'metric', locale: 'zh', confirmed: true,
};

interface Sent { system: string; messages: { role: string; content: string }[]; model: string }
/** Every request that would have gone to the model's company. */
let sent: { url: string; body: string }[] = [];
let answer: () => Response | Promise<Response>;
const lastSent = () => JSON.parse(sent.at(-1)?.body ?? '{}') as Sent;

const modelSays = (text: string, stopReason = 'end_turn') =>
  Response.json({
    id: 'msg', type: 'message', role: 'assistant', model: 'deepseek-flash', stop_reason: stopReason,
    content: [{ type: 'text', text }],
    usage: { input_tokens: 5500, output_tokens: 800 },
  });

beforeEach(() => {
  sent = [];
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  answer = () => modelSays('{"text": "好。"}');
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init as RequestInit);
    sent.push({ url: request.url, body: await request.text() });
    return answer();
  });
});
afterEach(() => vi.restoreAllMocks());

const consent = (cookie: string, granted = true, version: string = ASSISTANT_CONSENT_VERSION) =>
  authed(cookie, 'POST', '/api/assistant/consent', { version, granted });
const restrict = (cookie: string, restrictions: Partial<FoodRestrictions> = {}) =>
  authed(cookie, 'PUT', '/api/assistant/restrictions', { ...NONE, ...restrictions });
const ask = (cookie: string, input: Partial<AssistantMessagesInput> = {}) =>
  authed(cookie, 'POST', '/api/assistant/messages', {
    date: today(), meal: 'lunch', locale: 'zh', messages: [{ role: 'user', text: '现在吃什么' }], ...input,
  });
const status = async (cookie: string) => (await (await authed(cookie, 'GET', '/api/assistant/status')).json()) as Record<string, unknown>;
const outcome = async (response: Promise<Response>) => {
  const res = await response;
  return [res.status, await res.json()];
};

async function profiledUser(overrides: Record<string, unknown> = {}) {
  const user = await signedInUser();
  await authed(user.cookie, 'POST', '/api/me/consents', { kind: 'health_data', version: CONSENT_VERSION, granted: true });
  expect((await authed(user.cookie, 'PUT', '/api/me/profile', { ...profile, ...overrides })).status).toBeLessThan(500);
  return user;
}
async function readyUser(restrictions: Partial<FoodRestrictions> = {}) {
  const user = await profiledUser();
  expect((await consent(user.cookie)).status).toBe(201);
  expect((await restrict(user.cookie, restrictions)).status).toBe(200);
  return user;
}
const log = (cookie: string, foodId: string, meal: string, grams: number) =>
  authed(cookie, 'POST', '/api/diary/entries', { date: today(), meal, foodId, portionId: null, quantity: grams });
const label = (id: string, contains: string | null) => env.DB.prepare('UPDATE foods SET contains = ? WHERE id = ?').bind(contains, id).run();
/** The code a food has in the list that was sent to the model. */
const codeOf = (nameZh: string) => Number(lastSent().system.split('\n').find((line) => line.endsWith(` ${nameZh}`))?.split(' ')[0]);

describe('assistant consent and restrictions', () => {
  it('starts with neither, and keeps what the user chose', async () => {
    const { cookie } = await profiledUser();
    expect(await status(cookie)).toEqual({ available: true, helpOnly: false, consented: false, restrictions: null, remaining: ASSISTANT_MESSAGES_PER_DAY });
    expect(await outcome(restrict(cookie))).toEqual([403, { code: 'assistant_consent_required' }]);
    await consent(cookie);
    expect(await status(cookie)).toMatchObject({ consented: true, restrictions: null });
    await restrict(cookie, { allergens: ['peanut', 'milk'], avoid: ['pork'], avoidText: ' 芒果 ' });
    expect((await status(cookie)).restrictions).toEqual({ allergens: ['peanut', 'milk'], avoid: ['pork'], avoidText: '芒果' });
    await restrict(cookie);
    expect((await status(cookie)).restrictions).toEqual(NONE);
    expect(await outcome(restrict(cookie, { allergens: ['gluten' as 'wheat'] }))).toMatchObject([400, { error: 'invalid_input' }]);
  });

  it('withdrawing deletes the restrictions of this user only', async () => {
    const { cookie } = await readyUser({ allergens: ['egg'] });
    const other = await readyUser({ allergens: ['soy'] });
    expect(await outcome(consent(cookie, false))).toEqual([201, { granted: false }]);
    expect(await status(cookie)).toMatchObject({ consented: false, restrictions: null });
    expect((await env.DB.prepare("SELECT allergens FROM food_restrictions WHERE allergens = 'egg'").all()).results).toEqual([]);
    expect((await status(other.cookie)).restrictions).toMatchObject({ allergens: ['soy'] });
    expect(await outcome(ask(cookie))).toEqual([403, { code: 'assistant_consent_required' }]);
    expect(sent).toEqual([]);
  });

  it('asks again when the text has changed, and tells an app with the old text to update', async () => {
    const { cookie, email } = await readyUser();
    await env.DB.prepare("UPDATE assistant_consents SET version = 'an-older-text' WHERE user_id = (SELECT id FROM user WHERE email = ?)").bind(email).run();
    expect(await status(cookie)).toMatchObject({ consented: false });
    expect(await outcome(consent(cookie, true, 'an-older-text'))).toEqual([409, { code: 'outdated_version' }]);
    expect((await consent(cookie, false, 'an-older-text')).status).toBe(201);
  });
});

describe('POST /api/assistant/messages asks the model only when it may', () => {
  it('needs a session, both consents and an answer about allergies, in this order', async () => {
    expect((await ask('')).status).toBe(401);
    const { cookie } = await signedInUser();
    expect(await outcome(ask(cookie))).toEqual([403, { code: 'consent_required' }]);
    const profiled = await profiledUser();
    expect(await outcome(ask(profiled.cookie))).toEqual([403, { code: 'assistant_consent_required' }]);
    await consent(profiled.cookie);
    expect(await outcome(ask(profiled.cookie))).toEqual([403, { code: 'restrictions_required' }]);
    expect(sent).toEqual([]);
  });

  it.each([
    ['past eating disorder', { healthFlags: { ...profile.healthFlags, eatingDisorderHistory: true } }],
    ['a diet ordered by a doctor', { healthFlags: { ...profile.healthFlags, medicalDiet: true } }],
    ['under 18', { age: 16 }],
  ])('offers only the written help with %s', async (_name, overrides) => {
    const { cookie } = await profiledUser(overrides);
    await consent(cookie);
    await restrict(cookie);
    expect(await status(cookie)).toMatchObject({ helpOnly: true });
    expect(await outcome(ask(cookie))).toEqual([403, { code: 'help_only' }]);
    expect(sent).toEqual([]);
  });

  it('offers only the written help while there are no questionnaire answers', async () => {
    const { cookie } = await signedInUser();
    await authed(cookie, 'POST', '/api/me/consents', { kind: 'health_data', version: CONSENT_VERSION, granted: true });
    expect(await status(cookie)).toMatchObject({ helpOnly: true });
    expect(await outcome(ask(cookie))).toEqual([403, { code: 'help_only' }]);
  });

  it('refuses a malformed conversation without using up a question', async () => {
    const { cookie } = await readyUser();
    expect((await ask(cookie, { messages: [] })).status).toBe(400);
    expect((await ask(cookie, { messages: [{ role: 'user', text: '吃'.repeat(501) }] })).status).toBe(400);
    expect((await ask(cookie, { date: '2026-02-30' })).status).toBe(400);
    expect((await ask(cookie, { messages: [{ role: 'user', text: '吃'.repeat(200_000) }] })).status).toBe(413);
    expect(await status(cookie)).toMatchObject({ remaining: ASSISTANT_MESSAGES_PER_DAY });
    expect(sent).toEqual([]);
  });

  it('stops at the daily limit, also for requests at the same moment, apart from the photos', async () => {
    const { cookie, email } = await readyUser();
    await env.DB.prepare('INSERT INTO assistant_usage (user_id, day, count) SELECT id, ?, ? FROM user WHERE email = ?')
      .bind(today(), ASSISTANT_MESSAGES_PER_DAY - 2, email)
      .run();
    const results = await Promise.all(Array.from({ length: 4 }, () => ask(cookie)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 429, 429]);
    expect(sent).toHaveLength(2);
    expect(await status(cookie)).toMatchObject({ remaining: 0 });
    expect(await (await authed(cookie, 'GET', '/api/meal-photos/status')).json()).toMatchObject({ remaining: 20 });
  });

  it('is not available without a key', async () => {
    const { cookie } = await readyUser();
    const noKey = { ...env, DEEPSEEK_API_KEY: undefined };
    expect(await (await app.request('/api/assistant/status', { headers: { cookie } }, noKey)).json()).toMatchObject({ available: false });
    const tried = await app.request(
      '/api/assistant/messages',
      { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' },
      noKey,
    );
    expect(tried.status).toBe(503);
    expect(sent).toEqual([]);
  });
});

describe('POST /api/assistant/messages', () => {
  it('returns meals and foods with their portions and usual amounts', async () => {
    const { cookie } = await readyUser();
    const riceZh = unique('米饭');
    const eggZh = unique('鸡蛋');
    const rice = await seedUsdaFood({ name: unique('Rice'), nameZh: riceZh, portions: [{ label: '1 cup', grams: 158 }] });
    const egg = await seedUsdaFood({ name: unique('Egg'), nameZh: eggZh, portions: [{ label: '1 large', grams: 50 }] });
    await log(cookie, egg.id, 'breakfast', 75);
    await ask(cookie);
    const codes = [codeOf(riceZh), codeOf(eggZh)];
    answer = () => modelSays(JSON.stringify({ text: '试试蛋炒饭。', sets: [{ title: '蛋炒饭', codes, meal: 'lunch' }], foods: [codes[1]], page: 'today' }));
    const res = await ask(cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      answer: {
        text: '试试蛋炒饭。',
        sets: [
          {
            title: '蛋炒饭',
            meal: 'lunch',
            foods: [
              expect.objectContaining({ id: rice.id, nameZh: riceZh, usual: { portionId: rice.portionIds[0], portionLabel: '1 cup', quantity: 1, grams: 158 } }),
              expect.objectContaining({ id: egg.id, usual: { portionId: null, portionLabel: null, quantity: 75, grams: 75 }, portions: [expect.objectContaining({ label: '1 large' })] }),
            ],
          },
        ],
        foods: [expect.objectContaining({ id: egg.id })],
        page: 'today',
      },
    });
  });

  it('never offers a food the user is allergic to, or one whose ingredients are not known', async () => {
    const { cookie } = await readyUser({ allergens: ['peanut'], avoid: ['beef'], avoidText: '香菜' });
    const names = { safe: unique('米饭'), peanut: unique('花生'), unsure: unique('蛋糕'), unlabelled: unique('怪东西'), beef: unique('牛肉'), cilantro: unique('香菜') };
    for (const [kind, nameZh] of Object.entries(names)) {
      const { id } = await seedUsdaFood({ name: unique('Food'), nameZh });
      await label(id, { safe: 'none', peanut: 'peanut', unsure: 'wheat|unsure', unlabelled: null, beef: 'beef', cilantro: 'none' }[kind] ?? null);
    }
    await ask(cookie);
    expect(codeOf(names.safe)).toBeGreaterThan(0);
    for (const kind of ['peanut', 'unsure', 'unlabelled', 'beef', 'cilantro'] as const) expect(codeOf(names[kind])).toBeNaN();
  });

  it('sends the situation in words, and nothing that says who the user is or how much they ate', async () => {
    const { cookie, email } = await readyUser({ allergens: ['milk'] });
    const eaten = unique('燕麦粥');
    const { id } = await seedUsdaFood({ name: unique('Oatmeal'), nameZh: eaten, kcal: 71, category: 'Breakfast Cereals' });
    await log(cookie, id, 'breakfast', 437);
    await ask(cookie, { messages: [{ role: 'user', text: '午饭吃什么' }] });
    const { system, messages, model } = lastSent();
    expect(sent.at(-1)?.url).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(model).toBe('deepseek-flash');
    expect(messages).toEqual([{ role: 'user', content: expect.stringMatching(/^午饭吃什么\n/) }]);
    const situation = system.slice(system.indexOf('# This user now'));
    expect(situation).toContain('build muscle');
    expect(situation).toContain(`breakfast: ${eaten}`);
    expect(situation).toContain('Meal of now: lunch');
    expect(situation).toContain('Vegetables today: none yet');
    expect(situation).toContain('too early');
    // Neither amounts eaten, nor targets, nor the body. (Test foods have numbers in their names,
    // also the random part of other tests' foods, which could contain one of the secrets.)
    expect(situation.replace(/^Left out .*$/m, '').replace(eaten, '')).not.toMatch(/\d/);
    for (const secret of [email, email.split('@')[0]!, '71.3', '437', '175']) {
      expect(sent.at(-1)?.body.replaceAll(/-[a-z0-9]+-\d+-[0-9a-f]{8}/g, '')).not.toContain(secret);
    }
  });

  it('says what the day is short of at dinner, or once dinner is logged', async () => {
    const { cookie } = await readyUser();
    const { id } = await seedUsdaFood({ name: unique('Rice'), nameZh: unique('米饭') });
    await ask(cookie, { meal: 'dinner' });
    expect(lastSent().system).toContain('protein: very short');
    await ask(cookie, { meal: 'snack' });
    expect(lastSent().system).toContain('too early');
    await log(cookie, id, 'dinner', 100);
    await ask(cookie, { meal: 'snack' });
    expect(lastSent().system).toContain('protein: very short');
  });

  it('answers null when the model gave nothing usable, and counts the question', async () => {
    const { cookie } = await readyUser();
    for (const reply of [() => modelSays('', 'refusal'), () => modelSays('{"text":', 'max_tokens'), () => modelSays('Rice.'), () => modelSays('{"text":"一共 300 千卡。"}')]) {
      answer = reply;
      expect(await outcome(ask(cookie))).toEqual([200, { answer: null }]);
    }
    expect(await status(cookie)).toMatchObject({ remaining: ASSISTANT_MESSAGES_PER_DAY - 4 });
  });

  it('reports an error of the model as 502 without trying again, and logs no words of the conversation', async () => {
    const { cookie } = await readyUser({ avoidText: '折耳根' });
    const logs: unknown[] = [];
    for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args));
    answer = () => Response.json({ type: 'error', error: { type: 'api_error', message: 'busy: 现在吃什么' } }, { status: 500 });
    expect(await outcome(ask(cookie))).toEqual([502, { code: 'model_error' }]);
    expect(sent).toHaveLength(1);
    answer = () => modelSays('{"text":"试试红烧茄子。"}');
    await ask(cookie);
    const text = JSON.stringify(logs);
    expect(text).toContain('5500');
    for (const word of ['现在吃什么', '折耳根', '红烧茄子']) expect(text).not.toContain(word);
  });
});

describe('POST /api/assistant/transcriptions', () => {
  /** What an .m4a file starts with. */
  const M4A = btoa('\0\0\0\x1cftypM4A test');
  type Run = (model: string, input: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>;
  const hears = (text: string | null) => vi.fn<Run>(async () => ({ text }));
  const say = (cookie: string, run: Run, body: Record<string, unknown> = {}) =>
    app.request(
      '/api/assistant/transcriptions',
      { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ audioBase64: M4A, locale: 'zh', ...body }) },
      { ...env, AI: { run } as unknown as Ai },
    );
  const uses = async (email: string) =>
    env.DB.prepare('SELECT count FROM voice_usage WHERE user_id = (SELECT id FROM user WHERE email = ?)').bind(email).first('count');

  it('answers with what was said, without using up a question', async () => {
    const { cookie, email } = await readyUser();
    const run = hears(' 我只有微波炉,能做什么吃?');
    expect(await outcome(Promise.resolve(say(cookie, run)))).toEqual([200, { text: '我只有微波炉，能做什么吃？' }]);
    expect(run).toHaveBeenCalledExactlyOnceWith(
      '@cf/openai/whisper-large-v3-turbo',
      { audio: M4A, vad_filter: true, language: 'zh' },
      { signal: expect.any(AbortSignal) },
    );
    expect(await status(cookie)).toMatchObject({ remaining: ASSISTANT_MESSAGES_PER_DAY });
    expect(await uses(email)).toBe(1);
  });

  it('lets the model find out the language when the app is in English', async () => {
    const { cookie } = await readyUser();
    const run = hears('What should I eat?');
    expect(await outcome(Promise.resolve(say(cookie, run, { locale: 'en' })))).toEqual([200, { text: 'What should I eat?' }]);
    expect(run.mock.calls[0]?.[1]).toEqual({ audio: M4A, vad_filter: true });
  });

  it('answers with an empty text when nobody spoke', async () => {
    const { cookie } = await readyUser();
    expect(await outcome(Promise.resolve(say(cookie, hears(null))))).toEqual([200, { text: '' }]);
  });

  it('hears nothing before the user has agreed and answered about allergies, nor with a health flag', async () => {
    const run = hears('你好');
    expect((await say('', run)).status).toBe(401);
    const { cookie } = await profiledUser();
    expect(await outcome(Promise.resolve(say(cookie, run)))).toEqual([403, { code: 'assistant_consent_required' }]);
    await consent(cookie);
    expect(await outcome(Promise.resolve(say(cookie, run)))).toEqual([403, { code: 'restrictions_required' }]);
    const flagged = await profiledUser({ healthFlags: { ...profile.healthFlags, medicalDiet: true } });
    await consent(flagged.cookie);
    expect(await outcome(Promise.resolve(say(flagged.cookie, run)))).toEqual([403, { code: 'help_only' }]);
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses what is not a recording, or too long, without counting it', async () => {
    const { cookie, email } = await readyUser();
    const run = hears('你好');
    expect((await say(cookie, run, { audioBase64: btoa('hello') })).status).toBe(400);
    expect((await say(cookie, run, { audioBase64: 'AAAA not base64' })).status).toBe(400);
    expect((await say(cookie, run, { audioBase64: 'A'.repeat(600_000) })).status).toBe(413);
    expect(run).not.toHaveBeenCalled();
    expect(await uses(email)).toBeNull();
  });

  it('stops at the daily limit', async () => {
    const { cookie, email } = await readyUser();
    await env.DB.prepare('INSERT INTO voice_usage (user_id, day, count) SELECT id, ?, ? FROM user WHERE email = ?')
      .bind(today(), VOICE_RECORDINGS_PER_DAY - 1, email)
      .run();
    const run = hears('你好');
    expect((await say(cookie, run)).status).toBe(200);
    expect(await outcome(Promise.resolve(say(cookie, run)))).toEqual([429, { code: 'daily_limit' }]);
    expect(run).toHaveBeenCalledOnce();
  });

  it('says whether it failed or took too long, and logs neither the recording nor the words', async () => {
    const { cookie } = await readyUser();
    const logged = [vi.spyOn(console, 'error'), vi.spyOn(console, 'log')].map((spy) => spy.mockImplementation(() => undefined));
    const failed = async () => Promise.reject(new Error(`bad audio ${M4A}`));
    expect(await outcome(Promise.resolve(say(cookie, failed)))).toEqual([502, { code: 'model_error' }]);
    const slow = async () => Promise.reject(new DOMException('timed out', 'TimeoutError'));
    expect(await outcome(Promise.resolve(say(cookie, slow)))).toEqual([504, { code: 'too_slow' }]);
    await say(cookie, hears('我对花生过敏'));
    const lines = JSON.stringify(logged.flatMap((spy) => spy.mock.calls));
    expect(lines).toContain('[voice]');
    expect(lines).not.toContain(M4A);
    expect(lines).not.toContain('花生');
  });
});
