import type { AssistantPage } from './pages';

/**
 * Written answers, shown without asking the model. When a feature changes, change these texts
 * (`assistant.faq.*`) and the assistant's own guide (apps/api/src/assistant/guide.ts) with it.
 */
export const FAQ = [
  { id: 'add', page: 'today' },
  { id: 'photo', page: 'search' },
  { id: 'edit', page: 'today' },
  { id: 'target', page: 'me' },
  { id: 'gap', page: 'today' },
  { id: 'again', page: 'today' },
  { id: 'template', page: 'today' },
  { id: 'missing', page: 'search' },
] as const satisfies readonly { id: string; page: AssistantPage }[];

/** How many are shown before 「更多用法」. */
export const FIRST_FAQ = 3;
