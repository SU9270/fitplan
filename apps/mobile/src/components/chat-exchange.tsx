import { router } from 'expo-router';
import { memo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { usualKcal, type Answer, type Exchange } from '../assistant/chat';
import { openPage, PAGE_LINKS } from '../assistant/pages';
import { amountFromEntry, checkAmount } from '../diary/amount';
import type { ReviewFood } from '../diary/api-types';
import { localDate } from '../diary/dates';
import { displayName, withoutNote } from '../diary/display';
import { amountSummary } from '../diary/plate-view';
import { useLocale } from '../i18n';
import { failureText, type Failure } from '../lib/request';
import { mealAt } from '../library/library-view';
import { setCurrentMeal } from '../photo/hand-over';
import { tokens } from '../theme/tokens';
import { Card } from './card';
import { type } from './display';
import { ErrorText, SoftButton, TextButton } from './form';
import { ListRow } from './list-row';

type Props = {
  exchange: Exchange;
  onCancel: () => void;
  /** Absent while another question is being answered. */
  onRetry: (() => void) | undefined;
};

/** A question of the user and what came back. */
export function ChatExchange({ exchange: { question, outcome }, onCancel, onRetry }: Props) {
  const { t } = useLocale();
  return (
    <View style={styles.exchange}>
      <View style={styles.bubble}>
        <Text style={styles.text}>{question}</Text>
      </View>
      {outcome.state === 'asking' ? (
        <View style={styles.asking}>
          <ActivityIndicator color={tokens.color.primary} />
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {t('assistant.thinking')}
          </Text>
          <TextButton tone="quiet" title={t('common.cancel')} onPress={onCancel} />
        </View>
      ) : null}
      {outcome.state === 'answered' ? <AnswerView answer={outcome.answer} /> : null}
      {outcome.state === 'empty' ? <Text style={styles.muted}>{t('assistant.empty')}</Text> : null}
      {outcome.state === 'cancelled' ? <Text style={styles.muted}>{t('assistant.cancelled')}</Text> : null}
      {outcome.state === 'failed' ? (
        <>
          <ErrorText message={askFailureText(outcome.failure, t)} />
          {onRetry && outcome.failure.problem !== 'limit' ? <SoftButton title={t('gate.error.retry')} onPress={onRetry} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** Here the limit is the daily one, and what is missing (consent, allergies) shows on the page by itself. */
function askFailureText(failure: Failure, t: ReturnType<typeof useLocale>['t']): string {
  if (failure.problem === 'limit') return t('assistant.usedUp');
  if (failure.problem === 'consent') return t('assistant.unavailable');
  return failureText(failure, t);
}

/** Memoised: a new question must not draw every answer before it again. */
const AnswerView = memo(function AnswerView({ answer: { text, sets, foods, page } }: { answer: Answer }) {
  const { t } = useLocale();
  return (
    <>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {text === '' ? t('assistant.below') : text}
      </Text>
      {sets.map((set, index) => (
        <MealIdea key={index} {...set} />
      ))}
      {sets.length > 0 ? <Text style={styles.note}>{t('assistant.checkIngredients')}</Text> : null}
      {foods.length > 0 ? (
        <Card>
          {foods.map((food) => (
            <FoodRow key={food.id} food={food} />
          ))}
        </Card>
      ) : null}
      {page ? <SoftButton title={t(PAGE_LINKS[page].label)} onPress={() => openPage(page)} /> : null}
    </>
  );
});

/** A meal to log: its foods in the usual amounts. The button leads to a page to check them first. */
function MealIdea({ title, foods, meal }: Answer['sets'][number]) {
  const { t, locale } = useLocale();
  const names = foods.map((food) => withoutNote(displayName(food, locale)));
  const kcal = usualKcal(foods);

  function review() {
    if (meal === null) return;
    setCurrentMeal(foods);
    // The day on which the button is tapped: the card may be from before midnight.
    router.push({ pathname: '/food/meal', params: { date: localDate(new Date()), meal } });
  }

  return (
    <Card>
      <View style={styles.idea}>
        <View style={styles.ideaTop}>
          <Text style={styles.ideaTitle}>{title ?? names.slice(0, 2).join(t('templates.separator'))}</Text>
          {kcal === null ? null : <Text style={[type.num, styles.kcal]}>{t('report.kcal', { n: kcal })}</Text>}
        </View>
        <Text style={styles.muted}>{names.join(t('copy.separator'))}</Text>
      </View>
      {meal ? <SoftButton title={t('assistant.addTo', { meal: t(`meal.${meal}`) })} onPress={review} /> : null}
    </Card>
  );
}

function FoodRow({ food }: { food: ReviewFood }) {
  const { t, locale } = useLocale();
  const { unit, quantity } = amountFromEntry(food.usual, food.portions);
  const amount = checkAmount(unit, quantity);
  const kcal = usualKcal([food]);
  return (
    <ListRow
      title={displayName(food, locale)}
      subtitle={amount.ok ? amountSummary(unit, amount, t) : undefined}
      value={kcal === null ? undefined : t('report.kcal', { n: kcal })}
      onPress={() => {
        const now = new Date();
        router.push({ pathname: '/food/[id]', params: { id: food.id, date: localDate(now), meal: mealAt(now) } });
      }}
    />
  );
}

const styles = StyleSheet.create({
  exchange: {
    gap: tokens.space.md,
  },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
    borderRadius: tokens.radius.lg,
    borderBottomRightRadius: tokens.radius.sm,
    backgroundColor: tokens.color.surfaceRaised,
  },
  text: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    lineHeight: tokens.fontSize.body * 1.5,
  },
  note: {
    color: tokens.color.textTertiary,
    fontSize: tokens.fontSize.caption,
  },
  muted: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
    lineHeight: tokens.fontSize.label * 1.45,
  },
  asking: {
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
  },
  idea: {
    gap: tokens.space.xs,
    paddingHorizontal: tokens.card.headerInset,
    paddingVertical: tokens.space.sm,
  },
  ideaTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: tokens.space.md,
  },
  ideaTitle: {
    flex: 1,
    color: tokens.color.text,
    fontSize: tokens.fontSize.subtitle,
    fontWeight: tokens.fontWeight.bold,
  },
  kcal: {
    color: tokens.color.primary,
    fontSize: tokens.fontSize.body,
  },
});
