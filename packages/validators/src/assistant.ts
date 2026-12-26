import * as z from 'zod';
import { isoDateSchema, mealSchema } from './food';

/**
 * Version of the diet assistant's consent text (`assistant.consent.*` in the app), which names the
 * companies that get the conversation and the recordings. Change it with the text: consent to an
 * older version no longer counts.
 */
export const ASSISTANT_CONSENT_VERSION = 'deepseek-cloudflare-2026-12-26';
/** Questions one user may send per UTC day. */
export const ASSISTANT_MESSAGES_PER_DAY = 30;
/** Longest question, in characters. */
export const MAX_QUESTION_LENGTH = 500;
/** Longest earlier answer the app sends back; longer than any answer the server gives. */
export const MAX_ANSWER_LENGTH = 2000;
/** Messages of the conversation sent along with a question, that question included. */
export const MAX_CHAT_MESSAGES = 10;
export const MAX_AVOID_TEXT_LENGTH = 100;
/** Recordings one user may have turned into text per UTC day: twice the questions, for second tries. */
export const VOICE_RECORDINGS_PER_DAY = 60;
/** The app stops recording after this many seconds. */
export const MAX_RECORDING_SECONDS = 60;
/** Longest recording accepted as base64; a full minute from the app is about 0.35 million characters. */
export const MAX_RECORDING_BASE64 = 500_000;

/** The nine major allergens of US law, in the order the app shows them. */
export const ALLERGENS = ['peanut', 'tree_nut', 'milk', 'egg', 'fish', 'shellfish', 'soy', 'wheat', 'sesame'] as const;
export type Allergen = (typeof ALLERGENS)[number];
/** Meats some users never eat; anything else goes into their own words. */
export const AVOID_MEATS = ['pork', 'beef'] as const;
export type AvoidMeat = (typeof AVOID_MEATS)[number];

export const assistantConsentInputSchema = z.object({ version: z.string().min(1).max(64), granted: z.boolean() });
export type AssistantConsentInput = z.infer<typeof assistantConsentInputSchema>;

const choices = <T extends string>(values: readonly [T, ...T[]]) =>
  z.array(z.enum(values)).refine((chosen) => new Set(chosen).size === chosen.length, { message: 'duplicate_choice' });

/** Allergies and foods the user avoids. An empty `allergens` means they said they have none. */
export const foodRestrictionsSchema = z.object({
  allergens: choices(ALLERGENS),
  avoid: choices(AVOID_MEATS),
  avoidText: z.string().trim().max(MAX_AVOID_TEXT_LENGTH),
});
export type FoodRestrictions = z.infer<typeof foodRestrictionsSchema>;

const chatMessageSchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('user'), text: z.string().trim().min(1).max(MAX_QUESTION_LENGTH) }),
  z.object({ role: z.literal('assistant'), text: z.string().trim().min(1).max(MAX_ANSWER_LENGTH) }),
]);
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** POST /api/assistant/messages: the conversation so far, which the server does not keep. */
export const assistantMessagesInputSchema = z.object({
  /** The user's local date and the meal of the current time (the server has no time zone). */
  date: isoDateSchema,
  meal: mealSchema,
  locale: z.enum(['zh', 'en']),
  messages: z
    .array(chatMessageSchema)
    .min(1)
    .max(MAX_CHAT_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === 'user', { message: 'last_message_must_be_the_question' }),
});
export type AssistantMessagesInput = z.infer<typeof assistantMessagesInputSchema>;

/** POST /api/assistant/transcriptions: a spoken question. Neither the recording nor the text is kept. */
export const transcribeInputSchema = z.object({
  /** An .m4a file without a data: prefix. Every one starts with three zero bytes; the model reads the rest. */
  audioBase64: z.base64().startsWith('AAAA').max(MAX_RECORDING_BASE64),
  locale: z.enum(['zh', 'en']),
});
