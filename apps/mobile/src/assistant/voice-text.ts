import { MAX_QUESTION_LENGTH } from '@fitplan/validators';

/** What is in the input after something was said: added to what was already written, never over it. */
export function withHeard(draft: string, heard: string): string {
  const written = draft.trimEnd();
  // Chinese needs no space between sentences, English does.
  const space = /[\p{Script=Latin}\d.,!?;:]$/u.test(written) && /^[\p{Script=Latin}\d]/u.test(heard) ? ' ' : '';
  return `${written}${space}${heard}`.slice(0, MAX_QUESTION_LENGTH);
}

/** 65 → "1:05" */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
