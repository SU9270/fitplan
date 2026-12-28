import { StyleSheet, Text, View } from 'react-native';
import { oneLine, tokens } from '../theme/tokens';
import { type } from './display';

/** One row inside a card: gray label left, value right. */
export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[type.num, styles.value]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space.md,
    paddingHorizontal: tokens.card.tilePaddingX,
    paddingVertical: tokens.card.tilePaddingY,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.surface,
  },
  label: {
    color: tokens.color.textSecondary,
    ...oneLine(tokens.fontSize.label),
  },
  value: {
    flexShrink: 1,
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.label),
  },
});
