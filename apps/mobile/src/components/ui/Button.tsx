import { Image, type ImageProps } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme/tokens';

type Variant = 'primary' | 'outline' | 'google' | 'secondary' | 'danger';

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  /** Icon on the left, e.g. the Google logo. It takes the colour of the text. */
  icon?: ImageProps['source'];
  /** `small` is lower, with 14px text and the icon right beside it, e.g. "Add another". */
  size?: 'medium' | 'small';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
};

/**
 * The app's main button. Variants match the designs:
 *  - primary:   dark teal "Get started", "Create account", "Verify"
 *  - outline:   white with a border, e.g. "Resend code", "Continue shopping"
 *  - google:    indigo "Signup with Google"
 *  - secondary: mint "Signup with Phone"
 *  - danger:    red, for something that cannot be undone (not in the designs)
 */
export function Button({ title, onPress, variant = 'primary', icon, size = 'medium', disabled, loading, style }: ButtonProps) {
  const isDisabled = disabled || loading;
  const v = variantStyles[variant];
  const small = size === 'small';
  const label = [typography.button, small && styles.smallLabel, { color: v.text }];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        { backgroundColor: v.bg, borderColor: v.border },
        isDisabled &&
          variant === 'primary' && {
            backgroundColor: colors.primaryDisabled,
            borderColor: colors.primaryDisabled,
          },
        isDisabled && variant !== 'primary' && styles.dimmed,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={v.text} />
      ) : icon ? (
        <>
          <Image source={icon} style={[styles.icon, !small && styles.iconOnLeft]} tintColor={v.text} />
          <Text style={[label, !small && styles.labelBesideIcon]}>{title}</Text>
        </>
      ) : (
        <Text style={label}>{title}</Text>
      )}
    </Pressable>
  );
}

const variantStyles: Record<Variant, { bg: string; border: string; text: string }> = {
  primary: { bg: colors.primary, border: colors.primary, text: colors.onPrimary },
  outline: { bg: colors.background, border: colors.primary, text: colors.primary },
  google: { bg: colors.google, border: colors.google, text: colors.onPrimary },
  secondary: { bg: colors.secondaryBg, border: colors.border, text: colors.textPrimary },
  danger: { bg: colors.dangerButton, border: colors.dangerButton, text: colors.onPrimary },
};

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pressed: { opacity: 0.85 },
  dimmed: { opacity: 0.5 },
  small: { minHeight: 38, gap: 10 },
  smallLabel: { fontSize: 14 },
  icon: { width: 24, height: 24 },
  iconOnLeft: { marginLeft: -2 },
  labelBesideIcon: { flex: 1, textAlign: 'center' },
});
