import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocale } from '../i18n';
import type { Preview } from '../onboarding/preview';
import { paragraph, tokens } from '../theme/tokens';
import { Title } from './display';
import { PrimaryButton, TextButton } from './form';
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
  /** Local estimate shown above the buttons; `null` hides it. */
  preview: Preview | null;
  onBack?: () => void;
  onNext: () => void;
  nextTitle?: string;
  nextBusy?: boolean;
  /** Extra content under the buttons (e.g. sign out on the first step). */
  footer?: ReactNode;
};

/** Shared frame of the four questionnaire steps: progress, title, content, preview, navigation. */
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
  footer,
}: Props) {
  const { t } = useLocale();
  return (
    <Screen>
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
          <PrimaryButton title={nextTitle ?? t('onboarding.next')} onPress={onNext} busy={nextBusy} />
          {onBack ? <TextButton tone="quiet" title={t('onboarding.back')} onPress={onBack} disabled={nextBusy} /> : null}
          {footer}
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
  // One form, so its questions are closer than the parts of other pages. On the first step this also
  // keeps the top of the button in view, which shows that the page goes on.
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
