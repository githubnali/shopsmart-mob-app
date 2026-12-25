import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import type { TrendingItem } from '@/features/home/homeData';
import { fonts, radius, typography } from '@/theme/tokens';

/** Square photo with three lines of text. Set the width with `style`; the photo follows it. */
export function TrendingCard({ item, style }: { item: TrendingItem; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.discount}% off from ${item.seller}`}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.productId } })}
      style={({ pressed }) => [style, pressed && styles.pressed]}>
      <Image source={item.image} style={styles.image} />
      <Text style={styles.text} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.text} numberOfLines={1}>
        <Text style={styles.bold}>@{item.discount}%</Text> Off from
      </Text>
      <Text style={styles.text} numberOfLines={1}>
        {item.seller}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  image: { width: '100%', aspectRatio: 1, borderRadius: radius.md, marginBottom: 8 },
  text: { ...typography.body, lineHeight: 22 },
  bold: { fontFamily: fonts.semibold },
});
