import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocale, type MessageKey } from '../i18n';
import type { PhotoSource } from '../photo/capture';
import type { PhotoProblem } from '../photo/use-photo-entry';
import { oneLine, paragraph, tokens } from '../theme/tokens';
import { TextButton } from './form';

type Props = { remaining: number; problem: PhotoProblem | null; onStart: (source: PhotoSource) => void };

const BUTTONS = [
  { source: 'camera', label: 'photo.camera', icon: 'camera-outline' },
  { source: 'library', label: 'photo.library', icon: 'images-outline' },
] as const satisfies readonly { source: PhotoSource; label: MessageKey; icon: ComponentProps<typeof Ionicons>['name'] }[];

const PROBLEM_TEXT: Record<PhotoProblem, MessageKey> = {
  denied: 'photo.denied',
  noCamera: 'photo.noCamera',
  unreadable: 'photo.unreadable',
};

/** Under the search box: take or choose a photo instead of typing. */
export function PhotoEntry({ remaining, problem, onStart }: Props) {
  const { t } = useLocale();
  if (remaining === 0) return <Text style={styles.note}>{t('photo.usedUp')}</Text>;
  return (
    <View style={styles.container}>
      <View style={styles.buttons}>
        {BUTTONS.map(({ source, label, icon }) => (
          <Pressable
            key={source}
            accessibilityRole="button"
            accessibilityLabel={t(label)}
            onPress={() => onStart(source)}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Ionicons name={icon} size={tokens.fontSize.title} color={tokens.color.primary} />
            <Text style={styles.label}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>
      {problem ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note}>
          {t(PROBLEM_TEXT[problem])}
        </Text>
      ) : null}
      {problem === 'denied' ? (
        <TextButton title={t('photo.openSettings')} onPress={() => void Linking.openSettings()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: tokens.space.sm,
  },
  buttons: {
    flexDirection: 'row',
    gap: tokens.card.gap,
  },
  button: {
    flex: 1,
    minHeight: tokens.controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space.sm,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.primarySoft,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    color: tokens.color.primary,
    ...oneLine(tokens.fontSize.label + 1),
    fontWeight: tokens.fontWeight.bold,
  },
  note: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
    textAlign: 'center',
  },
});
