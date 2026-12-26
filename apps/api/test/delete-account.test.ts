import { env, exports } from 'cloudflare:workers';
import { ASSISTANT_CONSENT_VERSION, CONSENT_VERSION, PHOTO_CONSENT_VERSION } from '@fitplan/validators';
import { is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RATE_LIMIT_RULES } from '../src/auth';
import * as schema from '../src/db/schema';
import { authed, BASE_URL, newAccount, seedInvite, seedUsdaFood, signUp, unique, uniqueIp } from './helpers';

/** Every table with a row per user, and the column that says whose it is. Read from the schema, so a new table counts too. */
const USER_TABLES = Object.values(schema as Record<string, unknown>).flatMap((table) => {
  if (!is(table, SQLiteTable)) return [];
  const { name, foreignKeys } = getTableConfig(table);
  return foreignKeys.flatMap((key) => {
    const { columns, foreignTable } = key.reference();
    return foreignTable === schema.user && columns[0] ? [{ table: name, column: columns[0].name }] : [];
  });
});

async function newUser() {
  const account = newAccount();
  const res = await signUp({ ...account, inviteCode: await seedInvite(1) });
  const { user } = (await res.json()) as { user: { id: string } };
  return { ...account, id: user.id, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '' };
}
type TestUser = Awaited<ReturnType<typeof newUser>>;

const post = (path: string, cookie: string, body: unknown, ip = uniqueIp()) =>
  exports.default.fetch(`${BASE_URL}/api/auth${path}`, {
    method: 'POST',
    // Better Auth refuses cookie-authenticated POSTs without an Origin; the app always sends one.
    headers: { 'Content-Type': 'application/json', cookie, origin: BASE_URL, 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });
const deleteAccount = (cookie: string, body: unknown, ip?: string) => post('/delete-user', cookie, body, ip);
const signIn = async ({ email, password }: TestUser) => (await post('/sign-in/email', '', { email, password })).status;

async function rowsOf(userId: string): Promise<Record<string, number>> {
  const counts = await Promise.all(
    USER_TABLES.map(async ({ table, column }) => {
      const row = await env.DB.prepare(`SELECT count(*) AS n FROM "${table}" WHERE "${column}" = ?`).bind(userId).first<{ n: number }>();
      return [table, row?.n ?? -1] as const;
    }),
  );
  return Object.fromEntries(counts);
}

/** Puts something of the user in every table, through the API where it has a route for it. */
async function useEverything({ id, cookie }: TestUser) {
  const ok = async (method: string, path: string, body?: unknown) => {
    const res = await authed(cookie, method, path, body);
    expect({ path, ok: res.ok }).toEqual({ path, ok: true });
    return res;
  };
  const date = new Date().toISOString().slice(0, 10);
  await ok('POST', '/api/me/consents', { kind: 'health_data', version: CONSENT_VERSION, granted: true });
  await ok('PUT', '/api/me/profile', {
    age: 20, sex: 'male', heightCm: 175, weightKg: 70, activityLevel: 3, trainingDaysPerWeek: 3, trainingExperience: 'beginner',
    goal: 'lose', pace: 'standard', unitSystem: 'metric', locale: 'zh',
    healthFlags: { pregnantOrNursing: false, eatingDisorderHistory: false, medicalDiet: false },
  });
  const own = await ok('POST', '/api/foods', {
    name: 'My food', servingLabel: null, servingGrams: 100, kcal: 100, proteinG: 1, carbsG: 1, fatG: 1,
  });
  const { food } = (await own.json()) as { food: { id: string } };
  const usda = await seedUsdaFood({ name: `Food ${unique('f')}` });
  await ok('PUT', `/api/foods/${usda.id}/favorite`);
  await ok('POST', '/api/diary/entries', { date, meal: 'lunch', foodId: food.id, portionId: null, quantity: 100 });
  await ok('POST', '/api/meal-templates', { name: 'My meal', date, meal: 'lunch' });
  await ok('POST', '/api/meal-photos/consent', { version: PHOTO_CONSENT_VERSION, granted: true });
  await ok('POST', '/api/assistant/consent', { version: ASSISTANT_CONSENT_VERSION, granted: true });
  await ok('PUT', '/api/assistant/restrictions', { allergens: ['peanut'], avoid: [], avoidText: '' });
  // Only a request to the AI adds to these.
  for (const table of ['meal_photo_usage', 'assistant_usage', 'voice_usage']) {
    await env.DB.prepare(`INSERT INTO ${table} (user_id, day, count) VALUES (?, ?, 1)`).bind(id, date).run();
  }
}

afterEach(() => vi.restoreAllMocks());

describe('POST /api/auth/delete-user', () => {
  it('deletes everything the user has, and nothing of anyone else', async () => {
    const user = await newUser();
    const other = await newUser();
    await useEverything(user);
    await useEverything(other);
    const before = await rowsOf(user.id);
    expect(Object.entries(before).filter(([, n]) => n < 1)).toEqual([]);
    const others = await rowsOf(other.id);

    expect((await deleteAccount(user.cookie, { password: user.password })).status).toBe(200);

    expect(Object.entries(await rowsOf(user.id)).filter(([, n]) => n !== 0)).toEqual([]);
    expect(await env.DB.prepare('SELECT id FROM user WHERE id = ?').bind(user.id).first()).toBeNull();
    expect((await authed(user.cookie, 'GET', '/api/me/profile')).status).toBe(401);
    expect(await signIn(user)).toBe(401);
    expect(await rowsOf(other.id)).toEqual(others);
    expect(await signIn(other)).toBe(200);
  });

  it('needs the password, also right after signing in', async () => {
    const user = await newUser();
    for (const body of [{}, { password: '' }, { password: 42 }]) {
      const res = await deleteAccount(user.cookie, body);
      expect({ body, status: res.status }).toEqual({ body, status: 400 });
    }
    const wrong = await deleteAccount(user.cookie, { password: 'not-the-password' });
    expect([wrong.status, ((await wrong.json()) as { code: string }).code]).toEqual([400, 'INVALID_PASSWORD']);
    expect(await signIn(user)).toBe(200);
  });

  it('needs a session', async () => {
    expect((await deleteAccount('', { password: 'correct-horse-battery-staple' })).status).toBe(401);
  });

  it('deletes all or nothing: when it fails the user can still sign in', async () => {
    const user = await newUser();
    await useEverything(user);
    const before = await rowsOf(user.id);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await env.DB.prepare(
      `CREATE TRIGGER keep_diary BEFORE DELETE ON diary_entries WHEN old.user_id = '${user.id}' BEGIN SELECT RAISE(ABORT, 'no'); END`,
    ).run();
    try {
      expect((await deleteAccount(user.cookie, { password: user.password })).status).toBe(500);
    } finally {
      await env.DB.prepare('DROP TRIGGER keep_diary').run();
    }
    expect(await rowsOf(user.id)).toEqual(before);
    expect(await signIn(user)).toBe(200);
  });

  it('limits how often a password can be tried', async () => {
    const user = await newUser();
    const ip = uniqueIp();
    const { max } = RATE_LIMIT_RULES['/delete-user'];
    expect(max).toBeLessThanOrEqual(10);
    for (let i = 0; i < max; i += 1) {
      expect((await deleteAccount(user.cookie, { password: 'not-the-password' }, ip)).status).toBe(400);
    }
    expect((await deleteAccount(user.cookie, { password: user.password }, ip)).status).toBe(429);
  });
});
