import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { ASSISTANT_CONSENT_TEXTS } from '../assistant/requests';
import { useLocale, type Locale } from '../i18n';
import { failureText } from '../lib/request';
import { useSignOut } from '../lib/use-sign-out';
import { PHOTO_CONSENT_TEXTS } from '../photo/consent';
import type { UnitSystem } from '../profile/format';
import type { MeData } from '../profile/use-me';
import { tokens } from '../theme/tokens';
import { ErrorText, TextButton } from './form';
import { Panel, PanelSetting } from './panel';
import { Group } from './screen';
import { SegmentedControl } from './segmented-control';
import { Toggle } from './toggle';

const LOCALES = ['zh', 'en'] as const satisfies readonly Locale[];
const UNITS = ['metric', 'imperial'] as const satisfies readonly UnitSystem[];

/** Language, units, photos, assistant; under them sign out and delete the account. */
export function SettingsPanel({ me }: { me: MeData }) {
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
    <>
      <Group>
        <Panel>
          <PanelSetting title={t('lang.label')}>
            <SegmentedControl
              compact
              label={t('lang.label')}
              value={locale}
              options={LOCALES.map((l) => ({ value: l, label: t(`lang.${l}`) }))}
              onChange={(l) => void saveSettings({ locale: l })}
            />
          </PanelSetting>
          {saved ? (
            <PanelSetting title={t('profile.units')}>
              <SegmentedControl
                compact
                label={t('profile.units')}
                value={saved.unitSystem}
                options={UNITS.map((u) => ({
                  value: u,
                  label: t(`profile.units.${u}.short`),
                  accessibilityLabel: t(`profile.units.${u}`),
                }))}
                onChange={(u) => void saveSettings({ unitSystem: u })}
              />
            </PanelSetting>
          ) : null}
          {photos.state === 'ready' && photos.data.available ? (
            <PanelSetting title={t('photo.setting')}>
              <Toggle label={t('photo.setting')} on={photos.data.consented} onChange={switchPhotos} />
            </PanelSetting>
          ) : null}
          {/* Whoever has agreed can always take it back, also when there is no chat for them now. */}
          {assistant.state === 'ready' && (assistant.data.consented || (assistant.data.available && !assistant.data.helpOnly)) ? (
            <PanelSetting title={t('assistant.setting')}>
              <Toggle label={t('assistant.setting')} on={assistant.data.consented} onChange={switchAssistant} />
            </PanelSetting>
          ) : null}
        </Panel>
        <ErrorText message={settingsError && failureText(settingsError, t)} />
      </Group>
      <View style={styles.ways}>
        <TextButton tone="quiet" title={t('auth.signOut')} onPress={() => void signOut()} />
        <TextButton tone="quiet" title={t('account.delete.title')} onPress={() => router.push('/delete-account')} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  ways: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: tokens.space.lg,
  },
});
