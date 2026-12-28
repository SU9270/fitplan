import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocale } from '../i18n';
import type { Preview } from '../onboarding/preview';
import { paragraph, tokens } from '../theme/tokens';
import { Title } from './display';
import { ErrorText, PrimaryButton, TextButton } from './form';
import { LanguageSwitch } from './language-switch';
import { PreviewStrip } from './preview-strip';
import { Group, Screen } from './screen';
import { StepProgress } from './step-progress';

const ONBOARDING_STEPS = 4;

type Props = {
  step: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Local estimate shown at the end of the page; `null` hides it. */
  preview: Preview | null;
  onBack?: () => void;
  onNext: () => void;
  nextTitle?: string;
  nextBusy?: boolean;
  /** Why the step cannot go on. It sits above the button, so it is seen wherever the page is scrolled. */
  error?: string | null;
  /** The quiet button at the end of the first step (sign out or cancel), which has no step to go back to. */
  leave?: ReactNode;
};

/**
 * Shared frame of the four questionnaire steps: progress, title, content and preview scroll; the button to the
 * next step stays at the bottom of the screen.
 */
export function StepLayout({
  step,
  title,
  subtitle,
  children,
  preview,
  onBack,
  onNext,
  nextTitle,
  nextBusy,
  error = null,
  leave,
}: Props) {
  const { t } = useLocale();
  return (
    <Screen
      footer={
        <>
          <ErrorText message={error} />
          <PrimaryButton title={nextTitle ?? t('onboarding.next')} onPress={onNext} busy={nextBusy} />
        </>
      }
    >
      <View style={styles.topRow}>
        <View style={styles.progress}>
          <StepProgress step={step} total={ONBOARDING_STEPS} />
        </View>
        <LanguageSwitch />
      </View>
      <View style={styles.heading}>
        <Title size="display">{title}</Title>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.questions}>
        {children}
        <PreviewStrip preview={preview} />
        <Group>
          <Text style={styles.disclaimer}>{t('onboarding.disclaimer')}</Text>
          {onBack ? <TextButton tone="quiet" title={t('onboarding.back')} onPress={onBack} disabled={nextBusy} /> : null}
          {leave}
        </Group>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
  },
  progress: {
    flex: 1,
  },
  heading: {
    gap: tokens.space.xs,
  },
  // One form, so its questions are closer than the parts of other pages.
  questions: {
    gap: tokens.space.lg,
  },
  subtitle: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label + 1),
  },
  disclaimer: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.caption),
    textAlign: 'center',
  },
});
