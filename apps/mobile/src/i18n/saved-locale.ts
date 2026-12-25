import * as SecureStore from 'expo-secure-store';

const KEY = 'fitplan.locale';

/**
 * The language last used on this phone. The profile has it too, but that needs the server: without
 * this, someone with an English phone would read "can't reach the server" in English although they
 * chose Chinese. Not a secret; SecureStore is simply the storage the app already has, and it can
 * be read before the first screen.
 */
export function savedLocale(): string | null {
  try {
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

/** Failing to save only means that the next start uses the phone's language again. */
export function saveLocale(locale: string): void {
  try {
    if (SecureStore.getItem(KEY) !== locale) SecureStore.setItem(KEY, locale);
  } catch {
    // See above.
  }
}
