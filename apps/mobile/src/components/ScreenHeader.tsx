import { type Href, router } from 'expo-router';
import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { colors, spacing, typography } from '@/theme/tokens';

type ScreenHeaderProps = {
  title: string;
  /** `left` puts the title beside the back arrow, as on product listings. */
  align?: 'center' | 'left';
  /** Icons on the right. */
  right?: ReactNode;
  /** Shows a close (X) in place of the back arrow. */
  onClose?: () => void;
  /** Where "Back" goes when there is no earlier screen. */
  fallback?: Href;
};

/** Back arrow, page title and optional icons at the top of a page. */
export function ScreenHeader({ title, align = 'center', right, onClose, fallback = '/home' }: ScreenHeaderProps) {
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback));

  return (
    <View style={styles.header}>
      {onClose ? (
        <IconButton icon={require('@/assets/images/icons/close.png')} label="Close" onPress={onClose} />
      ) : (
        <IconButton icon={require('@/assets/images/icons/back.png')} label="Back" onPress={back} />
      )}
      <Text style={[styles.title, align === 'left' && styles.left]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {/* An empty space as wide as the arrow keeps a centred title in the middle. */}
      {right ?? <View style={styles.spacer} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
    paddingBottom: spacing.sm,
  },
  title: { ...typography.button, flex: 1, textAlign: 'center', color: colors.textPrimary },
  left: { textAlign: 'left' },
  spacer: { width: 24 },
});
