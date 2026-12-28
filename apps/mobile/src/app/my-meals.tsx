import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { Card, EmptyTile } from '../components/card';
import { ErrorText } from '../components/form';
import { ListRow } from '../components/list-row';
import { Loaded, type Loadable } from '../components/loadable';
import { Screen } from '../components/screen';
import { ScreenHeader } from '../components/screen-header';
import type { MealTemplate } from '../diary/api-types';
import { useLocale } from '../i18n';
import { api } from '../lib/api';
import { call, failureText, type Failure } from '../lib/request';
import { loadTemplates, settle } from '../profile/use-me';

/** The meals saved with "Save as my meal", opened from Me; a tap offers to delete one. */
export default function MyMeals() {
  const { t } = useLocale();
  const [meals, setMeals] = useState<Loadable<MealTemplate[]>>({ state: 'loading' });
  const [error, setError] = useState<Failure | null>(null);
  const load = useCallback(() => void settle(loadTemplates(), setMeals, (body) => body.templates), []);
  useFocusEffect(load);

  async function remove(meal: MealTemplate) {
    setError(null);
    const out = await call('common.deleteError', () => api.api['meal-templates'][':id'].$delete({ param: { id: meal.id } }));
    if (out.kind === 'signedOut') return;
    // Already gone counts as deleted.
    if (out.kind === 'failed' && out.failure.problem !== 'notFound') {
      setError(out.failure);
      return;
    }
    setMeals((current) =>
      current.state === 'ready' ? { state: 'ready', data: current.data.filter((x) => x.id !== meal.id) } : current,
    );
  }

  function confirmRemove(meal: MealTemplate) {
    Alert.alert(t('templates.delete.title', { name: meal.name }), t('templates.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void remove(meal) },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title={t('templates.title')} />
      <Card>
        <Loaded value={meals} onRetry={load}>
          {(data) =>
            data.length === 0 ? (
              <EmptyTile text={t('templates.empty')} />
            ) : (
              data.map((meal) => (
                <ListRow
                  key={meal.id}
                  title={meal.name}
                  subtitle={t('templates.items', { n: meal.items.length })}
                  value={t('report.kcal', { n: meal.kcal })}
                  accessibilityLabel={`${meal.name}. ${t('templates.delete')}`}
                  onPress={() => confirmRemove(meal)}
                />
              ))
            )
          }
        </Loaded>
      </Card>
      <ErrorText message={error && failureText(error, t)} />
    </Screen>
  );
}
