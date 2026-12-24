import type { DiaryEntry } from './api-types';

/**
 * The entries Today last loaded, so the entry editor can open one without another request.
 * Module state is enough: the editor is only reachable from Today, which fills this first.
 */
const entries = new Map<string, DiaryEntry>();

export function rememberEntries(list: readonly DiaryEntry[]): void {
  entries.clear();
  for (const entry of list) entries.set(entry.id, entry);
}

export function rememberedEntry(id: string): DiaryEntry | undefined {
  return entries.get(id);
}

/** All entries Today last loaded (to name a meal being saved as "我的餐", or to see that a meal is empty). */
export function rememberedEntries(): DiaryEntry[] {
  return [...entries.values()];
}
