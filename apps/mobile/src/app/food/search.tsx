import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card } from '../../components/card';
import { ConsentPage } from '../../components/consent-page';
import { ErrorText, SoftButton, TextButton } from '../../components/form';
import { ListRow } from '../../components/list-row';
import { PhotoEntry } from '../../components/photo-entry';
import { QuickPicks } from '../../components/quick-picks';
import { Group, Screen } from '../../components/screen';
import { ScreenHeader } from '../../components/screen-header';
import type { FoodSummary } from '../../diary/api-types';
import { localDate } from '../../diary/dates';
import { displayName } from '../../diary/display';
import { dateParam, mealParam } from '../../diary/route-params';
import { useLocale } from '../../i18n';
import { api } from '../../lib/api';
import { callJson, failureText, type Failure } from '../../lib/request';
import { createInFlightGuard } from '../../lib/in-flight';
import { PHOTO_CONSENT_TEXTS } from '../../photo/consent';
import { deliverFood } from '../../photo/hand-over';
import { usePhotoEntry } from '../../photo/use-photo-entry';
import { paragraph, tokens } from '../../theme/tokens';

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 300;

type Results = { state: 'idle' } | { state: 'loading' } | { state: 'error'; failure: Failure } | { state: 'ready'; q: string; foods: FoodSummary[] };

/**
 * Search USDA and the user's own foods; a result opens the food to log it into `meal` on `date`.
 * With `pick` it hands the food back to the photo review page instead.
 */
export default function FoodSearch() {
  const { t } = useLocale();
  const params = useLocalSearchParams<{ date?: string; meal?: string; pick?: string }>();
  const date = dateParam(params.date, localDate(new Date()));
  const meal = mealParam(params.meal);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Results>({ state: 'idle' });
  const latestRequest = useRef(0);
  const picking = params.pick === '1';
  const navigation = useNavigation();
  const [pickFailure, setPickFailure] = useState<Failure | null>(null);
  const [runExclusive] = useState(createInFlightGuard);
  const photo = usePhotoEntry(date, meal, !picking);

  useEffect(() => {
    const q = query.trim();
    const request = ++latestRequest.current;
    if (q === '') {
      setResults({ state: 'idle' });
      return;
    }
    setResults((current) => (current.state === 'ready' ? current : { state: 'loading' }));
    const timer = setTimeout(() => {
      void (async () => {
        const out = await callJson('food.search.error', () => api.api.foods.$get({ query: { q } }));
        if (out.kind === 'signedOut' || request !== latestRequest.current) return;
        if (out.kind === 'failed') {
          setResults({ state: 'error', failure: out.failure });
          return;
        }
        setResults({ state: 'ready', q, foods: out.body.foods });
      })();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const choose = useCallback(
    (id: string) => {
      if (!picking) {
        router.push({ pathname: '/food/[id]', params: { id, date, meal } });
        return;
      }
      // The review page needs the portions too, which search results do not have.
      void runExclusive(async () => {
        setPickFailure(null);
        const out = await callJson('food.loadError', () => api.api.foods[':id'].$get({ param: { id } }));
        if (out.kind === 'failed') setPickFailure(out.failure);
        if (out.kind === 'ok' && deliverFood(out.body.food, navigation)) router.back();
      });
    },
    [picking, date, meal, navigation, runExclusive],
  );

  if (photo.asking) {
    return (
      <ConsentPage
        title="photo.consent.title"
        texts={PHOTO_CONSENT_TEXTS}
        off="photo.consent.off"
        busy={photo.busy}
        failure={photo.failure}
        onAgree={photo.agree}
        onDecline={photo.decline}
      />
    );
  }

  return (
    <Screen scrollHidesKeyboard>
      <ScreenHeader title={picking ? t('photo.pick') : t('food.addTo', { meal: t(`meal.${meal}`) })} />
      {/* The ways to add a food; what to pick from comes below them. */}
      <Group>
        <View style={styles.search}>
          <Ionicons name="search" size={tokens.fontSize.subtitle} color={tokens.color.textSecondary} />
          <TextInput
            accessibilityLabel={t('food.search.label')}
            accessibilityHint={t('food.search.hint')}
            placeholder={t('food.search.placeholder')}
            placeholderTextColor={tokens.color.textTertiary}
            value={query}
            onChangeText={setQuery}
            // Elsewhere the page has quicker ways than typing, and the keyboard would cover them.
            autoFocus={picking}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            selectionColor={tokens.color.primary}
            keyboardAppearance="dark"
            style={styles.input}
          />
        </View>
        <ErrorText message={pickFailure && failureText(pickFailure, t)} />
        {results.state === 'idle' && photo.status?.available ? (
          <PhotoEntry
            remaining={photo.status.remaining}
            problem={photo.problem}
            onStart={(source) => {
              Keyboard.dismiss();
              photo.start(source);
            }}
          />
        ) : null}
        {results.state === 'idle' && !picking ? (
          <SoftButton title={t('quick.open')} onPress={() => router.push({ pathname: '/food/quick', params: { date, meal } })} />
        ) : null}
      </Group>
      {results.state === 'idle' && !picking ? <QuickPicks date={date} meal={meal} /> : null}
      {results.state === 'loading' ? (
        <ActivityIndicator color={tokens.color.primary} accessibilityLabel={t('gate.loading')} />
      ) : null}
      {results.state === 'error' ? <ErrorText message={failureText(results.failure, t)} /> : null}
      {results.state === 'ready' && results.foods.length === 0 ? (
        <Text style={styles.muted}>{t('food.search.noResults', { q: results.q })}</Text>
      ) : null}
      {results.state === 'ready' && results.foods.length > 0 ? <ResultList foods={results.foods} onChoose={choose} /> : null}

      <View style={styles.footer}>
        <TextButton
          title={t('food.search.createCustom')}
          onPress={() => router.push({ pathname: '/food/custom', params: { date, meal, pick: params.pick } })}
        />
      </View>
    </Screen>
  );
}

/** Memoised: the page is drawn again with every letter typed, these rows only when there are new results. */
const ResultList = memo(function ResultList({ foods, onChoose }: { foods: FoodSummary[]; onChoose: (id: string) => void }) {
  const { t, locale } = useLocale();
  return (
    <Card>
      {foods.map((food) => (
        <ListRow
          key={food.id}
          title={displayName(food, locale)}
          subtitle={locale === 'zh' && food.nameZh ? food.name : undefined}
          badge={food.source === 'custom' ? t('food.custom') : undefined}
          value={food.per100g.kcal === null ? t('food.per100g.unknown') : t('food.per100g', { n: Math.round(food.per100g.kcal) })}
          onPress={() => onChoose(food.id)}
        />
      ))}
    </Card>
  );
});

const styles = StyleSheet.create({
  search: {
    minHeight: tokens.controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.space.lg,
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.field,
  },
  input: {
    flex: 1,
    minHeight: tokens.touchTarget,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
  },
  muted: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.body),
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
  },
});
