import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import type { Product } from '@/features/catalog/catalog';
import { fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Square photo with three lines of text. Set the width with `style`; the photo follows it. */
export function TrendingCard({ product, style }: { product: Product; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.title}, ${money(product.price)}, ${product.discount}% off from ${product.brand}`}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
      style={({ pressed }) => [style, pressed && styles.pressed]}>
      <Image source={product.image} style={styles.image} />
      <Text style={styles.text} numberOfLines={1}>
        {product.title}
      </Text>
      <Text style={styles.text} numberOfLines={1}>
        {product.discount > 0 ? (
          <>
            <Text style={styles.bold}>@{product.discount}%</Text> Off from
          </>
        ) : (
          `${money(product.price)} from`
        )}
      </Text>
      <Text style={styles.text} numberOfLines={1}>
        {product.brand}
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
