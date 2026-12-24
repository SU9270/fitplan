import Ionicons from '@expo/vector-icons/Ionicons';
import { defaultPortion, scaleNutrients, type Nutrients } from '@fitplan/core';
import { MEALS, type Meal } from '@fitplan/validators';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { amountErrorText, checkAmount, defaultQuantity, formatNumber, type AmountUnit, type Portion } from '../diary/amount';
import { amountSummary } from '../diary/plate-view';
import { getLocale, useLocale, type MessageKey } from '../i18n';
import { portionZh } from '../i18n/portion-zh';
import { tokens } from '../theme/tokens';
import { Card, CardHeader, Tile } from './card';
import { type } from './display';
import { ErrorText, TextField } from './form';
import { SegmentedControl } from './segmented-control';

interface Amount {
  unit: AmountUnit;
  quantity: string;
}
export interface AmountState extends Amount {
  meal: Meal;
}

/** Starting state: one portion when the food has one (that is how people think), else 100 g. */
export function initialAmount(portions: readonly Portion[], meal: Meal): AmountState {
  const first = defaultPortion(portions);
  const unit: AmountUnit = first ? { kind: 'portion', portion: first } : { kind: 'grams' };
  return { unit, quantity: defaultQuantity(unit), meal };
}

const MACROS = [
  { key: 'proteinG', label: 'macro.protein', color: tokens.color.protein },
  { key: 'carbsG', label: 'macro.carbs', color: tokens.color.carbs },
  { key: 'fatG', label: 'macro.fat', color: tokens.color.fat },
] as const satisfies readonly { key: keyof Nutrients; label: MessageKey; color: string }[];

type Props = {
  per100g: Nutrients;
  portions: readonly Portion[];
  value: AmountState;
  onChange: (value: AmountState) => void;
};

/**
 * The amount as one line that opens the portion chips and the quantity (closed at first: a food can
 * have ten portions), live nutrition for it, and the meal. Shared by "add" and "edit entry".
 */
export function AmountForm({ per100g, portions, value, onChange }: Props) {
  const { t } = useLocale();
  const check = checkAmount(value.unit, value.quantity);
  const eaten = check.ok ? scaleNutrients(per100g, check.grams) : null;
  const [open, setOpen] = useState(false);
  const summary = check.ok ? amountSummary(value.unit, check, t) : amountErrorText(check.error, t);

  return (
    <View style={styles.container}>
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('food.unit.change', { amount: summary })}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
        >
          <Text style={styles.toggleLabel}>{t('food.unit.label')}</Text>
          {/* While open, the chips and the field below say it. */}
          <Text style={styles.toggleValue}>{open ? '' : summary}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={tokens.fontSize.body} color={tokens.color.textSecondary} />
        </Pressable>
        {open ? (
          <AmountFields portions={portions} value={value} onChange={(amount) => onChange({ ...value, ...amount })} />
        ) : null}
      </Card>

      <Card>
        <View accessible accessibilityLabel={eaten ? nutrientsLabel(eaten, t) : undefined}>
          <CardHeader
            label={t('food.nutrients.title')}
            title={eaten?.kcal != null ? String(Math.round(eaten.kcal)) : t('food.unknown')}
            unit={eaten?.kcal != null ? t('diary.kcalUnit') : undefined}
          />
        </View>
        <View style={styles.macros}>
          {MACROS.map(({ key, label, color }) => (
            <View key={key} style={styles.macro}>
              <View style={styles.macroLabelRow}>
                <View style={[styles.swatch, { backgroundColor: color }]} />
                <Text style={styles.macroLabel}>{t(label)}</Text>
              </View>
              <Text style={[type.num, styles.macroValue]}>{gramsText(eaten?.[key] ?? null, t)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <CardHeader label={t('food.meal.label')} />
        <SegmentedControl
          label={t('food.meal.label')}
          value={value.meal}
          options={MEALS.map((meal) => ({ value: meal, label: t(`meal.${meal}`) }))}
          onChange={(meal) => onChange({ ...value, meal })}
        />
      </Card>
    </View>
  );
}

type FieldsProps = { portions: readonly Portion[]; value: Amount; onChange: (value: Amount) => void };

/** Portion chips and the quantity, for use inside a `Card` (also for each food of a photo). */
export function AmountFields({ portions, value, onChange }: FieldsProps) {
  const { t } = useLocale();
  const check = checkAmount(value.unit, value.quantity);
  const portionText = ({ label, grams }: Portion) =>
    t('food.portionWithGrams', {
      label: label === null ? t('food.serving') : ((getLocale() === 'zh' ? portionZh(label) : null) ?? label),
      grams: formatNumber(grams),
    });
  const pickUnit = (unit: AmountUnit) => onChange({ unit, quantity: defaultQuantity(unit) });

  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('food.unit.label')} style={styles.chips}>
        <Chip label={t('food.unit.grams')} selected={value.unit.kind === 'grams'} onPress={() => pickUnit({ kind: 'grams' })} />
        {portions.map((portion) => (
          <Chip
            key={portion.id}
            label={portionText(portion)}
            selected={value.unit.kind === 'portion' && value.unit.portion.id === portion.id}
            onPress={() => pickUnit({ kind: 'portion', portion })}
          />
        ))}
      </View>
      <Tile>
        <TextField
          label={t(value.unit.kind === 'grams' ? 'food.quantity.grams' : 'food.quantity.portions')}
          value={value.quantity}
          onChangeText={(quantity) => onChange({ unit: value.unit, quantity })}
          keyboardType="decimal-pad"
          selectTextOnFocus
        />
        {check.ok ? (
          value.unit.kind === 'portion' ? (
            <Text style={[type.num, styles.hint]}>{t('food.amountGrams', { n: formatNumber(check.grams) })}</Text>
          ) : null
        ) : (
          <ErrorText message={amountErrorText(check.error, t)} />
        )}
      </Tile>
    </>
  );
}

type T = ReturnType<typeof useLocale>['t'];

function gramsText(value: number | null, t: T): string {
  return value === null ? t('food.unknown') : t('common.grams', { n: formatNumber(value) });
}

function nutrientsLabel(n: Nutrients, t: T): string {
  const kcal = n.kcal === null ? t('food.unknown') : t('report.kcal', { n: Math.round(n.kcal) });
  return [kcal, ...MACROS.map(({ key, label }) => `${t(label)} ${gramsText(n[key], t)}`)].join(', ');
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const SWATCH = 8;

const styles = StyleSheet.create({
  container: {
    gap: tokens.space.md,
  },
  toggle: {
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.card.headerInset,
  },
  togglePressed: {
    opacity: 0.6,
  },
  // Same as a `CardHeader` label.
  toggleLabel: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
    fontWeight: tokens.fontWeight.semibold,
  },
  toggleValue: {
    flex: 1,
    textAlign: 'right',
    color: tokens.color.text,
    fontSize: tokens.fontSize.label,
    fontWeight: tokens.fontWeight.medium,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.card.gap,
  },
  chip: {
    minHeight: tokens.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: tokens.space.md,
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.color.surface,
    backgroundColor: tokens.color.surface,
  },
  chipSelected: {
    borderColor: tokens.color.primary,
    backgroundColor: tokens.color.primarySoft,
  },
  chipText: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.label,
    fontWeight: tokens.fontWeight.medium,
  },
  chipTextSelected: {
    color: tokens.color.primary,
    fontWeight: tokens.fontWeight.bold,
  },
  hint: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
  },
  macros: {
    flexDirection: 'row',
    gap: tokens.card.gap,
  },
  macro: {
    flex: 1,
    gap: tokens.space.xs,
    paddingHorizontal: tokens.card.tilePaddingX,
    paddingVertical: tokens.card.tilePaddingY,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.surface,
  },
  macroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.xs + tokens.hairline,
  },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: tokens.hairline,
  },
  macroLabel: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption - 1,
  },
  macroValue: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.subtitle,
  },
});
