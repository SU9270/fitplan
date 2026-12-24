import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { MealReview } from '../../components/meal-review';
import { Screen } from '../../components/screen';
import { ScreenHeader } from '../../components/screen-header';
import { localDate } from '../../diary/dates';
import { dateParam, mealParam } from '../../diary/route-params';
import { useLocale } from '../../i18n';
import { currentMeal, forgetMeal } from '../../photo/hand-over';

/** A meal card of the assistant, to be checked before it is logged. */
export default function AssistantMeal() {
  const { t } = useLocale();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const [foods] = useState(currentMeal);

  useEffect(() => (foods ? () => forgetMeal(foods) : undefined), [foods]);

  if (!foods) return <Redirect href="/assistant" />;
  return (
    <Screen>
      <ScreenHeader title={t('assistant.review.title')} />
      <MealReview
        items={foods.map((food) => ({ name: food.name, food }))}
        date={dateParam(params.date, localDate(new Date()))}
        meal={mealParam(params.meal)}
        hint={t('assistant.review.hint')}
      />
    </Screen>
  );
}
