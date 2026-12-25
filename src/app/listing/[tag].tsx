import { Image, type ImageProps } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIcons } from '@/components/HeaderIcons';
import { ScreenHeader } from '@/components/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { getListingTitle, getProducts } from '@/features/catalog/catalogData';
import { ProductGridCard, ProductListCard } from '@/features/catalog/ProductCard';
import { type SortId, sortProducts } from '@/features/catalog/sort';
import { SortSheet } from '@/features/catalog/SortSheet';
import { openComingSoon } from '@/features/home/openComingSoon';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

/** Products of one category or brand (screens LIST-01 grid, LIST-02 list). */
export default function ListingScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<SortId>('relevance');
  const [sortOpen, setSortOpen] = useState(false);

  const products = sortProducts(getProducts(tag), sort);
  const isEmpty = products.length === 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title={getListingTitle(tag)} align="left" right={<HeaderIcons />} />

      {isEmpty ? (
        <View style={styles.empty}>
          <Text style={typography.h2}>No products yet</Text>
          <Text style={styles.count}>Please check back soon.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.countRow}>
            <Text style={styles.count}>
              {products.length} {products.length === 1 ? 'result' : 'results'} found
            </Text>
            <IconButton
              icon={view === 'grid' ? require('@/assets/images/icons/list.png') : require('@/assets/images/icons/grid.png')}
              label={view === 'grid' ? 'Show as list' : 'Show as grid'}
              onPress={() => setView(view === 'grid' ? 'list' : 'grid')}
            />
          </View>

          {view === 'list' ? (
            <View style={styles.list}>
              {products.map((product) => (
                <ProductListCard key={product.id} product={product} />
              ))}
            </View>
          ) : (
            // Two separate columns, so a long title only pushes down the cards below it.
            <View style={styles.grid}>
              {[0, 1].map((column) => (
                <View key={column} style={styles.column}>
                  {products
                    .filter((_, index) => index % 2 === column)
                    .map((product) => (
                      <ProductGridCard key={product.id} product={product} />
                    ))}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {!isEmpty && (
        <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
          <BarButton
            title="Sort"
            icon={require('@/assets/images/icons/sort.png')}
            onPress={() => setSortOpen(true)}
          />
          <BarButton
            title="Filters"
            icon={require('@/assets/images/icons/filter.png')}
            onPress={() => openComingSoon('Filters')}
          />
        </View>
      )}
      <SortSheet visible={sortOpen} value={sort} onChange={setSort} onClose={() => setSortOpen(false)} />
    </View>
  );
}

function BarButton({ title, icon, onPress }: { title: string; icon: ImageProps['source']; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}>
      <Image source={icon} style={styles.barIcon} tintColor={colors.textSecondary} />
      <Text style={styles.barText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 24, marginTop: 11 },
  count: { ...typography.body, color: colors.textMuted },
  grid: { flexDirection: 'row', gap: 19, marginTop: 11 },
  column: { flex: 1, gap: 19 },
  list: { gap: 12, marginTop: 11 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  barButton: { flex: 1, height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  barIcon: { width: 24, height: 24 },
  barText: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  pressed: { opacity: 0.6 },
});
