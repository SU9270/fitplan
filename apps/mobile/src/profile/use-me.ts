import type { InferResponseType } from 'hono/client';
import { useCallback, useState } from 'react';
import { loadAssistantStatus, saveAssistantConsent } from '../assistant/requests';
import type { Loadable } from '../components/loadable';
import type { AssistantStatus, MealTemplate, PhotoStatus } from '../diary/api-types';
import { localDate } from '../diary/dates';
import { useLocale, type Locale } from '../i18n';
import { api } from '../lib/api';
import { call, callJson, type Failure, type Reply } from '../lib/request';
import { loadPhotoStatus, savePhotoConsent } from '../photo/consent';
import type { UnitSystem } from './format';

export type ProfileBody = InferResponseType<typeof api.api.me.profile.$get, 200>;
type Stats = InferResponseType<typeof api.api.diary.stats.$get, 200>;
type OwnFoods = InferResponseType<typeof api.api.foods.mine.$get, 200>['foods'];

/** What the Me tab knows and can change. Each part loads on its own, so one failure leaves the rest. */
export function useMe() {
  const { setLocale } = useLocale();
  const [profile, setProfile] = useState<Loadable<ProfileBody>>({ state: 'loading' });
  const [stats, setStats] = useState<Loadable<Stats>>({ state: 'loading' });
  const [foods, setFoods] = useState<Loadable<OwnFoods>>({ state: 'loading' });
  const [templates, setTemplates] = useState<Loadable<MealTemplate[]>>({ state: 'loading' });
  const [photos, setPhotos] = useState<Loadable<PhotoStatus>>({ state: 'loading' });
  const [assistant, setAssistant] = useState<Loadable<AssistantStatus>>({ state: 'loading' });
  /** Why a setting was not saved, or a meal not deleted. */
  const [settingsError, setSettingsError] = useState<Failure | null>(null);

  const load = useCallback(() => {
    const action = 'profile.loadError';
    async function settle<B, T>(request: Promise<Reply<B>>, set: (value: Loadable<T>) => void, dataOf: (body: B) => T) {
      const out = await request;
      if (out.kind === 'ok') set({ state: 'ready', data: dataOf(out.body) });
      if (out.kind === 'failed') set({ state: 'error', failure: out.failure });
    }
    const whole = <T>(body: T) => body;
    void settle(callJson(action, () => api.api.me.profile.$get()), setProfile, whole);
    void settle(callJson(action, () => api.api.diary.stats.$get({ query: { today: localDate(new Date()) } })), setStats, whole);
    void settle(callJson(action, () => api.api.foods.mine.$get()), setFoods, (body) => body.foods);
    void settle(callJson(action, () => api.api['meal-templates'].$get()), setTemplates, (body) => body.templates);
    void settle(loadPhotoStatus(), setPhotos, whole);
    void settle(loadAssistantStatus(), setAssistant, whole);
  }, []);

  const saved = profile.state === 'ready' ? profile.data.profile : null;

  async function deleteTemplate(template: MealTemplate) {
    setSettingsError(null);
    const out = await call('common.deleteError', () =>
      api.api['meal-templates'][':id'].$delete({ param: { id: template.id } }),
    );
    if (out.kind === 'signedOut') return;
    // Already gone counts as deleted.
    if (out.kind === 'failed' && out.failure.problem !== 'notFound') {
      setSettingsError(out.failure);
      return;
    }
    setTemplates((current) =>
      current.state === 'ready' ? { state: 'ready', data: current.data.filter((x) => x.id !== template.id) } : current,
    );
  }

  async function saveSettings(patch: { locale?: Locale; unitSystem?: UnitSystem }) {
    setSettingsError(null);
    if (patch.locale) setLocale(patch.locale);
    if (saved === null) return;
    const out = await callJson('profile.settings.error', () => api.api.me.settings.$patch({ json: patch }));
    if (out.kind === 'failed') setSettingsError(out.failure);
    if (out.kind !== 'ok') return;
    const { settings } = out.body;
    setProfile((current) =>
      current.state === 'ready' && current.data.profile
        ? {
            state: 'ready',
            data: {
              ...current.data,
              profile: { ...current.data.profile, unitSystem: settings.unitSystem, locale: settings.locale },
            },
          }
        : current,
    );
  }

  async function setPhotoConsent(granted: boolean) {
    setSettingsError(null);
    const out = await savePhotoConsent(granted);
    if (out.kind === 'failed') setSettingsError(out.failure);
    if (out.kind !== 'ok') return;
    setPhotos((current) =>
      current.state === 'ready' ? { state: 'ready', data: { ...current.data, consented: granted } } : current,
    );
  }

  async function setAssistantConsent(granted: boolean) {
    setSettingsError(null);
    const out = await saveAssistantConsent(granted);
    if (out.kind === 'failed') setSettingsError(out.failure);
    if (out.kind !== 'ok') return;
    setAssistant((current) =>
      current.state === 'ready'
        ? { state: 'ready', data: { ...current.data, consented: granted, restrictions: granted ? current.data.restrictions : null } }
        : current,
    );
  }

  return {
    profile,
    /** The questionnaire's answers; null while loading, after a failure, and before the first ones. */
    saved,
    stats,
    foods,
    templates,
    photos,
    assistant,
    settingsError,
    load,
    deleteTemplate,
    saveSettings,
    setPhotoConsent,
    setAssistantConsent,
  };
}

export type MeData = ReturnType<typeof useMe>;
