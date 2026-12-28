import type { Meal } from '@fitplan/validators';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { ActivityRings } from '../../components/activity-rings';
import { Card, CardHeader, Tile } from '../../components/card';
import { DateSwitcher } from '../../components/date-switcher';
import { DayFeedback } from '../../components/day-feedback';
import { type } from '../../components/display';
import { ErrorText, PrimaryButton } from '../../components/form';
import { MealCard } from '../../components/meal-card';
import { MACROS, MacroTiles } from '../../components/macro-tiles';
import { Group, Screen } from '../../components/screen';
import { Perforation } from '../../components/ticket';
import type { DiaryDay, DiaryEntry } from '../../diary/api-types';
import { followToday, localDate } from '../../diary/dates';
import { progress } from '../../diary/display';
import { rememberEntries } from '../../diary/entry-store';
import { feedbackSummary, type SuggestionView } from '../../diary/plate-view';
import { useLocale } from '../../i18n';
import { api } from '../../lib/api';
import { call, callJson, failureText, type Failure } from '../../lib/request';
import { withJson } from '../../lib/with-json';
import { mealAt } from '../../library/library-view';
import { createInFlightGuard } from '../../lib/in-flight';
import { oneLine, paragraph, tokens } from '../../theme/tokens';

type DayState = { state: 'loading' } | { state: 'error'; failure: Failure } | { state: 'ready'; day: DiaryDay };

const openEntry = (entry: DiaryEntry) => router.push({ pathname: '/entry/[id]', params: { id: entry.id } });

/**
 * Today tab: the food diary for one day (today by default; ‹ › moves between days, never past
 * today), its totals against the latest daily target, each meal as one row that opens to show its
 * foods, and at the end one line of feedback for the whole day (once dinner has something logged), with the
 * details and one-tap adjustments a tap away. Profile and settings live on the Me tab.
 */
export default function Today() {
  const { t } = useLocale();
  const navigation = useNavigation();
  const [today, setToday] = useState(() => localDate(new Date()));
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<DayState>({ state: 'loading' });
  const [applying, setApplying] = useState(false);
  /** Why a suggestion could not be applied. */
  const [applyError, setApplyError] = useState<Failure | null>(null);
  const [runExclusive] = useState(createInFlightGuard);
  /** Meals opened to show their foods. Every day starts with all of them closed (2026-12-23). */
  const [openMeals, setOpenMeals] = useState<ReadonlySet<Meal>>(new Set());
  /** Only the latest request may update the screen (switching days quickly). */
  const latestRequest = useRef(0);

  const load = useCallback(async (forDate: string) => {
    const request = ++latestRequest.current;
    setDay((current) => (current.state === 'ready' && current.day.date === forDate ? current : { state: 'loading' }));
    // Suggestions go to the meal of the current time; for another day the server picks dinner.
    const now = new Date();
    const query = forDate === localDate(now) ? { date: forDate, meal: mealAt(now) } : { date: forDate };
    const out = await callJson('today.loadError', () => api.api.diary.$get({ query }));
    if (out.kind === 'signedOut' || request !== latestRequest.current) return;
    if (out.kind === 'failed') {
      setDay({ state: 'error', failure: out.failure });
      return;
    }
    rememberEntries(out.body.entries);
    setDay({ state: 'ready', day: out.body });
  }, []);

  // Reload on focus (an entry may have been added or changed) and pick up a new calendar day.
  useFocusEffect(
    useCallback(() => {
      setToday(localDate(new Date()));
      void load(date);
    }, [load, date]),
  );

  // Coming back to the app on a new day: left on today, the page would still show the day before under
  // the title "今天", and new entries would go there. Also while another tab is in front.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const newToday = localDate(new Date());
      if (state !== 'active' || newToday === today) return;
      setToday(newToday);
      // A page above the tabs (adding a food) still logs to the day it was opened for, so stay on that
      // day: back here it is called "昨天" and shows the new entry.
      const next = navigation.getParent()?.isFocused() === false ? date : followToday(date, today, newToday);
      if (next !== date) changeDate(next);
    });
    return () => subscription.remove();
  }, [navigation, today, date]);

  /** Apply a suggestion: add the suggested food to `meal`, or set the entry to the suggested amount. */
  function apply(meal: Meal, suggestion: SuggestionView) {
    void runExclusive(async () => {
      setApplying(true);
      setApplyError(null);
      const out = await call('suggest.error', () =>
        suggestion.kind === 'add'
          ? api.api.diary.entries.$post({
              json: { date, meal, foodId: suggestion.foodId, portionId: suggestion.portionId, quantity: suggestion.quantity },
            })
          : api.api.diary.entries[':id'].$patch(
              withJson({ id: suggestion.entryId }, { portionId: suggestion.portionId, quantity: suggestion.quantity }),
            ),
      );
      if (out.kind === 'failed') setApplyError(out.failure);
      if (out.kind === 'ok') await load(date);
      setApplying(false);
    });
  }

  function changeDate(next: string) {
    setDate(next);
    setOpenMeals(new Set());
  }

  // What a card gets stays the same until it really changes, so opening one meal draws only that card
  // again (`MealCard` and `Summary` are memoised), not the rings and the other three meals.
  const meals = useMemo(
    () =>
      day.state === 'ready'
        ? day.day.meals.map(({ meal, totals }) => ({ meal, kcal: totals.kcal, entries: day.day.entries.filter((e) => e.meal === meal) }))
        : [],
    [day],
  );
  const toggleMeal = useCallback((meal: Meal) => {
    setOpenMeals((current) => {
      const next = new Set(current);
      if (!next.delete(meal)) next.add(meal);
      return next;
    });
  }, []);
  const addTo = useCallback((meal: Meal) => router.push({ pathname: '/food/search', params: { date, meal } }), [date]);
  const saveMeal = useCallback((meal: Meal) => router.push({ pathname: '/food/save-meal', params: { date, meal } }), [date]);

  // Only a day with something still short gets the feedback card (2026-11-22).
  const dayFeedback = day.state === 'ready' ? day.day.feedback : null;
  const feedback = dayFeedback && feedbackSummary(dayFeedback, t) !== null ? dayFeedback : null;

  return (
    <Screen inTabs>
      <DateSwitcher date={date} today={today} onChange={changeDate} />

      {day.state === 'loading' ? (
        <ActivityIndicator color={tokens.color.primary} accessibilityLabel={t('gate.loading')} />
      ) : day.state === 'error' ? (
        <Card>
          <Tile>
            <ErrorText message={failureText(day.failure, t)} />
          </Tile>
          <PrimaryButton title={t('gate.error.retry')} onPress={() => void load(date)} />
        </Card>
      ) : (
        <>
          <Summary day={day.day} />
          <Group>
            {meals.map(({ meal, kcal, entries }) => (
              <MealCard
                key={meal}
                meal={meal}
                kcal={kcal}
                entries={entries}
                open={openMeals.has(meal)}
                onToggle={toggleMeal}
                onAdd={addTo}
                onOpenEntry={openEntry}
                onSave={saveMeal}
              />
            ))}
          </Group>
          {/* The whole day at once, at the end: meals are not compared one by one. */}
          {feedback ? (
            <Card>
              <DayFeedback
                feedback={feedback}
                onApply={(suggestion) => apply(feedback.meal, suggestion)}
                applying={applying}
              />
              {applyError ? <ErrorText message={failureText(applyError, t)} /> : null}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/**
 * Eaten vs target, read top to bottom: the kcal in the middle of the rings, then, under a tear
 * line, a tile per macro.
 */
const Summary = memo(function Summary({ day }: { day: DiaryDay }) {
  const { t } = useLocale();
  const { totals, target } = day;
  const unit = target ? t('diary.ofTarget', { n: target.kcal }) : t('diary.kcalUnit');

  return (
    <Card>
      {target ? (
        <>
          <View style={styles.summaryHead}>
            <Text style={styles.eatenChip}>{t('diary.eaten')}</Text>
          </View>
          <ActivityRings
            accessibilityLabel={`${t('diary.eaten')} ${totals.kcal} ${unit}`}
            rings={[
              { progress: progress(totals.kcal, target.kcal), color: tokens.color.kcal, track: tokens.color.kcalTrack },
              ...MACROS.map(({ field, color, track }) => ({ progress: progress(totals[field], target[field]), color, track })),
            ]}
          >
            <Text style={[type.num, styles.ringValue]} numberOfLines={1} adjustsFontSizeToFit>
              {totals.kcal}
            </Text>
            <Text style={[type.num, styles.ringUnit]} numberOfLines={1} adjustsFontSizeToFit>
              {unit}
            </Text>
          </ActivityRings>
          {/* Out to the card's edges, so the notches cut into them. */}
          <View style={styles.tear}>
            <Perforation color={tokens.color.borderStrong} notch={tokens.color.background} />
          </View>
          <MacroTiles targets={target} eaten={totals} />
        </>
      ) : (
        <>
          <CardHeader label={t('diary.eaten')} title={String(totals.kcal)} unit={unit} />
          <Tile>
            <Text style={styles.muted}>{t('diary.noTarget')}</Text>
          </Tile>
        </>
      )}
      {day.unknown.length > 0 ? <Text style={[styles.muted, styles.note]}>{t('diary.unknown')}</Text> : null}
    </Card>
  );
});

/** Width of the free middle of the rings (see `ActivityRings`: 248 wide, four rings of 14 + 4). */
const RING_CENTER = 100;

const styles = StyleSheet.create({
  muted: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
  },
  note: {
    paddingHorizontal: tokens.card.headerInset,
  },
  summaryHead: {
    flexDirection: 'row',
    paddingHorizontal: tokens.card.headerInset,
    paddingTop: tokens.space.sm,
  },
  eatenChip: {
    paddingHorizontal: tokens.space.sm + tokens.hairline,
    paddingVertical: tokens.space.xs,
    overflow: 'hidden',
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.color.primary,
    color: tokens.color.onPrimary,
    ...oneLine(tokens.fontSize.caption - 1),
    fontWeight: tokens.fontWeight.heavy,
  },
  // Both lines stay inside the innermost ring.
  ringValue: {
    width: RING_CENTER,
    textAlign: 'center',
    color: tokens.color.text,
    fontSize: tokens.fontSize.display + tokens.space.xs,
  },
  ringUnit: {
    width: RING_CENTER,
    textAlign: 'center',
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption - 1,
  },
  tear: {
    marginHorizontal: -tokens.card.padding,
    marginBottom: tokens.space.md - tokens.card.gap,
  },
});
