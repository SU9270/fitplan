import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { Card, Tile } from '../components/card';
import { ErrorText, PrimaryButton, TextField } from '../components/form';
import { Group, Screen } from '../components/screen';
import { ScreenHeader } from '../components/screen-header';
import { useLocale } from '../i18n';
import { authClient } from '../lib/auth-client';
import { authErrorMessage, type FormMessage } from '../lib/auth-form';
import { signOutIfUnauthorized } from '../lib/unauthorized';
import { useSignOut } from '../lib/use-sign-out';
import { createInFlightGuard } from '../lib/in-flight';
import { paragraph, tokens } from '../theme/tokens';

/**
 * Delete the account and everything saved with it, opened from the settings. The App Store asks
 * for this in every app with sign-up. Typing the password is the confirmation, so there is no
 * second "are you sure?".
 */
export default function DeleteAccount() {
  const { t } = useLocale();
  const signOut = useSignOut();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<FormMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [runExclusive] = useState(createInFlightGuard);

  function submit() {
    if (password === '') return;
    void runExclusive(async () => {
      setBusy(true);
      setMessage(null);
      try {
        const { error } = await authClient.deleteUser({ password });
        if (error) {
          if (!(await signOutIfUnauthorized(error))) setMessage(authErrorMessage(error));
          return;
        }
      } catch (thrown) {
        setMessage(authErrorMessage(thrown));
        return;
      } finally {
        setBusy(false);
      }
      Alert.alert(t('account.delete.done'));
      // The server has no session left; this clears what the phone kept, and the guard shows sign-in.
      await signOut();
    });
  }

  return (
    <Screen>
      <ScreenHeader title={t('account.delete.title')} />
      <Card>
        <Tile>
          <Group>
            <Text style={styles.text}>{t('account.delete.body')}</Text>
            <Text style={styles.text}>{t('account.delete.invite')}</Text>
          </Group>
        </Tile>
        <Tile>
          <TextField
            label={t('account.delete.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="done"
          />
        </Tile>
      </Card>
      <Group>
        <ErrorText message={message && t(message.key, message.params)} />
        <PrimaryButton title={t('account.delete.title')} onPress={submit} busy={busy} disabled={password === ''} />
      </Group>
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: {
    color: tokens.color.text,
    ...paragraph(tokens.fontSize.body),
  },
});
