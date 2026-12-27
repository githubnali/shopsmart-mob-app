import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { HeaderIcons } from '@/components/HeaderIcons';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useCatalog } from '@/features/catalog/catalog';
import { getBrandFacets } from '@/features/catalog/filters';
import { colors, fonts, radius, typography } from '@/theme/tokens';

/** Every brand, opened with "See more" on Home. No design: made in the same style. */
export default function BrandsScreen() {
  const { products: all } = useCatalog();
  const brands = getBrandFacets(all).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <FormScreen header={<ScreenHeader title="Brands" align="left" right={<HeaderIcons />} />}>
      <View style={styles.grid}>
        {brands.map(({ name, count }) => {
          const { brandTag: tag, image } = all.find((product) => product.brand === name)!;
          const products = count === 1 ? '1 product' : `${count} products`;
          return (
            <View key={name} style={styles.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${products}`}
                onPress={() => router.push({ pathname: '/listing/[tag]', params: { tag } })}
                style={({ pressed }) => pressed && styles.pressed}>
                <Image source={image} style={styles.photo} />
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.count}>{products}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  // Half the gap is on each side of every card, so a lone last card keeps its normal width.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -9.5, marginTop: 16, rowGap: 20 },
  cell: { width: '50%', paddingHorizontal: 9.5 },
  pressed: { opacity: 0.85 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.lg, marginBottom: 10 },
  name: { ...typography.button, fontFamily: fonts.semibold, lineHeight: 24, color: colors.textPrimary },
  count: { ...typography.body, color: colors.textMuted },
});
