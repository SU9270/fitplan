import type { AppType } from '@fitplan/api';
import { hc } from 'hono/client';
import { authClient } from './auth-client';
import { getBaseUrl } from './base-url';
import { AI_REQUEST_LIMIT_MS, limitedFetch, REQUEST_LIMIT_MS } from './time-limit';

/**
 * Typed Hono RPC client for the FitPlan API, e.g. `api.api.me.profile.$get()`.
 * Each request carries the Better Auth session cookie read from SecureStore. React
 * Native's fetch has no cookie jar we control, so `credentials: 'omit'` keeps it from
 * interfering with the header we set (per the Better Auth Expo docs).
 */
export const api = hc<AppType>(getBaseUrl(), {
  headers: async (): Promise<Record<string, string>> => {
    const cookie = await authClient.getCookie();
    return cookie ? { Cookie: cookie } : {};
  },
  init: { credentials: 'omit' },
  fetch: limitedFetch(REQUEST_LIMIT_MS),
});

/** Second argument for the requests that wait for the AI, which take longer than the others. */
export const WAITS_FOR_AI = { fetch: limitedFetch(AI_REQUEST_LIMIT_MS) };

