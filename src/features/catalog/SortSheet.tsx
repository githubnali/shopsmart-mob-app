import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sortOptions, type SortId } from '@/features/catalog/sort';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

type SortSheetProps = { visible: boolean; value: SortId; onChange: (sort: SortId) => void; onClose: () => void };

/** Panel that slides up with the sorting choices. Tapping outside closes it. */
export function SortSheet({ visible, value, onChange, onClose }: SortSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.outside} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close sort" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={styles.heading} accessibilityRole="header">
          Sort by
        </Text>
        {sortOptions.map((option) => {
          const selected = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                onChange(option.id);
                onClose();
              }}
              style={styles.option}>
              <Text style={[styles.label, selected && styles.selected]}>{option.label}</Text>
              {selected && (
                <Image
                  source={require('@/assets/images/icons/check.png')}
                  style={styles.check}
                  tintColor={colors.primary}
                />
              )}
            </Pressable>
          );
        })}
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
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.screen,
  },
  heading: { ...typography.h2, marginBottom: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  label: { ...typography.body, fontSize: 16, lineHeight: 24 },
  selected: { fontFamily: fonts.semibold },
  check: { width: 24, height: 24 },
});
