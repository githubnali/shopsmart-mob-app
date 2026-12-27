import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { colors, radius, typography } from '@/theme/tokens';

/** `count` is shown in grey after the title. `multi` means several can be picked together. `soldOut` cannot be picked. */
type ChipProps = { title: string; selected: boolean; onPress: () => void; style?: ViewStyle; count?: number; multi?: boolean; soldOut?: boolean };

/** A small rounded choice, e.g. a size or what a card is used for. */
export function Chip({ title, selected, onPress, style, count, multi, soldOut }: ChipProps) {
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={soldOut ? `${title}, sold out` : count === undefined ? title : `${title}, ${count}`}
      aria-checked={selected}
      hitSlop={6}
      disabled={soldOut}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected, soldOut && styles.soldOut, style]}>
      <Text style={[typography.body, soldOut && styles.soldOutText]}>
        {title}
        {count !== undefined && <Text style={styles.count}> ({count})</Text>}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 30,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { color: colors.textMuted },
  soldOut: { backgroundColor: colors.surface },
  soldOutText: { color: colors.textMuted, textDecorationLine: 'line-through' },
  selected: { borderColor: colors.primary, backgroundColor: colors.selectedBg },
});
