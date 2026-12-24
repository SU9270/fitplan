import { existsSync } from 'node:fs';
import path from 'node:path';
import { GUIDE } from '../../../api/src/assistant/guide';
import { en } from '../i18n/en';
import { zh } from '../i18n/zh';
import { FAQ, FIRST_FAQ } from './faq';
import { PAGE_LINKS } from './pages';

/** 「昨天的晚餐」 is the text 「昨天的{meal}」, 「全天还差」 the start of 「全天还差：{list}」; buttons may start with "+ " or "☆ ". */
function isTextOf(dictionary: Record<string, string>, name: string): boolean {
  const bare = name.replace(/^[+＋☆★]\s*/, '');
  return Object.values(dictionary).some((text) => {
    if (/^[：:]\s*\{/.test(text.slice(bare.length)) && text.startsWith(bare)) return true;
    const pattern = text.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return pattern.length > 1 ? pattern.join('').length > 1 && new RegExp(`^${pattern.join('.+')}$`).test(bare) : text === bare;
  });
}
const named = (text: string, quotes: RegExp) => [...text.matchAll(quotes)].map((m) => m[1] ?? '').filter((name) => !/^[+＋×]$/.test(name));
const ZH_NAMES = /「([^「」]+)」/g;
const EN_NAMES = /“([^“”]+)”/g;

describe('what the assistant and the FAQ say about the app', () => {
  it('uses only names that are on screen', () => {
    const faqOf = (dictionary: typeof zh | typeof en) => FAQ.map(({ id }) => dictionary[`assistant.faq.${id}.a`]).join('\n');
    const wrong = [
      ...named(GUIDE.zh + faqOf(zh), ZH_NAMES).filter((name) => !isTextOf(zh, name)),
      ...named(GUIDE.en + faqOf(en), EN_NAMES).filter((name) => !isTextOf(en, name)),
    ];
    expect(wrong).toEqual([]);
    expect(named(GUIDE.zh, ZH_NAMES).length).toBeGreaterThan(40);
    expect(named(GUIDE.en, EN_NAMES).length).toBeGreaterThan(40);
  });

  it('shows the first questions, and has each question once', () => {
    expect(FAQ).toHaveLength(8);
    expect(new Set(FAQ.map(({ id }) => id)).size).toBe(8);
    expect(FIRST_FAQ).toBe(3);
  });

  it('leads to pages that exist', () => {
    for (const { file } of Object.values(PAGE_LINKS)) expect([file, existsSync(path.join(__dirname, '..', 'app', file))]).toEqual([file, true]);
  });
});
