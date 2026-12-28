import Ionicons from '@expo/vector-icons/Ionicons';
import { scaleNutrients } from '@fitplan/core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { amountErrorText, checkAmount } from '../diary/amount';
import { displayName } from '../diary/display';
import { amountSummary } from '../diary/plate-view';
import { useLocale } from '../i18n';
import type { ReviewRow, RowAmount } from '../photo/review';
import { oneLine, tokens } from '../theme/tokens';
import { AmountFields } from './amount-form';
import { Card } from './card';
import { type } from './display';
import { ErrorText, SoftButton } from './form';

type Props = {
  row: ReviewRow;
  onReplace: () => void;
  onRemove: () => void;
  onChangeAmount: (amount: RowAmount) => void;
};

/**
 * One food of a photo. Tap the name to swap it for another food, the calories to open the
 * amount (closed at first, to keep the list short), ✕ to drop it. A food the library lacks can only be swapped or dropped: it has no numbers to log.
 */
export function ReviewFoodCard({ row, onReplace, onRemove, onChangeAmount }: Props) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);

  if (!row.food) {
    return (
      <Card>
        <View style={styles.top}>
          <Text style={[styles.name, styles.missing]}>{t('photo.missing', { food: row.name })}</Text>
          <RemoveButton food={row.name} onPress={onRemove} />
        </View>
        <SoftButton title={t('photo.findOther')} onPress={onReplace} />
      </Card>
    );
  }

  const name = displayName(row.food, locale);
  const { unit, quantity } = row.amount;
  const check = checkAmount(unit, quantity);
  const kcal = check.ok ? scaleNutrients(row.food.per100g, check.grams).kcal : null;
  const kcalText = kcal === null ? (check.ok ? t('food.per100g.unknown') : '') : t('report.kcal', { n: Math.round(kcal) });
  const amount = check.ok ? amountSummary(unit, check, t) : amountErrorText(check.error, t);

  return (
    <Card>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('photo.replace', { food: name })}
          onPress={onReplace}
          style={({ pressed }) => [styles.nameButton, pressed && styles.pressed]}
        >
          <Text style={[styles.name, styles.nameText]}>{name}</Text>
          <Ionicons name="swap-horizontal" size={tokens.fontSize.body} color={tokens.color.textTertiary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${kcalText} ${t('photo.changeAmount', { food: name, amount })}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Text style={[type.num, styles.kcal]}>{kcalText}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={tokens.fontSize.body} color={tokens.color.textSecondary} />
        </Pressable>
        <RemoveButton food={name} onPress={onRemove} />
      </View>
      {/* Saving is blocked while an amount is wrong, so a closed card has to say why. */}
      {check.ok || open ? null : (
        <View style={styles.problem}>
          <ErrorText message={amount} />
        </View>
      )}
      {open ? <AmountFields portions={row.food.portions} value={row.amount} onChange={onChangeAmount} /> : null}
    </Card>
  );
}

function RemoveButton({ food, onPress }: { food: string; onPress: () => void }) {
  const { t } = useLocale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('photo.remove', { food })}
      onPress={onPress}
      style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
    >
      <Ionicons name="close" size={tokens.fontSize.subtitle} color={tokens.color.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingLeft: tokens.card.headerInset,
  },
  nameButton: {
    flex: 1,
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.xs,
  },
  name: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.subtitle),
    fontWeight: tokens.fontWeight.bold,
  },
  nameText: {
    flexShrink: 1,
  },
  missing: {
    flex: 1,
    color: tokens.color.textSecondary,
    ...oneLine(tokens.fontSize.body),
    fontWeight: tokens.fontWeight.medium,
  },
  kcal: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.body),
  },
  toggle: {
    // Still a full target when an unfinished amount leaves only the arrow.
    minWidth: tokens.touchTarget,
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: tokens.space.xs,
  },
  problem: {
    paddingHorizontal: tokens.card.headerInset,
  },
  remove: {
    width: tokens.touchTarget,
    height: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
