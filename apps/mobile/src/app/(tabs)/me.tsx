import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AccountCard } from '../../components/account-card';
import { Card, CardHeader, Tile } from '../../components/card';
import { Kicker, Title, type } from '../../components/display';
import { SoftButton } from '../../components/form';
import { InfoRow } from '../../components/info-row';
import { ListRow } from '../../components/list-row';
import { Loaded } from '../../components/loadable';
import { MacroTiles } from '../../components/macro-tiles';
import { Screen } from '../../components/screen';
import { SettingsCard } from '../../components/settings-card';
import type { MealTemplate } from '../../diary/api-types';
import { kicker, useLocale, type MessageKey } from '../../i18n';
import { useGate } from '../../lib/gate';
import { useOnboarding } from '../../onboarding/draft';
import { formatHeight, formatWeight } from '../../profile/format';
import { useMe, type ProfileBody } from '../../profile/use-me';
import { tokens } from '../../theme/tokens';

/**
 * Me tab: account (name, email), body profile and daily targets with "Edit my answers",
 * logging stats, the user's custom foods, and settings (language, units, photos, assistant, sign out,
 * delete the account).
 */
export default function Me() {
  const { t } = useLocale();
  const { editing, startEditing, stopEditing } = useGate();
  const { ownerId, editFrom } = useOnboarding();
  const me = useMe();
  const { saved, load } = me;
  const [openWizard, setOpenWizard] = useState(false);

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

  function confirmDeleteTemplate(template: MealTemplate) {
    Alert.alert(t('templates.delete.title', { name: template.name }), t('templates.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void me.deleteTemplate(template) },
    ]);
  }

  return (
    <Screen inTabs>
      <View style={styles.heading}>
        <Kicker>{kicker('profile.title')}</Kicker>
        <Title numberOfLines={1}>{t('profile.title')}</Title>
      </View>

      <AccountCard />

      <Card>
        <CardHeader label={t('profile.body.title')} />
        <Loaded value={me.profile} onRetry={load}>
          {(data) => (data.profile === null ? <Empty text={t('profile.noProfile')} /> : <BodySummary body={data} onEdit={editAnswers} />)}
        </Loaded>
      </Card>

      <Card>
        <CardHeader label={t('profile.stats.title')} />
        <Loaded value={me.stats}>
          {(data) => (
            <View style={styles.statRow}>
              <Stat value={t('profile.stats.daysValue', { n: data.loggedDays })} label={t('profile.stats.days')} />
              <Stat value={t('profile.stats.daysValue', { n: data.currentStreak })} label={t('profile.stats.streak')} />
              <Stat value={String(data.totalEntries)} label={t('profile.stats.entries')} />
            </View>
          )}
        </Loaded>
      </Card>

      <Card>
        <CardHeader label={t('profile.foods.title')} />
        <Loaded value={me.foods}>
          {(data) =>
            data.length === 0 ? (
              <Empty text={t('profile.foods.empty')} />
            ) : (
              data.map((food) => (
                <ListRow
                  key={food.id}
                  title={food.name}
                  value={
                    food.per100g.kcal === null
                      ? t('food.per100g.unknown')
                      : t('food.per100g', { n: Math.round(food.per100g.kcal) })
                  }
                  onPress={() => router.push({ pathname: '/food/[id]', params: { id: food.id } })}
                />
              ))
            )
          }
        </Loaded>
        <SoftButton title={`+ ${t('profile.foods.add')}`} onPress={() => router.push('/food/custom')} />
      </Card>

      <Card>
        <CardHeader label={t('templates.title')} />
        <Loaded value={me.templates}>
          {(data) =>
            data.length === 0 ? (
              <Empty text={t('templates.empty')} />
            ) : (
              data.map((template) => (
                <ListRow
                  key={template.id}
                  title={template.name}
                  subtitle={t('templates.items', { n: template.items.length })}
                  value={t('report.kcal', { n: template.kcal })}
                  accessibilityLabel={`${template.name}. ${t('templates.delete')}`}
                  onPress={() => confirmDeleteTemplate(template)}
                />
              ))
            )
          }
        </Loaded>
      </Card>

      <SettingsCard me={me} />
    </Screen>
  );
}

/** What a card says when there is nothing in it yet. */
function Empty({ text }: { text: string }) {
  return (
    <Tile>
      <Text style={styles.muted}>{text}</Text>
    </Tile>
  );
}

function BodySummary({ body, onEdit }: { body: ProfileBody; onEdit: () => void }) {
  const { t } = useLocale();
  const p = body.profile;
  if (!p) return null;
  const rows: [MessageKey, string][] = [
    ['profile.age', t('profile.ageValue', { n: p.age })],
    ['profile.sex', t(`onboarding.sex.${p.sex}`)],
    ['profile.height', formatHeight(p.heightCm, p.unitSystem)],
    ['profile.weight', formatWeight(p.weightKg, p.unitSystem)],
    ['profile.goal', `${t(`onboarding.goal.${p.goal}.title`)} · ${t(`onboarding.pace.${p.pace}`)}`],
  ];
  if (body.latestGoal) rows.push(['profile.bmi', String(body.latestGoal.bmi)]);

  return (
    <>
      {rows.map(([label, value]) => (
        <InfoRow key={label} label={t(label)} value={value} />
      ))}
      {body.latestGoal ? (
        <>
          <CardHeader label={t('profile.target')} title={String(body.latestGoal.targets.kcal)} unit={t('diary.kcalUnit')} />
          <MacroTiles targets={body.latestGoal.targets} />
        </>
      ) : null}
      <SoftButton title={t('today.editAnswers')} onPress={onEdit} />
    </>
  );
}

/** Stat tile: the number first (it is what changes), its gray label under it. */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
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
  muted: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
  statRow: {
    flexDirection: 'row',
    gap: tokens.card.gap,
  },
  stat: {
    flex: 1,
    gap: tokens.hairline,
    paddingHorizontal: tokens.card.tilePaddingX,
    paddingVertical: tokens.card.tilePaddingY,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.surface,
  },
  statValue: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.title,
  },
  statLabel: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption - 1,
  },
});
