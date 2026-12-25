import { router } from 'expo-router';
import { Alert, StyleSheet, Text } from 'react-native';
import { ASSISTANT_CONSENT_TEXTS } from '../assistant/requests';
import { useLocale, type Locale } from '../i18n';
import { failureText } from '../lib/request';
import { useSignOut } from '../lib/use-sign-out';
import { PHOTO_CONSENT_TEXTS } from '../photo/consent';
import type { UnitSystem } from '../profile/format';
import type { MeData } from '../profile/use-me';
import { tokens } from '../theme/tokens';
import { Card, CardHeader, Tile } from './card';
import { ErrorText, TextButton } from './form';
import { ListRow } from './list-row';
import { SegmentedControl } from './segmented-control';

const LOCALES = ['zh', 'en'] as const satisfies readonly Locale[];
const UNITS = ['metric', 'imperial'] as const satisfies readonly UnitSystem[];
const SWITCH = ['off', 'on'] as const;

/** Language, units, photos, assistant, sign out, delete the account. */
export function SettingsCard({ me }: { me: MeData }) {
  const { t, locale } = useLocale();
  const signOut = useSignOut();
  const { saved, photos, assistant, settingsError, saveSettings, setPhotoConsent, setAssistantConsent } = me;

  /** Turning photos on needs the same consent as the first photo; turning them off needs nothing. */
  function switchPhotos(on: boolean) {
    if (photos.state !== 'ready' || photos.data.consented === on) return;
    if (!on) {
      void setPhotoConsent(false);
      return;
    }
    Alert.alert(t('photo.consent.title'), PHOTO_CONSENT_TEXTS.map((key) => t(key)).join('\n\n'), [
      { text: t('consent.decline'), style: 'cancel' },
      { text: t('consent.agree'), onPress: () => void setPhotoConsent(true) },
    ]);
  }

  /** On: the same consent as in the assistant. Off: says that the allergies are deleted too. */
  function switchAssistant(on: boolean) {
    if (assistant.state !== 'ready' || assistant.data.consented === on) return;
    if (on) {
      Alert.alert(t('assistant.consent.title'), ASSISTANT_CONSENT_TEXTS.map((key) => t(key)).join('\n\n'), [
        { text: t('consent.decline'), style: 'cancel' },
        { text: t('consent.agree'), onPress: () => void setAssistantConsent(true) },
      ]);
    } else {
      Alert.alert(t('assistant.off.title'), t('assistant.off.body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('assistant.off.confirm'), style: 'destructive', onPress: () => void setAssistantConsent(false) },
      ]);
    }
  }

  return (
    <Card>
      <CardHeader label={t('profile.settings.title')} />
      <Tile>
        <Text style={styles.label}>{t('lang.label')}</Text>
        <SegmentedControl
          label={t('lang.label')}
          value={locale}
          options={LOCALES.map((l) => ({ value: l, label: t(`lang.${l}`) }))}
          onChange={(l) => void saveSettings({ locale: l })}
        />
      </Tile>
      {saved ? (
        <Tile>
          <Text style={styles.label}>{t('profile.units')}</Text>
          <SegmentedControl
            label={t('profile.units')}
            value={saved.unitSystem}
            options={UNITS.map((u) => ({ value: u, label: t(`profile.units.${u}`) }))}
            onChange={(u) => void saveSettings({ unitSystem: u })}
          />
        </Tile>
      ) : null}
      {photos.state === 'ready' && photos.data.available ? (
        <Tile>
          <Text style={styles.label}>{t('photo.setting')}</Text>
          <SegmentedControl
            label={t('photo.setting')}
            value={photos.data.consented ? 'on' : 'off'}
            options={SWITCH.map((value) => ({ value, label: t(`setting.${value}`) }))}
            onChange={(value) => switchPhotos(value === 'on')}
          />
        </Tile>
      ) : null}
      {/* Whoever has agreed can always take it back, also when there is no chat for them now. */}
      {assistant.state === 'ready' && (assistant.data.consented || (assistant.data.available && !assistant.data.helpOnly)) ? (
        <Tile>
          <Text style={styles.label}>{t('assistant.setting')}</Text>
          <SegmentedControl
            label={t('assistant.setting')}
            value={assistant.data.consented ? 'on' : 'off'}
            options={SWITCH.map((value) => ({ value, label: t(`setting.${value}`) }))}
            onChange={(value) => switchAssistant(value === 'on')}
          />
        </Tile>
      ) : null}
      {assistant.state === 'ready' && assistant.data.consented ? (
        <ListRow title={t('restrictions.title')} onPress={() => router.push('/restrictions')} />
      ) : null}
      <ErrorText message={settingsError && failureText(settingsError, t)} />
      <TextButton tone="quiet" title={t('auth.signOut')} onPress={() => void signOut()} />
      <TextButton tone="quiet" title={t('account.delete.title')} onPress={() => router.push('/delete-account')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  label: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
    fontWeight: tokens.fontWeight.semibold,
  },
});
