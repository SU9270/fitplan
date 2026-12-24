import Ionicons from '@expo/vector-icons/Ionicons';
import { MAX_QUESTION_LENGTH } from '@fitplan/validators';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocale } from '../i18n';
import { tokens } from '../theme/tokens';

type Props = {
  onSend: (question: string) => void;
  /** An answer is on its way: writing goes on, sending waits. */
  waiting: boolean;
};

/** The assistant's input: grows to a few lines, with a round yellow send button. */
export function ChatInput({ onSend, waiting }: Props) {
  const { t } = useLocale();
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState(0);
  const disabled = waiting || draft.trim() === '';

  function send() {
    if (disabled) return;
    onSend(draft);
    setDraft('');
    setSent((n) => n + 1);
  }

  return (
    <View style={styles.row}>
      <TextInput
        // A new field after sending: it closes the keyboard, which makes room for the answer. The old
        // field would get its text back when a Chinese keyboard commits a word that is still being typed.
        key={sent}
        accessibilityLabel={t('assistant.input')}
        placeholder={t('assistant.input.placeholder')}
        placeholderTextColor={tokens.color.textTertiary}
        selectionColor={tokens.color.primary}
        keyboardAppearance="dark"
        value={draft}
        onChangeText={setDraft}
        maxLength={MAX_QUESTION_LENGTH}
        multiline
        returnKeyType="send"
        submitBehavior="submit"
        onSubmitEditing={send}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('assistant.send')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={send}
        style={({ pressed }) => [styles.send, pressed && styles.pressed, disabled && styles.disabled]}
      >
        <Ionicons name="arrow-up" size={tokens.fontSize.title} color={disabled ? tokens.color.textTertiary : tokens.color.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: tokens.space.sm,
  },
  input: {
    flex: 1,
    minHeight: tokens.touchTarget,
    // About four lines.
    maxHeight: 112,
    paddingHorizontal: tokens.space.lg,
    paddingTop: tokens.space.md,
    paddingBottom: tokens.space.md,
    borderRadius: tokens.touchTarget / 2,
    borderWidth: 1.5,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.field,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
  },
  send: {
    width: tokens.touchTarget,
    height: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.touchTarget / 2,
    backgroundColor: tokens.color.primary,
  },
  pressed: {
    backgroundColor: tokens.color.primaryPressed,
  },
  disabled: {
    backgroundColor: tokens.color.surface,
  },
});
