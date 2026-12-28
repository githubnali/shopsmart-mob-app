import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

/** The round mark that shows whether a choice is picked. */
export function RadioMark({ selected }: { selected: boolean }) {
  return <View style={[styles.ring, selected && styles.ringOn]}>{selected && <View style={styles.dot} />}</View>;
}

type RadioCardProps = {
  /** Read aloud by screen readers. */
  label: string;
  selected: boolean;
  onPress: () => void;
  minHeight: number;
  /** Shown in place of the round mark, for a card that opens something instead of being picked. */
  action?: ReactNode;
  /** Greyed out, for a choice that is not possible yet. */
  disabled?: boolean;
  children: ReactNode;
};

/** A bordered card that can be picked, e.g. an address or a way to pay. */
export function RadioCard({ label, selected, onPress, minHeight, action, disabled, children }: RadioCardProps) {
  return (
    <Pressable
      accessibilityRole={action ? 'button' : 'radio'}
      accessibilityLabel={label}
      aria-checked={action ? undefined : selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { minHeight }, selected && styles.selected, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={styles.content}>{children}</View>
      {action ?? <RadioMark selected={selected} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    // The border grows by 1 when picked. The smaller padding keeps the contents still.
    paddingLeft: 15,
    paddingRight: 17,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  selected: { borderWidth: 2, borderColor: colors.primary, paddingLeft: 14, paddingRight: 16, paddingVertical: 10 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  content: { flex: 1 },
  ring: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: colors.dotInactive,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOn: { borderColor: colors.primary },
  dot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.primary },
});
