import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, radius } from '@/theme/tokens';

type ToggleProps = { value: boolean; onChange: (on: boolean) => void; label: string };

/** On/off switch. `label` is for screen readers. */
export function Toggle({ value, onChange, label }: ToggleProps) {
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      accessibilityLabel={label}
      hitSlop={12}
      onPress={() => onChange(!value)}
      style={styles.toggle}>
      <Animated.View
        style={[styles.track, { backgroundColor: value ? colors.toggleTrackOn : colors.neutralBg }]}
      />
      <Animated.View
        style={[
          styles.knob,
          {
            backgroundColor: value ? colors.toggleOn : colors.background,
            transform: [{ translateX: value ? 16 : 0 }],
          },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { width: 36, height: 20, justifyContent: 'center' },
  track: {
    height: 14,
    borderRadius: radius.pill,
    transitionProperty: 'backgroundColor',
    transitionDuration: 150,
  },
  knob: {
    position: 'absolute',
    left: 0,
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.25)',
    transitionProperty: ['transform', 'backgroundColor'],
    transitionDuration: 150,
  },
});
