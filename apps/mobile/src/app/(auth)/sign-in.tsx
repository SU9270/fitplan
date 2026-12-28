import { router } from 'expo-router';
import { useState } from 'react';
import { AuthLink, AuthScreen, EmailField } from '../../components/auth-form';
import { ErrorText, PrimaryButton, TextField } from '../../components/form';
import { useLocale } from '../../i18n';
import { authClient } from '../../lib/auth-client';
import { authErrorMessage, validateSignIn, type FormMessage } from '../../lib/auth-form';

export default function SignIn() {
  const { t } = useLocale();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<FormMessage | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const invalid = validateSignIn({ email, password });
    setMessage(invalid);
    if (invalid) return;

    setBusy(true);
    try {
      const { error } = await authClient.signIn.email({ email: email.trim(), password });
      // On success the session updates and the root guard leaves (auth) on its own.
      if (error) setMessage(authErrorMessage(error));
    } catch (thrown) {
      setMessage(authErrorMessage(thrown));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('auth.signIn.title')}>
      <EmailField value={email} onChangeText={setEmail} />
      <TextField
        relief
        label={t('auth.password.label')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <ErrorText message={message && t(message.key, message.params)} />
      <PrimaryButton relief title={t('auth.signIn.submit')} busy={busy} onPress={() => void submit()} />
      <AuthLink
        question={t('auth.signIn.noAccount')}
        action={t('auth.signIn.toSignUp')}
        onPress={() => router.replace('/sign-up')}
        disabled={busy}
      />
    </AuthScreen>
  );
}
