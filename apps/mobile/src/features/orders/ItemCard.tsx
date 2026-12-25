import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { Product } from '@/features/catalog/catalogData';
import { colors, fonts, radius, typography } from '@/theme/tokens';

/** An ordered product, with its photo filling the left edge of the card. */
export function ItemCard({ product, size, quantity }: { product: Product; size?: string; quantity: number }) {
  const details = [size && `Size ${size}`, `Quantity: ${quantity}`].filter(Boolean).join(' · ');

  return (
    <View style={styles.card}>
      <Image source={product.image} style={styles.photo} contentPosition="top" />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {product.title}
        </Text>
        <Text style={styles.details} numberOfLines={1}>
          {details}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    height: 72,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  photo: { width: 54, height: '100%' },
  text: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },
  title: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  details: { ...typography.caption, lineHeight: 18, color: colors.textMuted },
});
