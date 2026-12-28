import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocale } from '../i18n';
import { tokens } from '../theme/tokens';
import { type } from './display';
import { Egg } from './egg';
import { TextField } from './form';
import { LanguageSwitch } from './language-switch';
import { Screen } from './screen';

type AuthScreenProps = {
  title: string;
  /** The fields, the button and the link to the other screen. */
  children: ReactNode;
};

/**
 * Layout of the sign-in and sign-up screens: the brand and the language switch at the top, and the
 * form a little above the middle. The rest stays empty on purpose. With the keyboard open the empty
 * space shrinks first.
 */
export function AuthScreen({ title, children }: AuthScreenProps) {
  const { t } = useLocale();
  return (
    <Screen fill>
      <View style={styles.page}>
        <View style={styles.topRow}>
          <Text style={[type.num, styles.brand]}>{t('app.name').toUpperCase()}</Text>
          <LanguageSwitch />
        </View>
        <View style={styles.above} />
        <View style={styles.form}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {children}
        </View>
        <View style={styles.below} />
      </View>
    </Screen>
  );
}

type AuthLinkProps = {
  /** Gray, e.g. "No account yet?" */
  question: string;
  /** White, so that the way to the other screen is not overlooked; yellow stays with the button above it. */
  action: string;
  onPress: () => void;
  disabled: boolean;
};

/** The way to the other screen, right under the button. */
export function AuthLink({ question, action, onPress, disabled }: AuthLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={tokens.space.sm}
      onPress={onPress}
      style={({ pressed }) => [styles.link, (pressed || disabled) && styles.linkDimmed]}
    >
      <Text style={styles.linkText}>
        {question} <Text style={styles.linkAction}>{action}</Text>
      </Text>
    </Pressable>
  );
}

type EmailFieldProps = { value: string; onChangeText: (value: string) => void };

/** The first field of both screens, with the egg on its edge. */
export function EmailField({ value, onChangeText }: EmailFieldProps) {
  const { t } = useLocale();
  return (
    <TextField
      relief
      ornament={<Egg />}
      label={t('auth.email.label')}
      placeholder={t('auth.email.placeholder')}
      value={value}
      onChangeText={onChangeText}
      autoCapitalize="none"
      autoComplete="email"
      autoCorrect={false}
      keyboardType="email-address"
      textContentType="emailAddress"
      returnKeyType="next"
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    paddingHorizontal: tokens.space.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // The switch brings its own padding; its text ends on the form's edge.
    marginRight: -tokens.space.sm,
  },
  brand: {
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    letterSpacing: 0.6,
  },
  above: {
    flexGrow: 2,
    minHeight: tokens.space.lg,
  },
  below: {
    flexGrow: 3,
    minHeight: tokens.space.lg,
  },
  form: {
    gap: tokens.space.lg + tokens.space.xs,
  },
  title: {
    marginBottom: tokens.space.sm,
    color: tokens.color.text,
    fontSize: tokens.fontSize.title + 4,
    lineHeight: (tokens.fontSize.title + 4) * 1.3,
    fontWeight: tokens.fontWeight.semibold,
  },
  link: {
    minHeight: tokens.touchTarget,
    justifyContent: 'center',
    // Closer to the button than the fields are to each other: the touch area adds space of its own.
    marginTop: -tokens.space.sm,
  },
  linkDimmed: {
    opacity: 0.6,
  },
  linkText: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label + 1,
    textAlign: 'center',
  },
  linkAction: {
    color: tokens.color.text,
    fontWeight: tokens.fontWeight.semibold,
  },
});
