import { StyleSheet, Text } from 'react-native';
import { useLocale, type MessageKey } from '../i18n';
import { failureText, type Failure } from '../lib/request';
import { paragraph, tokens } from '../theme/tokens';
import { Card, Tile } from './card';
import { Title } from './display';
import { ErrorText, PrimaryButton, TextButton } from './form';
import { Group, Screen } from './screen';

type Props = {
  title: MessageKey;
  /** What the user agrees to, one block each. */
  texts: readonly MessageKey[];
  /** How to turn it off again. */
  off: MessageKey;
  busy: boolean;
  failure: Failure | null;
  onAgree: () => void;
  onDecline: () => void;
  inTabs?: boolean;
};

/** Shown before anything is sent to an AI company: who gets it, where it goes, what to keep out of it. */
export function ConsentPage({ title, texts, off, busy, failure, onAgree, onDecline, inTabs = false }: Props) {
  const { t } = useLocale();
  return (
    <Screen inTabs={inTabs}>
      <Title size="display">{t(title)}</Title>
      <Card>
        {texts.map((key) => (
          <Tile key={key}>
            <Text style={styles.text}>{t(key)}</Text>
          </Tile>
        ))}
      </Card>
      <Group>
        <Text style={styles.muted}>{t(off)}</Text>
        <ErrorText message={failure && failureText(failure, t)} />
        <PrimaryButton title={t('consent.agree')} onPress={onAgree} busy={busy} />
        <TextButton tone="quiet" title={t('consent.decline')} onPress={onDecline} disabled={busy} />
      </Group>
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: {
    color: tokens.color.text,
    ...paragraph(tokens.fontSize.body),
  },
  muted: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
  },
});
