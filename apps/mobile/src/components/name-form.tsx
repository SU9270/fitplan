import { useState } from 'react';
import { useLocale, type MessageKey } from '../i18n';
import { authClient } from '../lib/auth-client';
import { failureText, problemOfStatus, problemOfThrown, type Failure } from '../lib/request';
import { checkNickname } from '../profile/format';
import { Card, Tile } from './card';
import { ErrorText, PrimaryButton, TextButton, TextField } from './form';

/** Change the name of the Better Auth account; takes the place of the member card while it is open. */
export function NameForm({ onClose }: { onClose: () => void }) {
  const { t } = useLocale();
  const { data: session } = authClient.useSession();
  const [draft, setDraft] = useState(session?.user.name ?? '');
  const [error, setError] = useState<MessageKey | Failure | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const nickname = checkNickname(draft);
    if (nickname === null) {
      setError('profile.nickname.invalid');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await authClient.updateUser({ name: nickname });
      if (failed) {
        console.warn(`[fitplan] profile.nickname.error: HTTP ${failed.status}`, failed.message);
        // Better Auth reports a request that never reached the server as status 0.
        const problem = failed.status ? problemOfStatus(failed.status, 'application/json') : 'network';
        setError({ action: 'profile.nickname.error', problem });
      } else {
        onClose();
      }
    } catch (thrown) {
      console.warn('[fitplan] profile.nickname.error: request failed', thrown);
      setError({ action: 'profile.nickname.error', problem: problemOfThrown(thrown) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Tile>
        <TextField label={t('profile.nickname')} value={draft} onChangeText={setDraft} autoFocus maxLength={60} />
        <ErrorText message={error && (typeof error === 'string' ? t(error) : failureText(error, t))} />
        <PrimaryButton title={t('common.save')} onPress={() => void save()} busy={busy} />
        <TextButton tone="quiet" title={t('common.cancel')} onPress={onClose} />
      </Tile>
    </Card>
  );
}
