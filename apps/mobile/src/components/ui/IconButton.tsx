import { Image, type ImageProps } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';

import { colors } from '@/theme/tokens';

type IconButtonProps = { icon: ImageProps['source']; label: string; onPress: () => void; color?: string };

/** A small tappable icon, e.g. the close (X) and back arrows. `label` is for screen readers. */
export function IconButton({ icon, label, onPress, color = colors.primary }: IconButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={onPress} style={styles.button}>
      <Image source={icon} style={styles.icon} tintColor={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 24, height: 24 },
  icon: { width: 24, height: 24 },
});
