import { PHOTO_CONSENT_VERSION } from '@fitplan/validators';
import type { MessageKey } from '../i18n';
import { api } from '../lib/api';
import { call, callJson } from '../lib/request';

/**
 * What the user agrees to, on the consent page and in the settings. It names the company that gets
 * the photo: change it together with `PHOTO_CONSENT_VERSION`, so everyone is asked again.
 */
export const PHOTO_CONSENT_TEXTS = [
  'photo.consent.where',
  'photo.consent.keep',
  'photo.consent.only',
  'photo.consent.ai',
] as const satisfies readonly MessageKey[];

export function savePhotoConsent(granted: boolean) {
  return call('photo.consent.error', () =>
    api.api['meal-photos'].consent.$post({ json: { version: PHOTO_CONSENT_VERSION, granted } }),
  );
}

export function loadPhotoStatus() {
  return callJson('profile.loadError', () => api.api['meal-photos'].status.$get());
}
