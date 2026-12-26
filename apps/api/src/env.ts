import type { SessionData, SessionUser } from './auth';

/** Bindings available to the Worker (see wrangler.jsonc and .dev.vars.example). */
export interface Env {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  /** Anything other than "development" is treated as production (wrangler.jsonc defaults to "production"). */
  ENVIRONMENT?: 'development' | 'production';
  /** Recognises meal photos and answers in the diet assistant. Without it the app offers neither. */
  DEEPSEEK_API_KEY?: string;
  /** A DeepSeek model that reads images (wrangler.jsonc). */
  MEAL_PHOTO_MODEL: string;
  /** The DeepSeek model of the diet assistant (wrangler.jsonc). */
  ASSISTANT_MODEL: string;
  /** Cloudflare's own AI, which turns spoken questions into text. Also in local development it runs at Cloudflare. */
  AI: Ai;
}

/** Hono environment. `user` / `session` are set by the `requireSession` middleware. */
export interface AppEnv {
  Bindings: Env;
  Variables: { user: SessionUser; session: SessionData };
}
