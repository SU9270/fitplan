import { StyleSheet, Text } from 'react-native';
import { useLocale } from '../i18n';
import { failureText, type Failure } from '../lib/request';
import { PHOTO_CONSENT_TEXTS } from '../photo/consent';
import { tokens } from '../theme/tokens';
import { Card, Tile } from './card';
import { Title } from './display';
import { ErrorText, PrimaryButton, TextButton } from './form';
import { Screen } from './screen';

type Props = { busy: boolean; failure: Failure | null; onAgree: () => void; onDecline: () => void };

/** Shown before the first photo: who gets it, where it goes, and what to keep out of it. */
export function PhotoConsent({ busy, failure, onAgree, onDecline }: Props) {
  const { t } = useLocale();
  return (
    <Screen>
      <Title size="display">{t('photo.consent.title')}</Title>
      <Card>
        {PHOTO_CONSENT_TEXTS.map((key) => (
          <Tile key={key}>
            <Text style={styles.text}>{t(key)}</Text>
          </Tile>
        ))}
      </Card>
      <Text style={styles.muted}>{t('photo.consent.off')}</Text>
      <ErrorText message={failure && failureText(failure, t)} />
      <PrimaryButton title={t('photo.consent.agree')} onPress={onAgree} busy={busy} />
      <TextButton tone="quiet" title={t('photo.consent.decline')} onPress={onDecline} disabled={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    lineHeight: tokens.fontSize.body * 1.5,
  },
  muted: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
});
