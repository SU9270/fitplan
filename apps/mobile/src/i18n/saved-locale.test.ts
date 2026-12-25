const mockStore = new Map<string, string>();
let mockBroken = false;
jest.mock('expo-secure-store', () => ({
  getItem: (key: string) => {
    if (mockBroken) throw new Error('locked');
    return mockStore.get(key) ?? null;
  },
  setItem: (key: string, value: string) => {
    if (mockBroken) throw new Error('locked');
    mockStore.set(key, value);
  },
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));

/** The app as it starts: the language is chosen when the module loads. */
function start(): typeof import('./index') {
  let i18n: typeof import('./index') | undefined;
  jest.isolateModules(() => {
    i18n = jest.requireActual('./index');
  });
  if (!i18n) throw new Error('not loaded');
  return i18n;
}

beforeEach(() => {
  mockStore.clear();
  mockBroken = false;
});

describe('the language at the start, before the server has answered', () => {
  it("is the phone's the first time", () => {
    expect(start().getLocale()).toBe('en');
  });

  it('is the one chosen last time after that', () => {
    start().setLocale('zh');
    expect(start().getLocale()).toBe('zh');
    start().setLocale('en');
    expect(start().getLocale()).toBe('en');
  });

  it("falls back to the phone's when the saved one cannot be read or is unknown", () => {
    mockStore.set('fitplan.locale', 'fr');
    expect(start().getLocale()).toBe('en');
    mockBroken = true;
    const i18n = start();
    expect(i18n.getLocale()).toBe('en');
    i18n.setLocale('zh');
    expect(i18n.getLocale()).toBe('zh');
  });
});
