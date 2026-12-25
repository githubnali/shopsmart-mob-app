import { Image, type ImageProps } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIcons } from '@/components/HeaderIcons';
import { ScreenHeader } from '@/components/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import type { Product } from '@/features/catalog/catalogData';
import { applyFilters, countFilters, noFilters } from '@/features/catalog/filters';
import { FiltersScreen } from '@/features/catalog/FiltersScreen';
import { ProductListCard } from '@/features/catalog/ProductCard';
import { ProductGrid } from '@/features/catalog/ProductGrid';
import { type SortId, sortProducts } from '@/features/catalog/sort';
import { SortSheet } from '@/features/catalog/SortSheet';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

type ProductResultsProps = {
  title: string;
  products: Product[];
  initialView?: 'grid' | 'list';
  /** Shown when there are no products at all. */
  empty: ReactNode;
};

/** A page of products with a count, grid or list view, sorting and filters. Used by listings and searches. */
export function ProductResults({ title, products, initialView = 'grid', empty }: ProductResultsProps) {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState(initialView);
  const [sort, setSort] = useState<SortId>('relevance');
  const [sortOpen, setSortOpen] = useState(false);
  const [filters, setFilters] = useState(noFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const shown = sortProducts(applyFilters(products, filters), sort);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title={title} align="left" right={<HeaderIcons />} />

      {products.length === 0 ? (
        empty
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.countRow}>
              <Text style={styles.count}>
                {shown.length} {shown.length === 1 ? 'result' : 'results'} found
              </Text>
              <IconButton
                icon={
                  view === 'grid' ? require('@/assets/images/icons/list.png') : require('@/assets/images/icons/grid.png')
                }
                label={view === 'grid' ? 'Show as list' : 'Show as grid'}
                onPress={() => setView(view === 'grid' ? 'list' : 'grid')}
              />
            </View>

            {view === 'list' ? (
              <View style={styles.list}>
                {shown.map((product) => (
                  <ProductListCard key={product.id} product={product} />
                ))}
              </View>
            ) : (
              <View style={styles.grid}>
                <ProductGrid products={shown} />
              </View>
            )}
          </ScrollView>

          <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
            <BarButton
              title="Sort"
              icon={require('@/assets/images/icons/sort.png')}
              onPress={() => setSortOpen(true)}
            />
            <BarButton
              title="Filters"
              icon={require('@/assets/images/icons/filter.png')}
              badge={countFilters(filters)}
              onPress={() => setFiltersOpen(true)}
            />
          </View>
        </>
      )}

      <SortSheet visible={sortOpen} value={sort} onChange={setSort} onClose={() => setSortOpen(false)} />
      <FiltersScreen
        visible={filtersOpen}
        products={products}
        value={filters}
        onApply={setFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

type BarButtonProps = { title: string; icon: ImageProps['source']; badge?: number; onPress: () => void };

function BarButton({ title, icon, badge = 0, onPress }: BarButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge} active` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}>
      <View>
        <Image source={icon} style={styles.barIcon} tintColor={colors.textSecondary} />
        {badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText} maxFontSizeMultiplier={1}>
              {badge}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.barText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 24, marginTop: 11 },
  count: { ...typography.body, color: colors.textMuted },
  grid: { marginTop: 11 },
  list: { gap: 12, marginTop: 11 },
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  barButton: { flex: 1, height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  barIcon: { width: 24, height: 24 },
  barText: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  badge: {
    position: 'absolute',
    left: 21,
    top: -13,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderBottomLeftRadius: 0,
    backgroundColor: colors.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15, color: colors.onPrimary },
  pressed: { opacity: 0.6 },
});
