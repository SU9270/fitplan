import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocale, type MessageKey } from '../i18n';
import { authClient } from '../lib/auth-client';
import { formatHeight, formatWeight } from '../profile/format';
import type { ProfileBody } from '../profile/use-me';
import { tokens } from '../theme/tokens';
import { type } from './display';
import { Egg } from './egg';
import { Loaded, type Loadable } from './loadable';

type Props = {
  profile: Loadable<ProfileBody>;
  onRetry: () => void;
  onEditName: () => void;
};

/** The top of the Me page: name, daily target and body facts printed on one black card, with the egg on its edge. */
export function MemberCard({ profile, onRetry, onEditName }: Props) {
  const { t } = useLocale();
  const { data: session } = authClient.useSession();
  return (
    <View style={styles.place}>
      <View style={styles.card}>
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${session?.user.name ?? ''}. ${t('profile.editName')}`}
            hitSlop={tokens.space.md}
            onPress={onEditName}
            style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}
          >
            <Text style={styles.name} numberOfLines={1}>
              {session?.user.name ?? ''}
            </Text>
            <Ionicons name="pencil" size={tokens.fontSize.label} color={tokens.color.textSecondary} />
          </Pressable>
          <Text style={styles.small} numberOfLines={1}>
            {session?.user.email ?? ''}
          </Text>
        </View>
        <Loaded value={profile} onRetry={onRetry}>
          {(body) => (body.profile === null ? <Text style={styles.label}>{t('profile.noProfile')}</Text> : <Printed body={body} />)}
        </Loaded>
      </View>
      <Egg />
    </View>
  );
}

function Printed({ body }: { body: ProfileBody }) {
  const { t } = useLocale();
  const p = body.profile;
  if (!p) return null;
  const goal = body.latestGoal;
  const facts: [MessageKey, string][] = [
    ['profile.height', formatHeight(p.heightCm, p.unitSystem)],
    ['profile.weight', formatWeight(p.weightKg, p.unitSystem)],
    ['profile.age', t('profile.ageValue', { n: p.age })],
    ['profile.sex', t(`onboarding.sex.${p.sex}`)],
  ];
  if (goal) facts.push(['profile.bmi', String(goal.bmi)]);

  return (
    <>
      <View style={styles.target}>
        <Text style={styles.label}>
          {[t('profile.target'), t(`onboarding.goal.${p.goal}.title`), t(`onboarding.pace.${p.pace}`)].join(' · ')}
        </Text>
        {goal ? (
          <Text style={[type.num, styles.kcal]} numberOfLines={1} adjustsFontSizeToFit>
            {goal.targets.kcal}
            <Text style={styles.unit}> {t('diary.kcalUnit')}</Text>
          </Text>
        ) : null}
      </View>
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} accessible accessibilityLabel={`${t(label)} ${value}`}>
            <Text style={[type.num, styles.fact]}>{value}</Text>
            <Text style={styles.small}>{t(label)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

/** The card's height once everything is printed on it, so the page does not jump when that arrives. */
const CARD_HEIGHT = 232;

const KCAL_SIZE = tokens.fontSize.hero + 10;

const styles = StyleSheet.create({
  // Room for the egg beside the page's title.
  place: {
    marginTop: tokens.space.sm,
  },
  card: {
    minHeight: CARD_HEIGHT,
    justifyContent: 'space-between',
    gap: tokens.space.lg,
    padding: tokens.space.lg,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.relief.cardBorder,
    backgroundColor: tokens.color.card,
    backgroundImage: tokens.relief.cardFill,
    backgroundSize: tokens.relief.cardFillSize,
    backgroundRepeat: tokens.relief.cardFillRepeat,
    boxShadow: tokens.relief.cardShadow,
  },
  nameRow: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
  },
  pressed: {
    opacity: 0.6,
  },
  name: {
    flexShrink: 1,
    color: tokens.color.text,
    fontSize: tokens.fontSize.subtitle,
    fontWeight: tokens.fontWeight.bold,
  },
  small: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption - 1,
  },
  target: {
    gap: tokens.hairline,
  },
  label: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.caption,
    fontWeight: tokens.fontWeight.semibold,
  },
  // Fugaz One keeps 0.42 of its size below the digits, so a line under 1.25 cuts off their tops.
  kcal: {
    color: tokens.color.primary,
    fontSize: KCAL_SIZE,
    lineHeight: KCAL_SIZE * 1.3,
  },
  unit: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: tokens.space.sm,
  },
  fact: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    // Fixed, because Chinese ("男") and Fugaz One numbers bring different heights of their own.
    lineHeight: tokens.fontSize.body * 1.3,
  },
});
