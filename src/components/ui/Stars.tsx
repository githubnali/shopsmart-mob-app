import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

const FIVE = [1, 2, 3, 4, 5];
const filled = require('@/assets/images/icons/star-filled.png');

/** Five small stars showing a rating, rounded to whole stars. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${value} out of 5 stars`}>
      {FIVE.map((star) => (
        <Image
          key={star}
          source={filled}
          style={{ width: size, height: size }}
          tintColor={star <= Math.round(value) ? colors.success : colors.border}
        />
      ))}
    </View>
  );
}

/** Five large stars to tap. 0 = nothing picked yet. */
export function StarPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <View style={styles.picker} accessibilityRole="radiogroup">
      {FIVE.map((star) => (
        <Pressable
          key={star}
          accessibilityRole="radio"
          accessibilityLabel={star === 1 ? '1 star' : `${star} stars`}
          aria-checked={star === value}
          onPress={() => onChange(star)}
          style={styles.pick}>
          <Image source={filled} style={styles.large} tintColor={star <= value ? colors.success : colors.border} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  picker: { flexDirection: 'row', justifyContent: 'center' },
  pick: { padding: 4 },
  large: { width: 44, height: 44 },
});
