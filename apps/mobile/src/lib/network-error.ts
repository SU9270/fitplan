/**
 * Whether a request failed because it could not connect. Expo replaces the global fetch, and its
 * own rejects with a FetchError ("fetch failed: ..."), a class it does not export; other fetches
 * reject with a TypeError.
 */
export function isNetworkError(thrown: unknown): boolean {
  if (thrown instanceof TypeError) return true;
  return thrown instanceof Error && thrown.message.startsWith('fetch failed');
}
