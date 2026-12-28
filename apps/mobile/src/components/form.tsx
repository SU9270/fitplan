import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { oneLine, paragraph, tokens } from '../theme/tokens';

type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  label: string;
  /** Extra spoken context, e.g. the password rule. */
  hint?: string;
  /** The look of the sign-in and sign-up form (`tokens.relief`). */
  relief?: boolean;
  /** Placed relative to the input itself, not the label (the egg on its top edge). */
  ornament?: ReactNode;
};

/** Labelled text input; the visible label doubles as the accessibility label. The border turns yellow while typing. */
export function TextField({ label, hint, relief = false, ornament, onFocus, onBlur, ...inputProps }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const input = (
    <TextInput
      accessibilityLabel={label}
      accessibilityHint={hint}
      placeholderTextColor={tokens.color.textTertiary}
      selectionColor={tokens.color.primary}
      keyboardAppearance="dark"
      style={[
        styles.input,
        focused && styles.inputFocused,
        relief && styles.reliefInput,
        relief && focused && styles.reliefInputFocused,
      ]}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      {...inputProps}
    />
  );
  return (
    <View style={styles.field}>
      <Text style={[styles.label, relief && styles.reliefLabel]}>{label}</Text>
      {ornament ? (
        <View>
          {input}
          {ornament}
        </View>
      ) : (
        input
      )}
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
};

type PrimaryButtonProps = ButtonProps & {
  /** The look of the sign-in and sign-up form (`tokens.relief`). */
  relief?: boolean;
};

/** The screen's one main action: a tall yellow button. */
export function PrimaryButton({ title, onPress, busy = false, disabled = false, relief = false }: PrimaryButtonProps) {
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        pressed && styles.primaryPressed,
        relief && styles.reliefButton,
        relief && pressed && styles.reliefButtonPressed,
        inactive && styles.inactive,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={tokens.color.onPrimary} />
      ) : (
        <Text style={[styles.primaryText, relief && styles.reliefButtonText]}>{title}</Text>
      )}
    </Pressable>
  );
}

type SoftButtonProps = ButtonProps & {
  accessibilityLabel?: string;
  /** A dashed outline instead of a tint: "an empty slot to fill", for "+ 添加". */
  dashed?: boolean;
};

/** Medium-emphasis action: yellow text on a yellow tint, e.g. "复制昨天" or "保存" inside a card. */
export function SoftButton({ title, onPress, accessibilityLabel, disabled = false, dashed = false }: SoftButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.soft, dashed && styles.dashed, pressed && styles.pressed, disabled && styles.inactive]}
    >
      <Text style={styles.softText}>{title}</Text>
    </Pressable>
  );
}

type TextButtonProps = ButtonProps & {
  accessibilityLabel?: string;
  /**
   * quiet: gray, for ways out (back, cancel, sign out, language) that should not compete with the
   * screen's actions. plain: white, for an answer that yellow would seem to recommend.
   */
  tone?: 'primary' | 'quiet' | 'plain';
  /** Yellow, before the text: only for the primary tone. */
  icon?: ComponentProps<typeof Ionicons>['name'];
};

/** Low-emphasis text action (links between screens, language switch, sign-out). */
export function TextButton({ title, onPress, accessibilityLabel, disabled = false, tone = 'primary', icon }: TextButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={tokens.space.sm}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed, disabled && styles.inactive]}
    >
      {icon ? <Ionicons name={icon} size={tokens.fontSize.subtitle} color={tokens.color.primary} /> : null}
      <Text style={[styles.textButtonText, tone === 'quiet' && styles.textButtonQuiet, tone === 'plain' && styles.textButtonPlain]}>{title}</Text>
    </Pressable>
  );
}

/** Inline error, announced by screen readers when it appears. */
export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: tokens.space.sm,
  },
  label: {
    color: tokens.color.textSecondary,
    ...oneLine(tokens.fontSize.caption),
    fontWeight: tokens.fontWeight.semibold,
  },
  input: {
    minHeight: tokens.controlHeight,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.field,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
  },
  inputFocused: {
    borderColor: tokens.color.primary,
  },
  reliefLabel: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.body),
    fontWeight: tokens.fontWeight.medium,
  },
  reliefInput: {
    borderWidth: 1,
    borderColor: tokens.relief.fieldBorder,
    backgroundColor: tokens.relief.field,
    boxShadow: tokens.relief.fieldShadow,
  },
  reliefInputFocused: {
    borderColor: tokens.relief.fieldBorderFocused,
    boxShadow: tokens.relief.fieldShadowFocused,
  },
  primary: {
    minHeight: tokens.controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space.lg,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.primary,
  },
  primaryPressed: {
    backgroundColor: tokens.color.primaryPressed,
  },
  reliefButton: {
    borderWidth: 1,
    borderColor: tokens.relief.buttonBorder,
    backgroundImage: tokens.relief.buttonFill,
    boxShadow: tokens.relief.buttonShadow,
  },
  reliefButtonPressed: {
    backgroundImage: tokens.relief.buttonFillPressed,
    boxShadow: tokens.relief.buttonShadowPressed,
    transform: [{ translateY: 1 }],
  },
  reliefButtonText: {
    ...oneLine(tokens.fontSize.body),
    fontWeight: tokens.fontWeight.semibold,
  },
  inactive: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.6,
  },
  primaryText: {
    color: tokens.color.onPrimary,
    ...oneLine(tokens.fontSize.body + 1),
    fontWeight: tokens.fontWeight.heavy,
  },
  soft: {
    minHeight: tokens.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space.lg,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.primarySoft,
  },
  dashed: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: tokens.color.borderStrong,
    backgroundColor: 'transparent',
  },
  softText: {
    color: tokens.color.primary,
    ...oneLine(tokens.fontSize.label + 1),
    fontWeight: tokens.fontWeight.bold,
  },
  textButton: {
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    gap: tokens.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space.sm,
  },
  textButtonText: {
    color: tokens.color.primary,
    ...oneLine(tokens.fontSize.label + 1),
    fontWeight: tokens.fontWeight.semibold,
  },
  textButtonQuiet: {
    color: tokens.color.textSecondary,
    fontWeight: tokens.fontWeight.medium,
  },
  textButtonPlain: {
    color: tokens.color.text,
  },
  error: {
    color: tokens.color.danger,
    ...paragraph(tokens.fontSize.caption),
  },
});
