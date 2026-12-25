import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { ErrorText, PrimaryButton, TextButton } from '../../components/form';
import { MealReview } from '../../components/meal-review';
import { Screen } from '../../components/screen';
import { ScreenHeader } from '../../components/screen-header';
import type { MealPhotoItem } from '../../diary/api-types';
import { localDate } from '../../diary/dates';
import { dateParam, mealParam } from '../../diary/route-params';
import { useLocale } from '../../i18n';
import { api, WAITS_FOR_AI } from '../../lib/api';
import { call, failureText, problemOfThrown, type Failure } from '../../lib/request';
import { currentPhoto, setCurrentPhoto } from '../../photo/hand-over';
import { tokens } from '../../theme/tokens';

type Asked = { state: 'asking' } | { state: 'failed'; failure: Failure } | { state: 'empty' } | { state: 'review'; items: MealPhotoItem[] };

/** The foods recognised in the photo, for the user to correct; nothing is logged before 「添加到…」. */
export default function PhotoReview() {
  const { t } = useLocale();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const date = dateParam(params.date, localDate(new Date()));
  const meal = mealParam(params.meal);
  const [photo] = useState(currentPhoto);
  const [asked, setAsked] = useState<Asked>({ state: 'asking' });
  /** Counts up on every question and on leaving, so a late answer changes nothing. */
  const question = useRef(0);

  const ask = useCallback(async () => {
    if (!photo) return;
    const mine = ++question.current;
    setAsked({ state: 'asking' });
    const out = await call('photo.error', () =>
      api.api['meal-photos'].recognize.$post({ json: { jpegBase64: photo.base64 } }, WAITS_FOR_AI),
    );
    if (out.kind === 'signedOut' || mine !== question.current) return;
    if (out.kind === 'failed') {
      setAsked({ state: 'failed', failure: out.failure });
      return;
    }
    try {
      const { items } = await out.res.json();
      if (mine !== question.current) return;
      setAsked(items.length > 0 ? { state: 'review', items } : { state: 'empty' });
    } catch (thrown) {
      // The connection broke halfway through the answer.
      if (mine !== question.current) return;
      setAsked({ state: 'failed', failure: { action: 'photo.error', problem: problemOfThrown(thrown) } });
    }
  }, [photo]);

  useEffect(() => {
    void ask();
    return () => {
      question.current += 1;
      setCurrentPhoto(null);
    };
  }, [ask]);

  if (!photo) return <Redirect href="/today" />;

  return (
    <Screen>
      <ScreenHeader title={t('photo.title')} />
      <Image
        accessibilityLabel={t('photo.alt')}
        source={{ uri: `data:image/jpeg;base64,${photo.base64}` }}
        resizeMode="cover"
        style={styles.photo}
      />

      {asked.state === 'asking' ? (
        <>
          <View accessible accessibilityLiveRegion="polite" style={styles.asking}>
            <ActivityIndicator color={tokens.color.primary} />
            <Text style={styles.muted}>{t('photo.asking')}</Text>
          </View>
          <TextButton tone="quiet" title={t('common.cancel')} onPress={() => router.back()} />
        </>
      ) : null}

      {asked.state === 'failed' ? (
        <>
          <ErrorText message={recognizeFailureText(asked.failure, t)} />
          {asked.failure.problem === 'consent' || asked.failure.problem === 'limit' ? null : (
            <PrimaryButton title={t('gate.error.retry')} onPress={() => void ask()} />
          )}
          <TextButton tone="quiet" title={t('photo.back')} onPress={() => router.back()} />
        </>
      ) : null}

      {asked.state === 'empty' ? (
        <>
          <Text style={styles.muted}>{t('photo.empty')}</Text>
          <PrimaryButton title={t('photo.back')} onPress={() => router.back()} />
        </>
      ) : null}

      {asked.state === 'review' ? <MealReview items={asked.items} date={date} meal={meal} hint={t('photo.hint')} /> : null}
    </Screen>
  );
}

/** Here a missing consent is the one for photos, and the limit is the daily one. */
function recognizeFailureText(failure: Failure, t: ReturnType<typeof useLocale>['t']): string {
  if (failure.problem === 'consent') return t('photo.needConsent');
  if (failure.problem === 'limit') return t('photo.usedUp');
  return failureText(failure, t);
}

const PHOTO_HEIGHT = 180;

const styles = StyleSheet.create({
  photo: {
    width: '100%',
    height: PHOTO_HEIGHT,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.color.card,
  },
  asking: {
    alignItems: 'center',
    gap: tokens.space.md,
    paddingVertical: tokens.space.xl,
  },
  muted: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
});
