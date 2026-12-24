import Ionicons from '@expo/vector-icons/Ionicons';
import type { Meal } from '@fitplan/validators';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DiaryEntry } from '../diary/api-types';
import { kicker, useLocale } from '../i18n';
import { tokens } from '../theme/tokens';
import { Card } from './card';
import { Kicker, Title, type } from './display';
import { TextButton } from './form';
import { MealPlate } from './meal-plate';

type Props = {
  meal: Meal;
  /** Total of the meal's entries. */
  kcal: number;
  /** This meal's entries (logging order). */
  entries: readonly DiaryEntry[];
  open: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onOpenEntry: (entry: DiaryEntry) => void;
  /** Save this meal as a template ("我的餐"). */
  onSave: () => void;
  /** "复制昨天的早餐"; offered while the meal is empty. */
  copyLabel: string;
  onCopy: () => void;
  /** Copying is disabled while another change is being saved. */
  busy: boolean;
  /** Why the last copy changed nothing. */
  note: string | null;
};

/**
 * One meal of the day as one row: its name, its kcal and "＋", always in the same places, so the
 * four meals line up down the page. A meal with something logged opens on a tap to show its foods
 * and "save as my meal"; an empty one has nothing to open and offers to copy yesterday's instead.
 */
export function MealCard({ meal, kcal, entries, open, onToggle, onAdd, onOpenEntry, onSave, copyLabel, onCopy, busy, note }: Props) {
  const { t } = useLocale();
  const name = t(`meal.${meal}`);
  const empty = entries.length === 0;
  const kcalText = t('report.kcal', { n: kcal });
  const title = (
    <View style={styles.name}>
      <Title size="subtitle" numberOfLines={1}>
        {name}
      </Title>
      <Kicker color={tokens.color.textTertiary}>{kicker(`meal.${meal}`)}</Kicker>
    </View>
  );

  return (
    <Card>
      <View style={styles.row}>
        {empty ? (
          <>
            {title}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              hitSlop={tokens.space.sm}
              onPress={onCopy}
              style={({ pressed }) => [styles.copy, (pressed || busy) && styles.pressed]}
            >
              <Text style={styles.copyText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {copyLabel}
              </Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${kcalText}`}
            accessibilityState={{ expanded: open }}
            onPress={onToggle}
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
          >
            {title}
            <Text style={[type.num, styles.kcal]}>{kcalText}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={tokens.fontSize.body} color={tokens.color.textSecondary} />
          </Pressable>
        )}
        {/* Solid yellow only where a meal is still to be filled; quieter once it has something. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('diary.addTo', { meal: name })}
          onPress={onAdd}
          style={({ pressed }) => [styles.add, !empty && styles.addSoft, pressed && styles.pressed]}
        >
          <Ionicons
            name="add"
            size={tokens.fontSize.title + tokens.hairline}
            color={empty ? tokens.color.onPrimary : tokens.color.primary}
          />
        </Pressable>
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {open && !empty ? (
        <>
          <MealPlate entries={entries} onOpenEntry={onOpenEntry} />
          <TextButton
            tone="quiet"
            title={t('templates.save')}
            accessibilityLabel={t('templates.saveLabel', { meal: name })}
            onPress={onSave}
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
    paddingLeft: tokens.card.headerInset,
    paddingVertical: tokens.space.xs,
  },
  toggle: {
    flex: 1,
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
  },
  name: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
  },
  // Digits of equal width, so the four totals line up.
  kcal: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
    fontVariant: ['tabular-nums'],
  },
  copy: {
    flexShrink: 1,
    minHeight: tokens.touchTarget,
    justifyContent: 'center',
  },
  // White, not yellow: the round "+" beside it is this row's main action.
  copyText: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.caption,
    fontWeight: tokens.fontWeight.semibold,
  },
  add: {
    width: tokens.touchTarget,
    height: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.touchTarget / 2,
    backgroundColor: tokens.color.primary,
  },
  addSoft: {
    backgroundColor: tokens.color.primarySoft,
  },
  pressed: {
    opacity: 0.6,
  },
  // Neutral, not a red warning (requirements §3.3).
  note: {
    paddingHorizontal: tokens.card.headerInset,
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
});
