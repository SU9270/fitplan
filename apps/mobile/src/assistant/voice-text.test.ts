import { MAX_QUESTION_LENGTH } from '@fitplan/validators';
import { clock, withHeard } from './voice-text';

describe('withHeard', () => {
  it.each([
    ['', '我只有微波炉。', '我只有微波炉。'],
    ['我只有微波炉，', '能做什么吃？', '我只有微波炉，能做什么吃？'],
    ['I have eggs.', 'What can I make?', 'I have eggs. What can I make?'],
    ['I have eggs.  ', 'What can I make?', 'I have eggs. What can I make?'],
    ['我在 Target', '买点什么？', '我在 Target买点什么？'],
  ])('%j and %j give %j', (draft, heard, both) => {
    expect(withHeard(draft, heard)).toBe(both);
  });

  it('keeps to the longest question the server takes', () => {
    expect(withHeard('吃'.repeat(MAX_QUESTION_LENGTH - 2), '什么都行')).toBe(`${'吃'.repeat(MAX_QUESTION_LENGTH - 2)}什么`);
  });
});

describe('clock', () => {
  it('counts minutes and seconds', () => {
    expect([0, 9, 59, 60, 65].map(clock)).toEqual(['0:00', '0:09', '0:59', '1:00', '1:05']);
  });
});
