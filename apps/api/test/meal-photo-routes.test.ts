import { env } from 'cloudflare:workers';
import { CONSENT_VERSION, MAX_PHOTO_BASE64, MEAL_PHOTOS_PER_DAY, PHOTO_CONSENT_VERSION } from '@fitplan/validators';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { authed, seedUsdaFood, signedInUser, unique } from './helpers';

const PHOTO = '/9j/4AAQSkZJRgABAQ==';
const today = () => new Date().toISOString().slice(0, 10);

/** Every request that would have gone to the model's company. */
let sent: { url: string; body: string; headers: Headers }[] = [];
let answer: () => Response | Promise<Response>;

function modelSays(text: string, stopReason = 'end_turn'): Response {
  return Response.json({
    id: 'msg', type: 'message', role: 'assistant', model: 'deepseek-flash', stop_reason: stopReason,
    content: [{ type: 'text', text }],
    usage: { input_tokens: 2700, output_tokens: 900 },
  });
}
const modelLists = (...items: { code: number | null; name: string }[]) => modelSays(JSON.stringify({ items }));

beforeEach(() => {
  sent = [];
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  answer = () => modelLists();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init as RequestInit);
    sent.push({ url: request.url, body: await request.text(), headers: request.headers });
    return answer();
  });
});
afterEach(() => vi.restoreAllMocks());

const grant = (cookie: string, version: string = PHOTO_CONSENT_VERSION, granted = true) =>
  authed(cookie, 'POST', '/api/meal-photos/consent', { version, granted });
const recognize = (cookie: string, jpegBase64: unknown = PHOTO) =>
  authed(cookie, 'POST', '/api/meal-photos/recognize', { jpegBase64 });
const status = async (cookie: string) => (await authed(cookie, 'GET', '/api/meal-photos/status')).json();

async function healthConsentedUser() {
  const user = await signedInUser();
  await authed(user.cookie, 'POST', '/api/me/consents', { kind: 'health_data', version: CONSENT_VERSION, granted: true });
  return user;
}
async function readyUser() {
  const user = await healthConsentedUser();
  expect((await grant(user.cookie)).status).toBe(201);
  return user;
}
async function setUsed(email: string, count: number) {
  await env.DB.prepare('INSERT INTO meal_photo_usage (user_id, day, count) SELECT id, ?, ? FROM user WHERE email = ?')
    .bind(today(), count, email)
    .run();
}
/** The code a food has in the list that was sent to the model. */
function codeOf(nameZh: string): number {
  const system = (JSON.parse(sent.at(-1)?.body ?? '{}') as { system: string }).system;
  return Number(system.split('\n').find((line) => line.endsWith(` ${nameZh}`))?.split(' ')[0]);
}

describe('meal photo consent and status', () => {
  it('starts without consent and follows the latest decision', async () => {
    const { cookie } = await healthConsentedUser();
    expect(await status(cookie)).toEqual({ available: true, consented: false, remaining: MEAL_PHOTOS_PER_DAY });
    await grant(cookie);
    expect(await status(cookie)).toMatchObject({ consented: true });
    await grant(cookie, PHOTO_CONSENT_VERSION, false);
    expect(await status(cookie)).toMatchObject({ consented: false });
    expect((await recognize(cookie)).status).toBe(403);
    expect(sent).toEqual([]);
  });

  it('asks again when the text has changed, and tells an app with the old text to update', async () => {
    const { cookie, email } = await readyUser();
    await env.DB.prepare("UPDATE photo_consents SET version = 'an-older-text' WHERE user_id = (SELECT id FROM user WHERE email = ?)")
      .bind(email)
      .run();
    expect(await status(cookie)).toMatchObject({ consented: false });
    const agreed = await grant(cookie, 'an-older-text');
    expect([agreed.status, await agreed.json()]).toEqual([409, { code: 'outdated_version' }]);
    // Withdrawing must work from every app.
    expect((await grant(cookie, 'an-older-text', false)).status).toBe(201);
  });

  it('is not available without a key', async () => {
    const { cookie } = await readyUser();
    const noKey = { ...env, DEEPSEEK_API_KEY: undefined };
    const res = await app.request('/api/meal-photos/status', { headers: { cookie } }, noKey);
    expect(await res.json()).toMatchObject({ available: false });
    const tried = await app.request(
      '/api/meal-photos/recognize',
      { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ jpegBase64: PHOTO }) },
      noKey,
    );
    expect(tried.status).toBe(503);
    expect(await status(cookie)).toMatchObject({ remaining: MEAL_PHOTOS_PER_DAY });
    expect(sent).toEqual([]);
  });
});

describe('POST /api/meal-photos/recognize asks the model only when it may', () => {
  it('needs a session and both consents', async () => {
    expect((await recognize('')).status).toBe(401);
    const noHealth = await signedInUser();
    await grant(noHealth.cookie);
    const first = await recognize(noHealth.cookie);
    expect([first.status, await first.json()]).toEqual([403, { code: 'consent_required' }]);
    const second = await recognize((await healthConsentedUser()).cookie);
    expect([second.status, await second.json()]).toEqual([403, { code: 'photo_consent_required' }]);
    expect(sent).toEqual([]);
  });

  it('refuses anything but a JPEG of a sensible size, without using up a try', async () => {
    const { cookie } = await readyUser();
    expect((await recognize(cookie, 'iVBORw0KGgo=')).status).toBe(400);
    expect((await recognize(cookie, null)).status).toBe(400);
    expect((await recognize(cookie, `/9j/${'A'.repeat(MAX_PHOTO_BASE64)}`)).status).toBe(400);
    expect((await recognize(cookie, `/9j/${'A'.repeat(MAX_PHOTO_BASE64 * 2)}`)).status).toBe(413);
    expect(await status(cookie)).toMatchObject({ remaining: MEAL_PHOTOS_PER_DAY });
    expect(sent).toEqual([]);
  });

  it('stops at the daily limit, also for requests at the same moment', async () => {
    const { cookie, email } = await readyUser();
    await setUsed(email, MEAL_PHOTOS_PER_DAY - 2);
    const statuses = (await Promise.all(Array.from({ length: 5 }, () => recognize(cookie)))).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 200, 429, 429, 429]);
    expect(sent).toHaveLength(2);
    expect(await status(cookie)).toMatchObject({ remaining: 0 });
    // Another user, and the next day, start fresh.
    expect((await recognize((await readyUser()).cookie)).status).toBe(200);
    await env.DB.prepare("UPDATE meal_photo_usage SET day = '2026-01-01' WHERE count >= ?").bind(MEAL_PHOTOS_PER_DAY).run();
    expect(await status(cookie)).toMatchObject({ remaining: MEAL_PHOTOS_PER_DAY });
  });
});

describe('POST /api/meal-photos/recognize', () => {
  it('returns foods with their portions and usual amount, in the order of the model', async () => {
    const { cookie } = await readyUser();
    const rice = await seedUsdaFood({ name: unique('Rice'), nameZh: unique('白米饭'), portions: [{ label: '1 cup', grams: 158 }, { label: '1 bowl', grams: 300 }] });
    const beefZh = unique('牛肉');
    const beef = await seedUsdaFood({ name: unique('Beef'), nameZh: beefZh, portions: [{ label: '3 oz', grams: 85 }] });
    await authed(cookie, 'POST', '/api/diary/entries', { date: today(), meal: 'lunch', foodId: beef.id, portionId: null, quantity: 120 });
    const riceZh = ((await (await authed(cookie, 'GET', `/api/foods/${rice.id}`)).json()) as { food: { nameZh: string } }).food.nameZh;

    await recognize(cookie);
    const codes = [codeOf(beefZh), codeOf(riceZh)] as const;
    answer = () => modelLists({ code: codes[0], name: 'x' }, { code: null, name: '老干妈' }, { code: codes[1], name: 'y' }, { code: 99999, name: '腌菜' });
    const res = await recognize(cookie);
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: { name: string; food: Record<string, unknown> | null }[] };
    expect(items.map((i) => i.name)).toEqual([beefZh, '老干妈', riceZh, '腌菜']);
    expect(items[0]?.food).toMatchObject({
      id: beef.id, nameZh: beefZh, per100g: { kcal: 100 },
      portions: [{ id: beef.portionIds[0], label: '3 oz', grams: 85 }],
      usual: { portionId: null, portionLabel: null, quantity: 120, grams: 120 },
    });
    expect(items[1]?.food).toBeNull();
    expect(items[2]?.food).toMatchObject({
      id: rice.id,
      portions: [{ label: '1 cup' }, { label: '1 bowl' }],
      usual: { portionId: rice.portionIds[0], portionLabel: '1 cup', quantity: 1, grams: 158 },
    });
    expect(items[3]?.food).toBeNull();
  });

  it('sends the photo and the shared food list, and nothing about the user', async () => {
    const { cookie, email } = await readyUser();
    const mine = unique('mysecretsoup');
    await authed(cookie, 'POST', '/api/foods', { name: mine, servingLabel: null, servingGrams: 200, kcal: 300, proteinG: 20, carbsG: 30, fatG: 10 });
    await recognize(cookie);
    const [request] = sent;
    expect(request?.url).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(request?.headers.get('authorization')).toBe('Bearer test-only-deepseek-key');
    expect(request?.body).toContain(PHOTO);
    expect((JSON.parse(request?.body ?? '{}') as { model: string }).model).toBe('deepseek-flash');
    expect(`${request?.body}${[...(request?.headers ?? [])].join()}`).not.toContain(email);
    expect(request?.body).not.toContain(mine);
  });

  it('treats an unusable answer as a photo without food', async () => {
    const { cookie } = await readyUser();
    for (const reply of [() => modelSays('', 'refusal'), () => modelSays('{"items":[', 'max_tokens'), () => modelSays('I see rice.')]) {
      answer = reply;
      const res = await recognize(cookie);
      expect([res.status, await res.json()]).toEqual([200, { items: [] }]);
    }
  });

  it('asks once per photo of the daily limit, even when the model fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { cookie } = await readyUser();
    answer = () => Response.json({ type: 'error', error: { type: 'api_error', message: 'busy' } }, { status: 500 });
    expect((await recognize(cookie)).status).toBe(502);
    expect(sent).toHaveLength(1);
  });

  it('reports an error of the model as 502, counts it, and logs neither photo nor reply', async () => {
    const { cookie } = await readyUser();
    const logs: unknown[] = [];
    for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args));
    answer = () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'bad photo 老干妈' } }, { status: 400 });
    const res = await recognize(cookie);
    expect([res.status, await res.json()]).toEqual([502, { code: 'model_error' }]);
    answer = () => modelLists({ code: null, name: '老干妈' });
    await recognize(cookie);
    expect(await status(cookie)).toMatchObject({ remaining: MEAL_PHOTOS_PER_DAY - 2 });
    const text = JSON.stringify(logs);
    expect(text).toContain('400');
    expect(text).toContain('2700');
    expect(text).not.toContain('老干妈');
    expect(text).not.toContain(PHOTO);
  });
});
