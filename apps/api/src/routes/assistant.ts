import {
  ASSISTANT_CONSENT_VERSION,
  assistantConsentInputSchema,
  assistantMessagesInputSchema,
  foodRestrictionsSchema,
} from '@fitplan/validators';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  askForUser,
  hasAssistantConsent,
  isHelpOnly,
  recordAssistantConsent,
  remainingQuestions,
  takeQuestion,
  withAnswerFoods,
} from '../assistant/assistant-service';
import { getRestrictions, saveRestrictions } from '../assistant/restrictions';
import { createDb } from '../db/client';
import type { AppEnv } from '../env';
import { requireSession } from '../middleware/require-session';
import { hasHealthDataConsent } from '../profile-service';
import { parseBody } from './parse';

/** Bytes; more than the longest conversation the schema allows. */
const MAX_BODY = 100_000;

/** Diet assistant: the app keeps the conversation and sends it along; nothing said in it is stored. */
export const assistantRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/status', async (c) => {
    const db = createDb(c.env.DB);
    const userId = c.var.user.id;
    const [helpOnly, consented, restrictions, remaining] = await Promise.all([
      isHelpOnly(db, userId),
      hasAssistantConsent(db, userId),
      getRestrictions(db, userId),
      remainingQuestions(db, userId),
    ]);
    return c.json({ available: !!c.env.DEEPSEEK_API_KEY, helpOnly, consented, restrictions, remaining });
  })
  .post('/consent', async (c) => {
    const body = await parseBody(c.req.raw, assistantConsentInputSchema);
    if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
    // Agreeing to an old text would not count: the user would agree again and again, to no effect.
    if (body.data.granted && body.data.version !== ASSISTANT_CONSENT_VERSION) return c.json({ code: 'outdated_version' as const }, 409);
    await recordAssistantConsent(createDb(c.env.DB), c.var.user.id, body.data);
    return c.json({ granted: body.data.granted }, 201);
  })
  .put('/restrictions', async (c) => {
    const db = createDb(c.env.DB);
    // Allergies are health data: they may be kept only with the assistant's own consent.
    if (!(await hasAssistantConsent(db, c.var.user.id))) return c.json({ code: 'assistant_consent_required' as const }, 403);
    const body = await parseBody(c.req.raw, foodRestrictionsSchema);
    if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
    await saveRestrictions(db, c.var.user.id, body.data);
    return c.json({ restrictions: body.data });
  })
  .post(
    '/messages',
    bodyLimit({ maxSize: MAX_BODY, onError: (c) => c.json({ code: 'too_large' as const }, 413) }),
    async (c) => {
      const db = createDb(c.env.DB);
      const userId = c.var.user.id;
      const apiKey = c.env.DEEPSEEK_API_KEY;
      if (!apiKey) return c.json({ code: 'unavailable' as const }, 503);
      // Read together to save time; when several are missing, the first one here is the answer.
      const [healthConsent, helpOnly, assistantConsent, restrictions] = await Promise.all([
        hasHealthDataConsent(db, userId),
        isHelpOnly(db, userId),
        hasAssistantConsent(db, userId),
        getRestrictions(db, userId),
      ]);
      if (!healthConsent) return c.json({ code: 'consent_required' as const }, 403);
      if (helpOnly) return c.json({ code: 'help_only' as const }, 403);
      if (!assistantConsent) return c.json({ code: 'assistant_consent_required' as const }, 403);
      if (restrictions === null) return c.json({ code: 'restrictions_required' as const }, 403);
      const body = await parseBody(c.req.raw, assistantMessagesInputSchema);
      if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
      if (!(await takeQuestion(db, userId))) return c.json({ code: 'daily_limit' as const }, 429);

      const reply = await askForUser(apiKey, c.env, db, userId, body.data, restrictions);
      if (reply === null) return c.json({ code: 'model_error' as const }, 502);
      if (reply.kind === 'failed' && reply.reason === 'too_slow') return c.json({ code: 'too_slow' as const }, 504);
      // Refused, cut off, unreadable, or nothing left after the checks: the user may ask in other words.
      return c.json({ answer: reply.kind === 'ok' ? await withAnswerFoods(db, userId, reply.answer) : null });
    },
  );
