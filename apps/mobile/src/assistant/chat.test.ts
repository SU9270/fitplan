import { MAX_ANSWER_LENGTH, MAX_CHAT_MESSAGES } from '@fitplan/validators';
import type { ReviewFood } from '../diary/api-types';
import { answered, asked, isAsking, messagesFor, settled, usualKcal, type Answer, type Exchange } from './chat';

const food = (nameZh: string, kcal: number | null = 100, grams = 100): ReviewFood => ({
  id: nameZh,
  source: 'usda',
  name: `${nameZh} (USDA)`,
  nameZh,
  slot: 'other',
  per100g: { kcal, proteinG: 1, carbsG: 1, fatG: 1 },
  portions: [],
  usual: { portionId: null, portionLabel: null, quantity: grams, grams },
});
const answer = (text: string, extra: Partial<Answer> = {}): Answer => ({ text, sets: [], foods: [], page: null, ...extra });
const talk = (...turns: [string, Exchange['outcome']][]) =>
  turns.reduce<Exchange[]>((list, [question, outcome], id) => settled(asked(list, id, question), id, outcome), []);

describe('the conversation', () => {
  it('waits for one answer at a time and keeps it with its question', () => {
    const waiting = asked([], 1, '晚饭吃什么');
    expect(isAsking(waiting)).toBe(true);
    const done = settled(waiting, 1, answered(answer('试试这个')));
    expect(isAsking(done)).toBe(false);
    expect(done).toEqual([{ id: 1, question: '晚饭吃什么', outcome: { state: 'answered', answer: answer('试试这个') } }]);
  });

  it('ignores an answer that comes after 「取消」 or for a cleared conversation', () => {
    const cancelled = settled(asked([], 1, '晚饭吃什么'), 1, { state: 'cancelled' });
    expect(settled(cancelled, 1, answered(answer('迟到的回答')))).toEqual(cancelled);
    expect(settled([], 1, answered(answer('迟到的回答')))).toEqual([]);
  });

  it('asks again in the place of the question that failed', () => {
    const failed = talk(['A', answered(answer('a'))], ['B', { state: 'failed', failure: { action: 'assistant.error', problem: 'network' } }]);
    const again = asked(failed, 7, 'B', 1);
    expect(again.map((e) => [e.id, e.question, e.outcome.state])).toEqual([[0, 'A', 'answered'], [7, 'B', 'asking']]);
  });
});

describe('messagesFor', () => {
  it('sends the answered questions and the new one', () => {
    const list = talk(
      ['A', answered(answer('a'))],
      ['B', { state: 'cancelled' }],
      ['C', { state: 'empty' }],
      ['D', { state: 'failed', failure: { action: 'assistant.error', problem: 'server' } }],
    );
    expect(messagesFor(list, 'E')).toEqual([
      { role: 'user', text: 'A' },
      { role: 'assistant', text: 'a' },
      { role: 'user', text: 'E' },
    ]);
  });

  it('says which cards and foods were shown, so 「换一个」 makes sense', () => {
    const shown = answer('试试这个。', {
      sets: [{ title: '番茄炒蛋饭', foods: [food('炒蛋'), food('白米饭')], meal: 'dinner' }, { title: null, foods: [food('香蕉')], meal: null }],
      foods: [food('水煮蛋')],
    });
    expect(messagesFor(talk(['A', answered(shown)]), 'B')[1]?.text).toBe(
      '试试这个。\n[Cards shown: 番茄炒蛋饭 (炒蛋、白米饭); 香蕉]\n[Foods shown: 水煮蛋]',
    );
    expect(messagesFor(talk(['A', answered(answer('', { foods: [food('水煮蛋')] }))]), 'B')[1]?.text).toBe('[Foods shown: 水煮蛋]');
  });

  it('keeps to the limits of the server and starts with a question', () => {
    const long = answer('好'.repeat(MAX_ANSWER_LENGTH + 50));
    const list = talk(...Array.from({ length: 12 }, (_, i): [string, Exchange['outcome']] => [`Q${i}`, answered(long)]));
    const messages = messagesFor(list, '最后');
    expect(messages.length).toBeLessThanOrEqual(MAX_CHAT_MESSAGES);
    expect(messages[0]).toEqual({ role: 'user', text: 'Q8' });
    expect(messages.at(-1)).toEqual({ role: 'user', text: '最后' });
    expect(Math.max(...messages.map((m) => m.text.length))).toBe(MAX_ANSWER_LENGTH);
  });
});

describe('usualKcal', () => {
  it('adds up the usual amounts, and has no total when a food has no calories', () => {
    expect(usualKcal([food('a', 130, 158), food('b', 200, 50)])).toBe(Math.round(1.3 * 158 + 100));
    expect(usualKcal([food('a', 130), food('b', null)])).toBeNull();
  });
});
