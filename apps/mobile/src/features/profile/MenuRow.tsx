import { Image, type ImageProps } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, spacing, typography } from '@/theme/tokens';

type MenuRowProps = {
  icon: ImageProps['source'];
  title: string;
  /** Short grey text on the right, e.g. a count. */
  value?: string;
  /** The last row of a group has no line under it. */
  last?: boolean;
  onPress: () => void;
};

/** One line of the Profile menu. */
export function MenuRow({ icon, title, value, last, onPress }: MenuRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, last && styles.last, pressed && styles.pressed]}>
      <Image source={icon} style={styles.icon} tintColor={colors.iconMuted} />
      <Text style={styles.title}>{title}</Text>
      {!!value && (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.screen,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  last: { borderBottomColor: 'transparent' },
  pressed: { backgroundColor: colors.surface },
  icon: { width: 24, height: 24 },
  title: { ...typography.button, color: colors.textPrimary },
  value: { ...typography.body, flex: 1, textAlign: 'right', color: colors.textMuted },
});
