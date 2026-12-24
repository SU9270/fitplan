import { MAX_BATCH_ITEMS } from '@fitplan/validators';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { Card, CardHeader } from '../../components/card';
import { ErrorText, PrimaryButton, SoftButton, TextButton } from '../../components/form';
import { ReviewFoodCard } from '../../components/review-food';
import { Screen } from '../../components/screen';
import { ScreenHeader } from '../../components/screen-header';
import { localDate } from '../../diary/dates';
import { dateParam, mealParam } from '../../diary/route-params';
import { useLocale } from '../../i18n';
import { api } from '../../lib/api';
import { call, failureText, problemOfThrown, type Failure } from '../../lib/request';
import { createInFlightGuard } from '../../onboarding/in-flight';
import { currentPhoto, requestFood, setCurrentPhoto } from '../../photo/hand-over';
import {
  addOrReplace,
  changeAmount,
  missingCount,
  removeRow,
  reviewItems,
  reviewTotal,
  rowsFrom,
  type ReviewRow,
} from '../../photo/review';
import { tokens } from '../../theme/tokens';

type Asked = { state: 'asking' } | { state: 'failed'; failure: Failure } | { state: 'empty' } | { state: 'review' };

/** The foods recognised in the photo, for the user to correct; nothing is logged before 「添加到…」. */
export default function PhotoReview() {
  const { t } = useLocale();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const date = dateParam(params.date, localDate(new Date()));
  const meal = mealParam(params.meal);
  const [photo] = useState(currentPhoto);
  const [asked, setAsked] = useState<Asked>({ state: 'asking' });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [saveFailure, setSaveFailure] = useState<Failure | null>(null);
  const [runExclusive] = useState(createInFlightGuard);
  /** Counts up on every question and on leaving, so a late answer changes nothing. */
  const question = useRef(0);

  const ask = useCallback(async () => {
    if (!photo) return;
    const mine = ++question.current;
    setAsked({ state: 'asking' });
    const out = await call('photo.error', () =>
      api.api['meal-photos'].recognize.$post({ json: { jpegBase64: photo.base64 } }),
    );
    if (out.kind === 'signedOut' || mine !== question.current) return;
    if (out.kind === 'failed') {
      setAsked({ state: 'failed', failure: out.failure });
      return;
    }
    try {
      const { items } = await out.res.json();
      if (mine !== question.current) return;
      setRows(rowsFrom(items));
      setAsked({ state: items.length > 0 ? 'review' : 'empty' });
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

  /** The list is fixed while it is being saved: a change now would be on screen, but not logged. */
  function edit(change: (rows: ReviewRow[]) => ReviewRow[]) {
    if (!busy) setRows(change);
  }

  /** Pick a food in the search page: for the row `key`, or as a new one. */
  function pick(key: string | null) {
    if (busy) return;
    requestFood((food) => setRows((current) => addOrReplace(current, key, food)));
    router.push({ pathname: '/food/search', params: { pick: '1', date, meal } });
  }

  const items = reviewItems(rows);
  const total = reviewTotal(rows);
  const missing = missingCount(rows);

  function save() {
    if (!items || items.length === 0) return;
    void runExclusive(async () => {
      setBusy(true);
      setSaveFailure(null);
      const out = await call('photo.saveError', () => api.api.diary.entries.batch.$post({ json: { date, meal, items } }));
      setBusy(false);
      if (out.kind === 'failed') setSaveFailure(out.failure);
      if (out.kind === 'ok') router.dismissTo('/today');
    });
  }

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

      {asked.state === 'review' ? (
        <>
          <Text style={styles.muted}>{t('photo.hint')}</Text>
          {rows.map((row) => (
            <ReviewFoodCard
              key={row.key}
              row={row}
              onReplace={() => pick(row.key)}
              onRemove={() => edit((current) => removeRow(current, row.key))}
              onChangeAmount={(amount) => edit((current) => changeAmount(current, row.key, amount))}
            />
          ))}
          {rows.length < MAX_BATCH_ITEMS ? (
            <SoftButton dashed title={`+ ${t('photo.addMore')}`} onPress={() => pick(null)} />
          ) : null}
          <Card>
            <CardHeader label={t('photo.total')} title={String(total.kcal)} unit={t('diary.kcalUnit')} />
          </Card>
          {total.unknown ? <Text style={styles.muted}>{t('photo.totalUnknown')}</Text> : null}
          {missing > 0 ? <Text style={styles.muted}>{t('photo.notLogged', { n: missing })}</Text> : null}
          <ErrorText message={saveFailure && failureText(saveFailure, t)} />
          <PrimaryButton
            title={t('food.addTo', { meal: t(`meal.${meal}`) })}
            onPress={save}
            busy={busy}
            disabled={!items || items.length === 0}
          />
        </>
      ) : null}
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
