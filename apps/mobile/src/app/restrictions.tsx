import type { FoodRestrictions } from '@fitplan/validators';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { loadAssistantStatus } from '../assistant/requests';
import { ErrorText, PrimaryButton } from '../components/form';
import { RestrictionsForm } from '../components/restrictions-form';
import { Screen } from '../components/screen';
import { ScreenHeader } from '../components/screen-header';
import { useLocale } from '../i18n';
import { failureText, problemOfThrown, type Failure } from '../lib/request';
import { tokens } from '../theme/tokens';

type Loaded = { state: 'loading' } | { state: 'failed'; failure: Failure } | { state: 'ready'; restrictions: FoodRestrictions | null };

/** Allergies and foods to avoid, opened from the settings. The assistant asks for them itself the first time. */
export default function Restrictions() {
  const { t } = useLocale();
  const [saved, setSaved] = useState<Loaded>({ state: 'loading' });

  const load = useCallback(async () => {
    setSaved({ state: 'loading' });
    const out = await loadAssistantStatus();
    if (out.kind === 'failed') setSaved({ state: 'failed', failure: out.failure });
    if (out.kind !== 'ok') return;
    try {
      setSaved({ state: 'ready', restrictions: (await out.res.json()).restrictions });
    } catch (thrown) {
      setSaved({ state: 'failed', failure: { action: 'profile.loadError', problem: problemOfThrown(thrown) } });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen fill>
      <ScreenHeader title={saved.state === 'ready' ? '' : t('restrictions.title')} />
      {saved.state === 'loading' ? (
        <ActivityIndicator color={tokens.color.primary} accessibilityLabel={t('gate.loading')} />
      ) : saved.state === 'failed' ? (
        <>
          <ErrorText message={failureText(saved.failure, t)} />
          <PrimaryButton title={t('gate.error.retry')} onPress={() => void load()} />
        </>
      ) : (
        <RestrictionsForm initial={saved.restrictions} onSaved={() => router.back()} />
      )}
    </Screen>
  );
}
