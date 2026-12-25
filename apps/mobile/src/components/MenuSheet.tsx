import type { ImageProps } from 'expo-image';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuRow } from '@/features/profile/MenuRow';
import { colors, radius, spacing } from '@/theme/tokens';

type MenuItem = { icon: ImageProps['source']; title: string; onPress: () => void };

/** Panel that slides up from a "…" button with a few links. Show it only while it is needed. */
export function MenuSheet({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.outside} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.grip} />
        {items.map(({ icon, title, onPress }, index) => (
          <MenuRow
            key={title}
            icon={icon}
            title={title}
            last={index === items.length - 1}
            onPress={() => {
              onClose();
              onPress();
            }}
          />
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  outside: { flex: 1, backgroundColor: 'rgba(23, 43, 51, 0.4)' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    marginTop: -radius.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.background,
  },
  grip: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginVertical: 12,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
});
