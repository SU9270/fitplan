import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Kicker, Title, type } from '../../components/display';
import { Loaded, type Loadable } from '../../components/loadable';
import { MemberCard } from '../../components/member-card';
import { NameForm } from '../../components/name-form';
import { Panel, PanelLink } from '../../components/panel';
import { Screen } from '../../components/screen';
import { SettingsPanel } from '../../components/settings-panel';
import { kicker, useLocale, type MessageKey } from '../../i18n';
import { useGate } from '../../lib/gate';
import { useOnboarding } from '../../onboarding/draft';
import { useMe } from '../../profile/use-me';
import { headline, oneLine, tokens } from '../../theme/tokens';

/**
 * Me tab: the member card (name, daily target, body facts), three logging numbers, the ways to the
 * questionnaire and to the user's own foods, meals and allergies, and the settings.
 */
export default function Me() {
  const { t } = useLocale();
  const { editing, startEditing, stopEditing } = useGate();
  const { ownerId, editFrom } = useOnboarding();
  const me = useMe();
  const { saved, load, assistant } = me;
  const [openWizard, setOpenWizard] = useState(false);
  const [editingName, setEditingName] = useState(false);

  // Back on Me: close the questionnaire if it was left without saving, and refresh everything
  // (a custom food or an entry may have changed elsewhere).
  useFocusEffect(
    useCallback(() => {
      stopEditing();
      load();
    }, [stopEditing, load]),
  );

  // The guard opens (onboarding) only after `editing` has rendered, so navigate from here
  // rather than in the press handler (a push before that would be refused).
  useEffect(() => {
    if (!openWizard || !editing) return;
    setOpenWizard(false);
    router.push('/goal');
  }, [openWizard, editing]);

  function editAnswers() {
    if (ownerId === null || saved === null) return;
    editFrom(saved, ownerId);
    startEditing();
    setOpenWizard(true);
  }

  /** How many there are. Nothing while loading or after a failure: the page behind the row says why. */
  function amount(list: Loadable<readonly unknown[]>, count: MessageKey) {
    if (list.state !== 'ready') return undefined;
    return list.data.length === 0 ? t('profile.none') : t(count, { n: list.data.length });
  }

  return (
    <Screen inTabs>
      <View style={styles.heading}>
        <Kicker>{kicker('profile.title')}</Kicker>
        <Title numberOfLines={1}>{t('profile.title')}</Title>
      </View>

      {/* In the card's place, not under it: there the keyboard would cover the field. */}
      {editingName ? (
        <NameForm onClose={() => setEditingName(false)} />
      ) : (
        <MemberCard profile={me.profile} onRetry={load} onEditName={() => setEditingName(true)} />
      )}

      <Loaded value={me.stats}>
        {(data) => (
          <View style={styles.stats}>
            <Stat value={t('profile.stats.daysValue', { n: data.loggedDays })} label={t('profile.stats.days')} />
            <Stat divided value={t('profile.stats.daysValue', { n: data.currentStreak })} label={t('profile.stats.streak')} />
            <Stat divided value={String(data.totalEntries)} label={t('profile.stats.entries')} />
          </View>
        )}
      </Loaded>

      <Panel>
        <PanelLink title={t('today.editAnswers')} onPress={editAnswers} disabled={saved === null} />
        <PanelLink title={t('profile.foods.title')} value={amount(me.foods, 'profile.foods.count')} onPress={() => router.push('/my-foods')} />
        <PanelLink title={t('templates.title')} value={amount(me.templates, 'templates.count')} onPress={() => router.push('/my-meals')} />
        {assistant.state === 'ready' && assistant.data.consented ? (
          <PanelLink title={t('restrictions.title')} onPress={() => router.push('/restrictions')} />
        ) : null}
      </Panel>

      <SettingsPanel me={me} />
    </Screen>
  );
}

/** One logging number with its gray label under it; a hairline sets it off from the one before. */
function Stat({ value, label, divided = false }: { value: string; label: string; divided?: boolean }) {
  return (
    <View style={[styles.stat, divided && styles.statDivided]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[type.num, styles.statValue]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: tokens.hairline,
  },
  // The first number starts on the same line as the text on the card and in the rows.
  stats: {
    flexDirection: 'row',
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.xs,
  },
  stat: {
    flex: 1,
    gap: tokens.hairline,
  },
  statDivided: {
    paddingLeft: tokens.space.lg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: tokens.color.borderStrong,
  },
  statValue: {
    color: tokens.color.text,
    ...headline(tokens.fontSize.title),
  },
  statLabel: {
    color: tokens.color.textSecondary,
    ...oneLine(tokens.fontSize.caption - 1),
  },
});
