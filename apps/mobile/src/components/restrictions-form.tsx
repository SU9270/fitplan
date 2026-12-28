import { AVOID_MEATS, MAX_AVOID_TEXT_LENGTH, type FoodRestrictions } from '@fitplan/validators';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ALLERGEN_IMAGES } from '../assistant/allergen-images';
import { answer, cardsFrom, current, eatsTheRest, previous } from '../assistant/allergy-cards';
import { saveRestrictions } from '../assistant/requests';
import { useLocale } from '../i18n';
import { failureText, type Failure } from '../lib/request';
import { createInFlightGuard } from '../lib/in-flight';
import { oneLine, paragraph, tokens } from '../theme/tokens';
import { AllergyDeck } from './allergy-deck';
import { Title, type } from './display';
import { ErrorText, PrimaryButton, TextButton, TextField } from './form';
import { Group } from './screen';

type Props = {
  /** Null = not answered yet. */
  initial: FoodRestrictions | null;
  onSaved: (restrictions: FoodRestrictions) => void;
  /** Shows 「暂时不用」 beside the cards. */
  onLater?: () => void;
};

const toggled = <T,>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

/**
 * Allergies, one card at a time (the user has to go through them or say there are none), then a
 * page with the result, the foods the user does not eat (optional) and 「保存」. Someone who answered
 * before starts on that page. Put it on a `Screen` with `fill`.
 */
export function RestrictionsForm({ initial, onSaved, onLater }: Props) {
  const { t } = useLocale();
  const [cards, setCards] = useState(() => cardsFrom(initial?.allergens ?? null));
  const [avoid, setAvoid] = useState(initial?.avoid ?? []);
  const [avoidText, setAvoidText] = useState(initial?.avoidText ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [runExclusive] = useState(createInFlightGuard);
  const { index, allergens } = cards;

  function save() {
    void runExclusive(async () => {
      const restrictions = { allergens: [...allergens], avoid, avoidText: avoidText.trim() };
      setBusy(true);
      setFailure(null);
      const out = await saveRestrictions(restrictions);
      setBusy(false);
      if (out.kind === 'failed') setFailure(out.failure);
      if (out.kind === 'ok') onSaved(restrictions);
    });
  }

  if (current(cards) !== null) {
    return (
      <>
        <View style={styles.heading}>
          <Title size="display">{t('restrictions.ask')}</Title>
          {onLater ? <TextButton tone="quiet" title={t('consent.decline')} onPress={onLater} /> : null}
        </View>
        <AllergyDeck index={index} onAnswer={(eats) => setCards((now) => answer(now, eats))} />
        <View style={[styles.ways, index === 0 && styles.waysOne]}>
          {index > 0 ? <TextButton tone="quiet" title={t('restrictions.previous')} onPress={() => setCards(previous)} /> : null}
          <TextButton tone="plain" title={t(index === 0 ? 'restrictions.canAll' : 'restrictions.canRest')} onPress={() => setCards(eatsTheRest)} />
        </View>
      </>
    );
  }

  return (
    <>
      <View style={styles.heading}>
        <Title size="display">{t(allergens.length > 0 ? 'restrictions.leftOut' : 'restrictions.noAllergies')}</Title>
        <TextButton tone="quiet" title={t('restrictions.again')} onPress={() => setCards(cardsFrom(null))} />
      </View>
      {allergens.length > 0 ? (
        <View style={styles.foods}>
          {allergens.map((allergen) => (
            <View key={allergen} style={styles.food}>
              <Image source={ALLERGEN_IMAGES[allergen]} style={styles.picture} />
              <Text style={styles.foodName}>{t(`restrictions.allergen.${allergen}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.group}>
        <Text style={type.sectionLabel}>{t('restrictions.avoid')}</Text>
        <View style={styles.chips}>
          {AVOID_MEATS.map((meat) => (
            <Chip
              key={meat}
              label={t(`restrictions.avoid.${meat}`)}
              checked={avoid.includes(meat)}
              onPress={() => setAvoid(toggled(avoid, meat))}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <TextField
          label={t('restrictions.other')}
          placeholder={t('restrictions.other.placeholder')}
          value={avoidText}
          onChangeText={setAvoidText}
          maxLength={MAX_AVOID_TEXT_LENGTH}
        />
        <Text style={styles.note}>{t('restrictions.other.note')}</Text>
      </View>
      <View style={styles.space} />
      <Group>
        <Text style={styles.note}>{t('restrictions.note')}</Text>
        <ErrorText message={failure && failureText(failure, t)} />
        <PrimaryButton title={t('common.save')} onPress={save} busy={busy} />
      </Group>
    </>
  );
}

function Chip({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onPress}
      style={[styles.chip, checked && styles.chipChecked]}
    >
      <Text style={[styles.chipText, checked && styles.chipTextChecked]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space.md,
    // The text at the end, not its touch area, lines up with the page.
    marginRight: -tokens.space.sm,
  },
  ways: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    // The texts, not their touch areas, line up with the card's edges.
    marginHorizontal: -tokens.space.sm,
  },
  waysOne: {
    justifyContent: 'center',
  },
  foods: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.md,
  },
  food: {
    width: 72,
    alignItems: 'center',
    gap: tokens.space.xs,
  },
  picture: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  foodName: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.label),
    fontWeight: tokens.fontWeight.bold,
    textAlign: 'center',
  },
  space: {
    flexGrow: 1,
  },
  group: {
    gap: tokens.space.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  chip: {
    minWidth: 72,
    minHeight: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space.lg,
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.color.cardBorder,
    backgroundColor: tokens.color.card,
  },
  chipChecked: {
    borderColor: tokens.color.primary,
    backgroundColor: tokens.color.primarySoft,
  },
  chipText: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.label + 1),
    fontWeight: tokens.fontWeight.medium,
  },
  chipTextChecked: {
    color: tokens.color.primary,
    fontWeight: tokens.fontWeight.bold,
  },
  note: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
  },
});
