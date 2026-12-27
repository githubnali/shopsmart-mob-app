import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { Product } from '@/features/catalog/catalog';
import { colors, fonts, radius, spacing } from '@/theme/tokens';

type BrandCardProps = { tag: string; products: Product[]; background: ImageProps['source'] };

/** Coloured card with a brand's name and its best discount. Hidden when the brand has nothing for sale. */
export function BrandCard({ tag, products, background }: BrandCardProps) {
  if (products.length === 0) return null;
  const name = products[0].brand;
  const discount = Math.max(...products.map((product) => product.discount));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={discount ? `${name}, up to ${discount}% off` : name}
      onPress={() => router.push({ pathname: '/listing/[tag]', params: { tag } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Image source={background} style={StyleSheet.absoluteFill} />
      {discount > 0 && (
        <>
          <Text style={styles.name}>Up to</Text>
          <Text style={styles.discount}>{discount}% OFF</Text>
        </>
      )}
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 160,
    height: 200,
    borderRadius: radius.md,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.screen,
    paddingBottom: 17,
  },
  pressed: { opacity: 0.85 },
  discount: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, color: colors.onPrimary },
  name: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.onPrimary },
});
