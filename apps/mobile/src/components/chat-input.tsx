import Ionicons from '@expo/vector-icons/Ionicons';
import { MAX_QUESTION_LENGTH } from '@fitplan/validators';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useVoice, type VoiceProblem } from '../assistant/use-voice';
import { clock, withHeard } from '../assistant/voice-text';
import { useLocale } from '../i18n';
import { failureText } from '../lib/request';
import { tokens } from '../theme/tokens';
import { ErrorText } from './form';
import { VoiceWave } from './voice-wave';

type Props = {
  onSend: (question: string) => void;
  /** An answer is on its way: writing goes on, sending waits. */
  waiting: boolean;
};

/**
 * The assistant's input: one slim rounded bar with its buttons inside. It grows with the text, and
 * while the user speaks it shows the voice as a wave. What was said lands in the bar, to be read before sending.
 */
export function ChatInput({ onSend, waiting }: Props) {
  const { t } = useLocale();
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState(0);
  const voice = useVoice((heard) => setDraft((written) => withHeard(written, heard)));
  const empty = draft.trim() === '';

  function send() {
    if (waiting || empty) return;
    onSend(draft);
    setDraft('');
    setSent((n) => n + 1);
  }

  function problemText(problem: VoiceProblem): string {
    if (problem.kind === 'failed') return failureText(problem.failure, t);
    return t(`assistant.voice.${problem.kind}`);
  }

  if (voice.phase === 'recording' || voice.phase === 'working') {
    const recording = voice.phase === 'recording';
    return (
      <View style={styles.bar}>
        <RoundButton icon="close" label={t('assistant.voice.cancel')} onPress={voice.cancel} />
        <VoiceWave levels={voice.levels} live={recording} label={t(recording ? 'assistant.voice.listening' : 'assistant.voice.working')} />
        <Text style={styles.clock}>{clock(voice.seconds)}</Text>
        <RoundButton icon="checkmark" tone="main" label={t('assistant.voice.done')} disabled={!recording} onPress={() => void voice.finish()} />
      </View>
    );
  }

  return (
    <View style={styles.column}>
      <ErrorText message={voice.problem && problemText(voice.problem)} />
      <View style={styles.bar}>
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
          onChangeText={(text) => {
            setDraft(text);
            voice.forgetProblem();
          }}
          maxLength={MAX_QUESTION_LENGTH}
          multiline
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={send}
          style={styles.input}
        />
        <RoundButton icon="mic" tone="soft" label={t('assistant.voice.start')} onPress={() => void voice.start()} />
        {empty ? null : <RoundButton icon="arrow-up" tone="main" label={t('assistant.send')} disabled={waiting} onPress={send} />}
      </View>
    </View>
  );
}

type RoundButtonProps = {
  icon: 'mic' | 'arrow-up' | 'checkmark' | 'close';
  label: string;
  onPress: () => void;
  /** `main` is the yellow one: the next step. */
  tone?: 'main' | 'soft' | 'plain';
  disabled?: boolean;
};

function RoundButton({ icon, label, onPress, tone = 'plain', disabled = false }: RoundButtonProps) {
  const color = { main: tokens.color.onPrimary, soft: tokens.color.primary, plain: tokens.color.textSecondary }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === 'main' && styles.main,
        tone === 'soft' && styles.soft,
        pressed && (tone === 'main' ? styles.mainPressed : styles.pressed),
        disabled && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={tokens.fontSize.title} color={disabled ? tokens.color.textTertiary : color} />
    </Pressable>
  );
}

/** Between the bar's edge and its buttons, so their corners run parallel. */
const INSET = (tokens.controlHeight - tokens.touchTarget) / 2;

const styles = StyleSheet.create({
  column: {
    gap: tokens.space.sm,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: INSET,
    minHeight: tokens.controlHeight,
    padding: INSET,
    borderRadius: tokens.controlHeight / 2,
    backgroundColor: tokens.color.surface,
  },
  input: {
    flex: 1,
    minHeight: tokens.touchTarget,
    // About five lines.
    maxHeight: 120,
    paddingLeft: tokens.space.lg,
    paddingRight: tokens.space.sm,
    paddingTop: tokens.space.md,
    paddingBottom: tokens.space.md,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
  },
  clock: {
    lineHeight: tokens.touchTarget,
    paddingHorizontal: tokens.space.sm,
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
    fontVariant: ['tabular-nums'],
  },
  button: {
    width: tokens.touchTarget,
    height: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.touchTarget / 2,
  },
  main: {
    backgroundColor: tokens.color.primary,
  },
  mainPressed: {
    backgroundColor: tokens.color.primaryPressed,
  },
  soft: {
    backgroundColor: tokens.color.primarySoft,
  },
  pressed: {
    backgroundColor: tokens.color.surfaceRaised,
  },
});
