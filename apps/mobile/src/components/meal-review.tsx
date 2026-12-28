import { MAX_BATCH_ITEMS, type Meal } from '@fitplan/validators';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { MealPhotoItem } from '../diary/api-types';
import { useLocale } from '../i18n';
import { api } from '../lib/api';
import { call, failureText, type Failure } from '../lib/request';
import { createInFlightGuard } from '../lib/in-flight';
import { forgetFoodRequest, requestFood } from '../photo/hand-over';
import {
  addOrReplace,
  changeAmount,
  missingCount,
  removeRow,
  reviewItems,
  reviewTotal,
  rowsFrom,
  type ReviewRow,
} from '../photo/review';
import { paragraph, tokens } from '../theme/tokens';
import { Card, CardHeader } from './card';
import { ErrorText, PrimaryButton, SoftButton } from './form';
import { ReviewFoodCard } from './review-food';
import { Group } from './screen';

type Props = {
  /** What the list starts with; later changes are the user's. */
  items: readonly MealPhotoItem[];
  date: string;
  meal: Meal;
  hint?: string;
};

/** Foods an AI put together, for the user to correct; nothing is logged before 「添加到…」. */
export function MealReview({ items: found, date, meal, hint }: Props) {
  const { t } = useLocale();
  const [rows, setRows] = useState<ReviewRow[]>(() => rowsFrom(found));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [runExclusive] = useState(createInFlightGuard);

  useEffect(() => forgetFoodRequest, []);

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
      setFailure(null);
      const out = await call('photo.saveError', () => api.api.diary.entries.batch.$post({ json: { date, meal, items } }));
      setBusy(false);
      if (out.kind === 'failed') setFailure(out.failure);
      if (out.kind === 'ok') router.dismissTo('/today');
    });
  }

  return (
    <>
      <Group>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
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
      </Group>
      <Group>
        <Card>
          <CardHeader label={t('photo.total')} title={String(total.kcal)} unit={t('diary.kcalUnit')} />
        </Card>
        {total.unknown ? <Text style={styles.muted}>{t('photo.totalUnknown')}</Text> : null}
        {missing > 0 ? <Text style={styles.muted}>{t('photo.notLogged', { n: missing })}</Text> : null}
        <ErrorText message={failure && failureText(failure, t)} />
        <PrimaryButton
          title={t('food.addTo', { meal: t(`meal.${meal}`) })}
          onPress={save}
          busy={busy}
          disabled={!items || items.length === 0}
        />
      </Group>
    </>
  );
}

const styles = StyleSheet.create({
  muted: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
  },
});
