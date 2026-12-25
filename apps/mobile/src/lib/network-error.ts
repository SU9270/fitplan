import { NoAnswerError } from './time-limit';

/**
 * Whether a request failed because it could not connect, or got no answer in time. Expo replaces the global fetch, and its
 * own rejects with a FetchError ("fetch failed: ..."), a class it does not export; other fetches
 * reject with a TypeError.
 */
export function isNetworkError(thrown: unknown): boolean {
  if (thrown instanceof TypeError || thrown instanceof NoAnswerError) return true;
  return thrown instanceof Error && thrown.message.startsWith('fetch failed');
}
