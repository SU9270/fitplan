import { CONSENT_VERSION, MAX_BATCH_ITEMS } from '@fitplan/validators';
import { describe, expect, it } from 'vitest';
import { authed, seedUsdaFood, signedInUser, unique } from './helpers';

const today = () => new Date().toISOString().slice(0, 10);

interface Entry {
  foodId: string;
  meal: string;
  portionId: string | null;
  portionLabel: string | null;
  quantity: number;
  grams: number;
  nutrients: { kcal: number | null };
}

async function consentedUser() {
  const user = await signedInUser();
  await authed(user.cookie, 'POST', '/api/me/consents', { kind: 'health_data', version: CONSENT_VERSION, granted: true });
  return user;
}

async function entries(cookie: string): Promise<Entry[]> {
  const res = await authed(cookie, 'GET', `/api/diary?date=${today()}`);
  return ((await res.json()) as { entries: Entry[] }).entries;
}

const batch = (cookie: string, items: unknown[], date = today()) =>
  authed(cookie, 'POST', '/api/diary/entries/batch', { date, meal: 'dinner', items });

const food = () => seedUsdaFood({ name: unique('Rice'), kcal: 130, portions: [{ label: '1 cup', grams: 158 }] });
const grams = (foodId: string, quantity = 100) => ({ foodId, portionId: null, quantity });

describe('POST /api/diary/entries/batch', () => {
  it('logs portions and grams in the given order', async () => {
    const { cookie } = await consentedUser();
    const [a, b] = [await food(), await food()];
    const res = await batch(cookie, [{ foodId: a.id, portionId: a.portionIds[0], quantity: 0.5 }, grams(b.id, 200), grams(a.id, 10)]);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ added: 3 });
    const logged = await entries(cookie);
    expect(logged).toMatchObject([
      { foodId: a.id, meal: 'dinner', portionId: a.portionIds[0], portionLabel: '1 cup', quantity: 0.5, grams: 79 },
      { foodId: b.id, meal: 'dinner', portionId: null, portionLabel: null, quantity: 200, grams: 200 },
      { foodId: a.id, meal: 'dinner', portionId: null, quantity: 10, grams: 10 },
    ]);
    expect(logged[1]?.nutrients.kcal).toBeCloseTo(260);
  });

  it(`logs ${MAX_BATCH_ITEMS} foods, more than one statement can hold`, async () => {
    const { cookie } = await consentedUser();
    const foods = await Promise.all(Array.from({ length: MAX_BATCH_ITEMS }, food));
    expect((await batch(cookie, foods.map((f) => ({ foodId: f.id, portionId: f.portionIds[0], quantity: 1 })))).status).toBe(201);
    expect((await entries(cookie)).map((e) => e.foodId)).toEqual(foods.map((f) => f.id));
  });

  it('logs nothing when one item is wrong, and says which', async () => {
    const { cookie } = await consentedUser();
    const other = await signedInUser();
    const created = await authed(other.cookie, 'POST', '/api/foods', {
      name: unique('noodles'), servingLabel: null, servingGrams: 200, kcal: 300, proteinG: 20, carbsG: 30, fatG: 10,
    });
    const theirs = ((await created.json()) as { food: { id: string } }).food.id;
    const [good, second] = [await food(), await food()];
    const cases: [unknown, Record<string, string>][] = [
      [grams('no-such-food'), { 'items.1.foodId': 'not_found' }],
      [grams(theirs), { 'items.1.foodId': 'not_found' }],
      [{ foodId: good.id, portionId: second.portionIds[0], quantity: 1 }, { 'items.1.portionId': 'not_found' }],
      [{ foodId: good.id, portionId: good.portionIds[0], quantity: 100 }, { 'items.1.quantity': 'too_big' }],
    ];
    for (const [bad, fields] of cases) {
      const res = await batch(cookie, [grams(good.id), bad]);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_input', fields });
    }
    expect(await entries(cookie)).toEqual([]);
  });

  it('refuses an empty list, too many items, a zero amount and a date too far ahead', async () => {
    const { cookie } = await consentedUser();
    const { id } = await food();
    expect((await batch(cookie, [])).status).toBe(400);
    expect((await batch(cookie, Array.from({ length: MAX_BATCH_ITEMS + 1 }, () => grams(id)))).status).toBe(400);
    expect((await batch(cookie, [grams(id, 0)])).status).toBe(400);
    const res = await batch(cookie, [grams(id)], '2999-01-01');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_input', fields: { date: 'date_in_future' } });
  });

  it('needs the health data consent', async () => {
    const { cookie } = await signedInUser();
    const res = await batch(cookie, [grams((await food()).id)]);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: 'consent_required' });
  });
});

describe('GET /api/diary/recent', () => {
  it('leaves out cooking oils, which come with nearly every photographed dish', async () => {
    const { cookie } = await consentedUser();
    const oil = await seedUsdaFood({ name: 'Oil, canola', nameZh: '菜籽油', category: 'Fats and Oils' });
    const dish = await food();
    await batch(cookie, [grams(oil.id, 14), grams(oil.id, 14), grams(dish.id)]);
    const res = await authed(cookie, 'GET', '/api/diary/recent');
    const { frequent, recent } = (await res.json()) as Record<'frequent' | 'recent', { foodId: string }[]>;
    expect([...frequent, ...recent].map((f) => f.foodId)).toEqual([dish.id]);
  });
});
