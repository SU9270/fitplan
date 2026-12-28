import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Card, EmptyTile } from '../components/card';
import { SoftButton } from '../components/form';
import { ListRow } from '../components/list-row';
import { Loaded, type Loadable } from '../components/loadable';
import { Screen } from '../components/screen';
import { ScreenHeader } from '../components/screen-header';
import { useLocale } from '../i18n';
import { loadOwnFoods, settle, type OwnFoods } from '../profile/use-me';

/** The foods the user made, opened from Me. A food is changed or deleted on its own page. */
export default function MyFoods() {
  const { t } = useLocale();
  const [foods, setFoods] = useState<Loadable<OwnFoods>>({ state: 'loading' });
  const load = useCallback(() => void settle(loadOwnFoods(), setFoods, (body) => body.foods), []);
  // Also when coming back from a food that was just made, changed or deleted.
  useFocusEffect(load);

  return (
    <Screen>
      <ScreenHeader title={t('profile.foods.title')} />
      <Card>
        <Loaded value={foods} onRetry={load}>
          {(data) =>
            data.length === 0 ? (
              <EmptyTile text={t('profile.foods.empty')} />
            ) : (
              data.map((food) => (
                <ListRow
                  key={food.id}
                  title={food.name}
                  value={
                    food.per100g.kcal === null
                      ? t('food.per100g.unknown')
                      : t('food.per100g', { n: Math.round(food.per100g.kcal) })
                  }
                  onPress={() => router.push({ pathname: '/food/[id]', params: { id: food.id } })}
                />
              ))
            )
          }
        </Loaded>
        <SoftButton title={`+ ${t('profile.foods.add')}`} onPress={() => router.push('/food/custom')} />
      </Card>
    </Screen>
  );
}
