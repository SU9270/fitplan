import { ASSISTANT_CONSENT_VERSION, type FoodRestrictions } from '@fitplan/validators';
import type { MessageKey } from '../i18n';
import { api } from '../lib/api';
import { call, callJson } from '../lib/request';

/**
 * What the user agrees to, on the consent page and in the settings. It names the companies that
 * get the conversation and the recordings: change it together with `ASSISTANT_CONSENT_VERSION`, so everyone is asked again.
 */
export const ASSISTANT_CONSENT_TEXTS = [
  'assistant.consent.where',
  'assistant.consent.voice',
  'assistant.consent.never',
  'assistant.consent.keep',
  'assistant.consent.ai',
  'assistant.consent.private',
] as const satisfies readonly MessageKey[];

export const loadAssistantStatus = () => callJson('profile.loadError', () => api.api.assistant.status.$get());

let changes = 0;
/** Goes up when the allergies or the consent change: cards from before may hold a food that is out now. */
export const restrictionChanges = () => changes;

async function noting<T extends { kind: string }>(saving: Promise<T>): Promise<T> {
  const out = await saving;
  if (out.kind === 'ok') changes += 1;
  return out;
}

export const saveAssistantConsent = (granted: boolean) =>
  noting(call('photo.consent.error', () => api.api.assistant.consent.$post({ json: { version: ASSISTANT_CONSENT_VERSION, granted } })));

export const saveRestrictions = (restrictions: FoodRestrictions) =>
  noting(call('restrictions.error', () => api.api.assistant.restrictions.$put({ json: restrictions })));
