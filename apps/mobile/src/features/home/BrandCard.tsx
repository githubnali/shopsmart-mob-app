import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { Brand } from '@/features/home/homeData';
import { colors, fonts, radius, spacing } from '@/theme/tokens';

/** Coloured card with a brand's discount and name. */
export function BrandCard({ brand }: { brand: Brand }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${brand.discount}% off, ${brand.name}`}
      onPress={() => router.push({ pathname: '/listing/[tag]', params: { tag: brand.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Image source={brand.background} style={StyleSheet.absoluteFill} />
      <Text style={styles.discount}>{brand.discount}% OFF</Text>
      <Text style={styles.name} numberOfLines={1}>
        {brand.name}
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
