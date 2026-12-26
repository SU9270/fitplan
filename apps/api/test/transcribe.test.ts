import { describe, expect, it } from 'vitest';
import { tidyTranscript } from '../src/assistant/transcribe';

describe('tidyTranscript', () => {
  it.each([
    // Real answers of the model to recordings of Simplified Chinese speakers.
    ['我只有微波爐,能做什么吃?', '我只有微波炉，能做什么吃？'],
    ['雞胸肉。', '鸡胸肉。'],
    ['我在Trader Juice,买点什么当早餐?', '我在Trader Juice，买点什么当早餐？'],
    ['我对花生过敏, 午饭吃什么?', '我对花生过敏，午饭吃什么？'],
    // Numbers and English stay as they are.
    ['豆浆 1,000 毫升', '豆浆 1,000 毫升'],
    ['I only have a microwave, what can I make?', 'I only have a microwave, what can I make?'],
    ['  ', ''],
  ])('%j becomes %j', (heard, tidy) => {
    expect(tidyTranscript(heard)).toBe(tidy);
  });
});
