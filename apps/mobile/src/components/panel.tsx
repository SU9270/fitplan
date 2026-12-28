import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { oneLine, tokens } from '../theme/tokens';

/** One raised block of rows with a hairline between them (the Me page). Empty children take no row. */
export function Panel({ children }: { children: ReactNode }) {
  return (
    <View style={styles.panel}>
      {Children.toArray(children).map((row, index) => (
        <View key={index} style={index > 0 && styles.divided}>
          {row}
        </View>
      ))}
    </View>
  );
}

type PanelLinkProps = {
  title: string;
  /** Small gray text before the arrow, e.g. how many there are. */
  value?: string;
  onPress: () => void;
  disabled?: boolean;
};

/** A row that opens another page. */
export function PanelLink({ title, value, onPress, disabled = false }: PanelLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, value].filter(Boolean).join(', ')}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.title}>{title}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={tokens.fontSize.body} color={tokens.color.textTertiary} />
    </Pressable>
  );
}

/** A row that is changed right here: its name, and a switch or a small choice at the right. */
export function PanelSetting({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={[styles.row, styles.setting]}>
      <Text style={[styles.title, styles.settingTitle]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    overflow: 'hidden',
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.relief.fieldBorder,
    backgroundColor: tokens.relief.field,
    boxShadow: tokens.relief.fieldShadow,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.border,
  },
  row: {
    minHeight: tokens.controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.sm,
  },
  // With very large text the control moves under the name instead of off the screen.
  setting: {
    flexWrap: 'wrap',
    alignContent: 'center',
  },
  // Never narrower than its text: otherwise a long name breaks inside a word before the control moves.
  settingTitle: {
    flexShrink: 0,
  },
  pressed: {
    backgroundColor: tokens.color.surface,
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.body),
    fontWeight: tokens.fontWeight.medium,
  },
  value: {
    color: tokens.color.textSecondary,
    ...oneLine(tokens.fontSize.label),
  },
});
