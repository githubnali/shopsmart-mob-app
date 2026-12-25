import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import type { Product } from '@/features/catalog/catalogData';
import { openComingSoon } from '@/features/home/openComingSoon';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

/** Taken from the design. Get each shop's permission before launch. A shop without a logo shows only its name. */
const merchantLogos: Record<string, ImageProps['source']> = {
  Myntra: require('@/assets/images/merchants/myntra.png'),
  Amazon: require('@/assets/images/merchants/amazon.png'),
};

const openProduct = () => openComingSoon('Product details');

/** Product with the photo on top, for the two-column view. */
export function ProductGridCard({ product }: { product: Product }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.title}, $${product.price}, ${product.merchant}`}
      onPress={openProduct}
      style={({ pressed }) => pressed && styles.pressed}>
      <Image source={product.image} style={styles.gridImage} />
      <Text style={styles.title} numberOfLines={2}>
        {product.title}
      </Text>
      <Text style={styles.description} numberOfLines={1}>
        {product.description}
      </Text>
      <View style={styles.priceRow}>
        <Text style={styles.price}>${product.price}</Text>
        <View style={styles.divider} />
        {merchantLogos[product.merchant] && <Image source={merchantLogos[product.merchant]} style={styles.logo} />}
        <Text style={styles.merchant} numberOfLines={1}>
          {product.merchant}
        </Text>
      </View>
    </Pressable>
  );
}

/** Product with the photo on the left and a heart, for the list view. */
export function ProductListCard({ product }: { product: Product }) {
  const [liked, setLiked] = useState(false); // becomes a real wishlist when that screen is built

  return (
    <View style={styles.listCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${product.title}, $${product.price}, on ${product.merchant}`}
        onPress={openProduct}
        style={({ pressed }) => [styles.listMain, pressed && styles.pressed]}>
        <Image source={product.image} style={styles.listImage} />
        <View style={styles.listText}>
          <Text style={styles.title} numberOfLines={2}>
            {product.title}
          </Text>
          <Text style={styles.description} numberOfLines={1}>
            {product.description}
          </Text>
          <Text style={[styles.price, styles.listPrice]}>${product.price}</Text>
          <View style={styles.listMerchant}>
            {merchantLogos[product.merchant] && (
              <Image source={merchantLogos[product.merchant]} style={styles.logo} />
            )}
            <Text style={styles.merchant} numberOfLines={1}>
              On {product.merchant}
            </Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.heart}>
        <IconButton
          icon={liked ? require('@/assets/images/icons/heart-filled.png') : require('@/assets/images/icons/heart.png')}
          label={liked ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`}
          color={liked ? colors.primary : colors.iconMuted}
          onPress={() => setLiked(!liked)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  title: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  description: { ...typography.caption, lineHeight: 20, color: colors.textSecondary },
  price: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  merchant: { ...typography.body, flexShrink: 1, color: colors.textMuted },

  logo: { width: 24, height: 24 },

  gridImage: { width: '100%', aspectRatio: 1, borderRadius: radius.lg, marginBottom: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  divider: { width: 1, height: 22, marginHorizontal: 4, backgroundColor: colors.border },

  listCard: {
    height: 168,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  listMain: { flex: 1, flexDirection: 'row' },
  listImage: { width: 128, height: '100%' },
  listText: { flex: 1, padding: 15 },
  listPrice: { marginTop: 6 },
  listMerchant: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 'auto', marginRight: 36 },
  heart: { position: 'absolute', right: spacing.lg, bottom: 15 },
});
