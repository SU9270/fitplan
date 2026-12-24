import { router } from 'expo-router';
import type { MessageKey } from '../i18n';
import { localDate } from '../diary/dates';
import { mealAt } from '../library/library-view';
import type { Answer } from './chat';

export type AssistantPage = NonNullable<Answer['page']>;

/** Where an answer can lead. `file`: under `src/app`, checked by a test. */
export const PAGE_LINKS = {
  today: { label: 'assistant.goto.today', file: '(tabs)/today.tsx' },
  search: { label: 'assistant.goto.search', file: 'food/search.tsx' },
  library: { label: 'assistant.goto.library', file: '(tabs)/library.tsx' },
  me: { label: 'assistant.goto.me', file: '(tabs)/me.tsx' },
} as const satisfies Record<AssistantPage, { label: MessageKey; file: string }>;

export function openPage(page: AssistantPage): void {
  if (page === 'search') {
    const now = new Date();
    router.push({ pathname: '/food/search', params: { date: localDate(now), meal: mealAt(now) } });
  } else {
    router.navigate(`/${page}`);
  }
}
