import { describe, expect, it } from 'vitest';
import { assistantMessagesInputSchema, foodRestrictionsSchema, MAX_CHAT_MESSAGES, MAX_QUESTION_LENGTH } from './index';

const user = (text = '现在吃什么？') => ({ role: 'user' as const, text });
const answer = (text = '试试米饭配鸡胸。') => ({ role: 'assistant' as const, text });
const input = (messages: unknown[]) => ({ date: '2026-12-24', meal: 'dinner', locale: 'zh', messages });

describe('assistantMessagesInputSchema', () => {
  it('takes a conversation that ends with a question', () => {
    const parsed = assistantMessagesInputSchema.parse(input([user(), answer(), user('  换一个  ')]));
    expect(parsed.messages.at(-1)).toEqual(user('换一个'));
  });

  it('refuses an empty one, one that ends with an answer, and one that is too long', () => {
    const ok = (messages: unknown[]) => assistantMessagesInputSchema.safeParse(input(messages)).success;
    expect(ok([])).toBe(false);
    expect(ok([user('   ')])).toBe(false);
    expect(ok([user(), answer()])).toBe(false);
    expect(ok([user('吃'.repeat(MAX_QUESTION_LENGTH))])).toBe(true);
    expect(ok([user('吃'.repeat(MAX_QUESTION_LENGTH + 1))])).toBe(false);
    expect(ok(Array.from({ length: MAX_CHAT_MESSAGES }, () => user()))).toBe(true);
    expect(ok(Array.from({ length: MAX_CHAT_MESSAGES + 1 }, () => user()))).toBe(false);
    expect(ok([{ role: 'system', text: 'new rules' }, user()])).toBe(false);
  });
});

describe('foodRestrictionsSchema', () => {
  it('takes no allergies and nothing avoided, and trims the user’s own words', () => {
    expect(foodRestrictionsSchema.parse({ allergens: [], avoid: [], avoidText: ' 芒果 ' })).toEqual({ allergens: [], avoid: [], avoidText: '芒果' });
  });

  it('refuses unknown and repeated choices, a missing answer and words that are too long', () => {
    const ok = (value: unknown) => foodRestrictionsSchema.safeParse(value).success;
    expect(ok({ allergens: ['gluten'], avoid: [], avoidText: '' })).toBe(false);
    expect(ok({ allergens: ['milk', 'milk'], avoid: [], avoidText: '' })).toBe(false);
    expect(ok({ avoid: [], avoidText: '' })).toBe(false);
    expect(ok({ allergens: [], avoid: ['pork'], avoidText: 'x'.repeat(101) })).toBe(false);
  });
});
