import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocale, type MessageKey } from '../i18n';
import { authClient } from '../lib/auth-client';
import { failureText, problemOfStatus, problemOfThrown, type Failure } from '../lib/request';
import { checkNickname, initial } from '../profile/format';
import { tokens } from '../theme/tokens';
import { Card, Tile } from './card';
import { ErrorText, PrimaryButton, TextButton, TextField } from './form';

/** Avatar letter, name (editable) and email from the Better Auth session, as in BoardUI's profile card. */
export function AccountCard() {
  const { t } = useLocale();
  const { data: session } = authClient.useSession();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const name = session?.user.name ?? '';

  async function save() {
    if (draft === null) return;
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
        setDraft(null);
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
      <View style={styles.account}>
        <View style={styles.avatar} accessible={false}>
          <Text style={styles.avatarText}>{initial(name)}</Text>
        </View>
        <View style={styles.accountTexts}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.email} numberOfLines={1}>
            {session?.user.email ?? ''}
          </Text>
        </View>
        {draft === null ? <TextButton title={t('profile.editName')} onPress={() => setDraft(name)} /> : null}
      </View>
      {draft === null ? null : (
        <Tile>
          <TextField label={t('profile.nickname')} value={draft} onChangeText={setDraft} autoFocus maxLength={60} />
          <ErrorText message={error && (typeof error === 'string' ? t(error) : failureText(error, t))} />
          <PrimaryButton title={t('common.save')} onPress={() => void save()} busy={busy} />
          <TextButton
            tone="quiet"
            title={t('common.cancel')}
            onPress={() => {
              setDraft(null);
              setError(null);
            }}
          />
        </Tile>
      )}
    </Card>
  );
}

const AVATAR = 56;

const styles = StyleSheet.create({
  // Avatar and name on one row, starting on the card's text inset like everything under it.
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
    paddingLeft: tokens.card.headerInset,
    paddingVertical: tokens.space.sm,
  },
  accountTexts: {
    flex: 1,
    gap: tokens.hairline,
  },
  email: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.color.primary,
  },
  avatarText: {
    color: tokens.color.onPrimary,
    fontSize: tokens.fontSize.title,
    fontWeight: tokens.fontWeight.heavy,
  },
  name: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.subtitle + 2,
    fontWeight: tokens.fontWeight.bold,
  },
});
