import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { User } from '@/features/auth/session';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

type ProfileHeaderProps = { user: User; onEdit: () => void };

const avatar = require('@/assets/images/profile/avatar.jpg');

/** Large photo, name, email and "Edit profile", at the top of the page. */
export function ProfileHeader({ user, onEdit }: ProfileHeaderProps) {
  return (
    <View style={styles.large}>
      <Image source={avatar} style={styles.largeAvatar} accessibilityLabel="Profile photo" />
      <Text style={styles.largeName}>{user.fullName}</Text>
      <Text style={styles.largeEmail}>{user.email}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onEdit}
        hitSlop={4}
        style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
        <Text style={styles.editLabel}>Edit profile</Text>
      </Pressable>
    </View>
  );
}

/** One-line version that takes over once the large header has scrolled away. */
export function CompactProfileHeader({ user, onEdit }: ProfileHeaderProps) {
  return (
    <View style={styles.compact}>
      <Image source={avatar} style={styles.compactAvatar} accessibilityLabel="Profile photo" />
      <View style={styles.compactText}>
        <Text style={styles.compactName} numberOfLines={1}>
          {user.fullName}
        </Text>
        <Text style={styles.email} numberOfLines={1}>
          {user.email}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Edit profile"
        onPress={onEdit}
        hitSlop={4}
        style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
        <Image
          source={require('@/assets/images/icons/pencil.png')}
          style={styles.pencil}
          tintColor={colors.onPrimary}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  large: {
    alignItems: 'center',
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: 23,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  largeAvatar: { width: 72, height: 72, borderRadius: radius.pill },
  largeName: { ...typography.h2, fontFamily: fonts.bold, marginTop: spacing.lg, textAlign: 'center' },
  email: { ...typography.body, color: colors.textSecondary },
  largeEmail: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    marginBottom: 18,
    textAlign: 'center',
  },
  edit: {
    minHeight: 38,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  editLabel: { ...typography.body, fontFamily: fonts.semibold, color: colors.onPrimary },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: 19,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  compactAvatar: { width: 48, height: 48, borderRadius: radius.pill },
  compactText: { flex: 1, gap: spacing.xs },
  compactName: { ...typography.button, color: colors.textPrimary },
  pencil: { width: 24, height: 24, marginHorizontal: -1 },
});
