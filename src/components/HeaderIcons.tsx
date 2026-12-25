import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { openComingSoon } from '@/features/home/openComingSoon';

/** Wishlist (heart) and Notifications (bell), shown at the top right of several screens. */
export function HeaderIcons() {
  return (
    <View style={styles.icons}>
      <IconButton
        icon={require('@/assets/images/icons/heart.png')}
        label="Wishlist"
        onPress={() => openComingSoon('Wishlist')}
      />
      <IconButton
        icon={require('@/assets/images/icons/bell.png')}
        label="Notifications"
        onPress={() => openComingSoon('Notifications')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  icons: { flexDirection: 'row', gap: 20 },
});
