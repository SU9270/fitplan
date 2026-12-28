import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocale, type MessageKey } from '../i18n';
import { oneLine, tokens } from '../theme/tokens';
import { Title } from './display';

/** What can be asked with one tap. `label` is short; `ask` is the whole question, which the chat shows as sent. */
const EXAMPLES = [
  { label: 'assistant.whatToEat', ask: 'assistant.whatToEat' },
  { label: 'assistant.example.microwave', ask: 'assistant.example.microwave.ask' },
  { label: 'assistant.example.restaurant', ask: 'assistant.example.restaurant.ask' },
  { label: 'assistant.example.egg', ask: 'assistant.example.egg.ask' },
] as const satisfies readonly { label: MessageKey; ask: MessageKey }[];

/** The chat before the first question: one line in the middle, and examples right above the input. */
export function ChatStart({ onAsk }: { onAsk: (question: string) => void }) {
  const { t } = useLocale();
  return (
    <>
      <View style={styles.middle}>
        <View style={styles.centered}>
          <Title size="display" numberOfLines={1}>
            {t('assistant.start.title')}
          </Title>
        </View>
      </View>
      <View style={styles.examples}>
        {EXAMPLES.map(({ label, ask }, index) => {
          // The first is the page's main action, so it is the yellow one.
          const main = index === 0;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => onAsk(t(ask))}
              style={({ pressed }) => [styles.example, main && styles.main, pressed && (main ? styles.mainPressed : styles.pressed)]}
            >
              <Text style={[styles.exampleText, main && styles.mainText]}>{t(label)}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  middle: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: tokens.space.xl,
  },
  // A title aligns itself to the left; this box is as wide as the title and sits in the middle.
  centered: {
    alignSelf: 'center',
  },
  examples: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: tokens.space.sm,
  },
  example: {
    minHeight: tokens.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: tokens.space.lg,
    borderRadius: tokens.touchTarget / 2,
    backgroundColor: tokens.color.surface,
  },
  pressed: {
    backgroundColor: tokens.color.surfaceRaised,
  },
  main: {
    backgroundColor: tokens.color.primary,
  },
  mainPressed: {
    backgroundColor: tokens.color.primaryPressed,
  },
  exampleText: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.label + 1),
    fontWeight: tokens.fontWeight.medium,
  },
  mainText: {
    color: tokens.color.onPrimary,
    fontWeight: tokens.fontWeight.bold,
  },
});
