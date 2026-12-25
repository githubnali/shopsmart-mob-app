import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Read aloud by screen readers. */
  label: string;
  invalid?: boolean;
  children: ReactNode;
};

export function Checkbox({ checked, onChange, label, invalid, children }: CheckboxProps) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        aria-checked={checked}
        hitSlop={12}
        onPress={() => onChange(!checked)}
        style={[styles.box, invalid && styles.invalid, checked && styles.checked]}>
        {checked && <View style={styles.tick} />}
      </Pressable>
      <View style={styles.text}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, paddingLeft: 2 },
  box: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderWidth: 1,
    borderRadius: 4,
    borderColor: colors.checkboxBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.primary, borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  // A tick drawn from two borders of a rotated box.
  tick: {
    width: 6,
    height: 11,
    marginTop: -3,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.onPrimary,
    transform: [{ rotate: '45deg' }],
  },
  text: { flex: 1 },
});
