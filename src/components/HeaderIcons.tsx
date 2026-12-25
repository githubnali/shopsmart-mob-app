import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { openComingSoon } from '@/features/home/openComingSoon';
import { useWishlist } from '@/features/wishlist/wishlist';
import { colors } from '@/theme/tokens';

/**
 * Wishlist (heart) and Notifications (bell), shown at the top right of several screens.
 * `dots` marks a wishlist with products, and unread notifications (always, until those are real).
 */
export function HeaderIcons({ dots }: { dots?: boolean }) {
  const hasWishes = useWishlist().length > 0;

  return (
    <View style={styles.icons}>
      <View>
        <IconButton
          icon={require('@/assets/images/icons/heart.png')}
          label="Wishlist"
          onPress={() => openComingSoon('Wishlist')}
        />
        {dots && hasWishes && <View style={styles.dot} pointerEvents="none" />}
      </View>
      <View>
        <IconButton
          icon={require('@/assets/images/icons/bell.png')}
          label="Notifications"
          onPress={() => openComingSoon('Notifications')}
        />
        {dots && <View style={styles.dot} pointerEvents="none" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  icons: { flexDirection: 'row', gap: 20 },
  dot: { position: 'absolute', top: 0, right: 0, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.textPrimary },
});
