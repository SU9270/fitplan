import {
  ASSISTANT_CONSENT_VERSION,
  assistantConsentInputSchema,
  assistantMessagesInputSchema,
  foodRestrictionsSchema,
  MAX_RECORDING_BASE64,
  transcribeInputSchema,
} from '@fitplan/validators';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  askForUser,
  assistantAccess,
  hasAssistantConsent,
  isHelpOnly,
  recordAssistantConsent,
  remainingQuestions,
  takeQuestion,
  takeRecording,
  withAnswerFoods,
} from '../assistant/assistant-service';
import { getRestrictions, saveRestrictions } from '../assistant/restrictions';
import { transcribe } from '../assistant/transcribe';
import { createDb } from '../db/client';
import type { AppEnv } from '../env';
import { requireSession } from '../middleware/require-session';
import { parseBody } from './parse';

/** Bytes; more than the longest conversation the schema allows. */
const MAX_BODY = 100_000;
/** Room for the JSON around a recording. */
const JSON_OVERHEAD = 1000;

/** Diet assistant: the app keeps the conversation and sends it along; nothing written or said in it is stored. */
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
      const access = await assistantAccess(db, userId);
      if (access.missing) return c.json({ code: access.missing }, 403);
      const body = await parseBody(c.req.raw, assistantMessagesInputSchema);
      if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
      if (!(await takeQuestion(db, userId))) return c.json({ code: 'daily_limit' as const }, 429);

      const reply = await askForUser(apiKey, c.env, db, userId, body.data, access.restrictions);
      if (reply === null) return c.json({ code: 'model_error' as const }, 502);
      if (reply.kind === 'failed' && reply.reason === 'too_slow') return c.json({ code: 'too_slow' as const }, 504);
      // Refused, cut off, unreadable, or nothing left after the checks: the user may ask in other words.
      return c.json({ answer: reply.kind === 'ok' ? await withAnswerFoods(db, userId, reply.answer) : null });
    },
  )
  .post(
    '/transcriptions',
    bodyLimit({ maxSize: MAX_RECORDING_BASE64 + JSON_OVERHEAD, onError: (c) => c.json({ code: 'too_large' as const }, 413) }),
    async (c) => {
      const db = createDb(c.env.DB);
      const userId = c.var.user.id;
      const access = await assistantAccess(db, userId);
      if (access.missing) return c.json({ code: access.missing }, 403);
      const body = await parseBody(c.req.raw, transcribeInputSchema);
      if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
      if (!(await takeRecording(db, userId))) return c.json({ code: 'daily_limit' as const }, 429);

      const heard = await transcribe(c.env.AI, body.data.audioBase64, body.data.locale);
      if (heard.kind === 'failed') {
        return heard.reason === 'too_slow' ? c.json({ code: 'too_slow' as const }, 504) : c.json({ code: 'model_error' as const }, 502);
      }
      return c.json({ text: heard.text });
    },
  );
