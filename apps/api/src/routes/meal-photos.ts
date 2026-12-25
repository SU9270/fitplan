import { MAX_PHOTO_BASE64, PHOTO_CONSENT_VERSION, photoConsentInputSchema, recognizePhotoInputSchema } from '@fitplan/validators';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createDb } from '../db/client';
import type { AppEnv } from '../env';
import {
  hasPhotoConsent,
  loadFoodOptions,
  recognizePhoto,
  recordPhotoConsent,
  remainingPhotos,
  takePhotoUse,
  withFoods,
} from '../meal-photos/meal-photo-service';
import { requireSession } from '../middleware/require-session';
import { hasHealthDataConsent } from '../profile-service';
import { parseBody } from './parse';

/** Room for the JSON around the photo. */
const JSON_OVERHEAD = 1000;

/** Meal photos: recognise the foods; the app has the user check them and logs them with /api/diary/entries/batch. */
export const mealPhotoRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/status', async (c) => {
    const db = createDb(c.env.DB);
    const [consented, remaining] = await Promise.all([
      hasPhotoConsent(db, c.var.user.id),
      remainingPhotos(db, c.var.user.id),
    ]);
    return c.json({ available: !!c.env.DEEPSEEK_API_KEY, consented, remaining });
  })
  .post('/consent', async (c) => {
    const body = await parseBody(c.req.raw, photoConsentInputSchema);
    if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
    // Agreeing to an old text would not count: the user would agree again and again, to no effect.
    if (body.data.granted && body.data.version !== PHOTO_CONSENT_VERSION) return c.json({ code: 'outdated_version' as const }, 409);
    await recordPhotoConsent(createDb(c.env.DB), c.var.user.id, body.data);
    return c.json({ granted: body.data.granted }, 201);
  })
  .post(
    '/recognize',
    bodyLimit({ maxSize: MAX_PHOTO_BASE64 + JSON_OVERHEAD, onError: (c) => c.json({ code: 'too_large' as const }, 413) }),
    async (c) => {
      const db = createDb(c.env.DB);
      const userId = c.var.user.id;
      const apiKey = c.env.DEEPSEEK_API_KEY;
      if (!apiKey) return c.json({ code: 'unavailable' as const }, 503);
      const [healthConsent, photoConsent] = await Promise.all([hasHealthDataConsent(db, userId), hasPhotoConsent(db, userId)]);
      if (!healthConsent) return c.json({ code: 'consent_required' as const }, 403);
      if (!photoConsent) return c.json({ code: 'photo_consent_required' as const }, 403);
      const body = await parseBody(c.req.raw, recognizePhotoInputSchema);
      if (!body.ok) return c.json({ error: 'invalid_input' as const, fields: body.fields }, 400);
      if (!(await takePhotoUse(db, userId))) return c.json({ code: 'daily_limit' as const }, 429);

      const recognition = await recognizePhoto(apiKey, c.env, body.data.jpegBase64, await loadFoodOptions(db));
      if (recognition === null) return c.json({ code: 'model_error' as const }, 502);
      if (recognition.kind === 'failed' && recognition.reason === 'too_slow') return c.json({ code: 'too_slow' as const }, 504);
      // Refused, cut off or unreadable: for the user the same as a photo without food.
      const items = recognition.kind === 'ok' ? recognition.items : [];
      return c.json({ items: await withFoods(db, userId, items) });
    },
  );
