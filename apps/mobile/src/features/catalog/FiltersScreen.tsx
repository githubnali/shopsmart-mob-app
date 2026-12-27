import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { RangeSlider, StepSlider } from '@/components/ui/Slider';
import { TextField } from '@/components/ui/TextField';
import { type Product, productColors, useCatalog } from '@/features/catalog/catalog';
import {
  applyFilters,
  countFilters,
  type Filters,
  getBrandFacets,
  getCategoryFacets,
  getTopPrice,
  noFilters,
} from '@/features/catalog/filters';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

const DISCOUNTS = [0, 20, 40, 60, 80, 100];
const BRANDS_SHOWN = 3;
const COLORS_SHOWN = 5;

type FiltersScreenProps = {
  visible: boolean;
  /** All products of the page, before filtering. */
  products: Product[];
  value: Filters;
  onApply: (filters: Filters) => void;
  onClose: () => void;
};

/** Filters for a list of products (screen FILT-01). Nothing changes until "Show results" is tapped. */
export function FiltersScreen({ visible, onClose, ...content }: FiltersScreenProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible && <Content onClose={onClose} {...content} />}
    </Modal>
  );
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);

function Content({ products, value, onApply, onClose }: Omit<FiltersScreenProps, 'visible'>) {
  const { menu } = useCatalog();
  const [draft, setDraft] = useState(value);
  const [brandSearch, setBrandSearch] = useState<string>(); // not set = the search box is hidden
  const [allColors, setAllColors] = useState(false);

  const change = (changes: Partial<Filters>) => setDraft({ ...draft, ...changes });

  const brands = getBrandFacets(products);
  const visibleBrands =
    brandSearch === undefined
      ? brands.filter((brand, index) => index < BRANDS_SHOWN || draft.brands.includes(brand.value))
      : brands.filter((brand) => brand.name.toLowerCase().includes(brandSearch.trim().toLowerCase()));
  const visibleColors = productColors.filter(
    (color, index) => allColors || index < COLORS_SHOWN || draft.colors.includes(color.id),
  );
  const topPrice = getTopPrice(products);
  const price = draft.price ?? [0, topPrice];
  const found = applyFilters(products, draft).length;

  return (
    <FormScreen
      header={
        <ScreenHeader
          title="Filters"
          onClose={onClose}
          right={
            // As wide as the X, so the title stays in the middle.
            <View style={styles.right}>
              {countFilters(draft) > 0 && (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={12}
                  onPress={() => setDraft(noFilters)}
                  style={styles.clear}>
                  <Text style={styles.clearText}>Clear</Text>
                </Pressable>
              )}
            </View>
          }
        />
      }
      footer={
        <Button
          title={found ? `Show results (${found})` : 'No results'}
          disabled={!found}
          onPress={() => {
            onApply(draft);
            onClose();
          }}
        />
      }>
      <Heading title="Categories" first />
      <View style={styles.chips}>
        {getCategoryFacets(products, menu).map((category) => (
          <Chip
            key={category.value}
            multi
            title={category.name}
            count={category.count}
            selected={draft.categories.includes(category.value)}
            onPress={() => change({ categories: toggle(draft.categories, category.value) })}
            style={styles.chip}
          />
        ))}
      </View>

      <Heading title="Brands" />
      <View style={styles.chips}>
        {visibleBrands.map((brand) => (
          <Chip
            key={brand.value}
            multi
            title={brand.name}
            count={brand.count}
            selected={draft.brands.includes(brand.value)}
            onPress={() => change({ brands: toggle(draft.brands, brand.value) })}
            style={styles.chip}
          />
        ))}
        {brandSearch !== undefined && visibleBrands.length === 0 && (
          <Text style={styles.noBrands}>No brand with this name</Text>
        )}
        {brandSearch === undefined && brands.length > BRANDS_SHOWN && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search brands"
            onPress={() => setBrandSearch('')}
            style={({ pressed }) => [styles.pill, styles.searchPill, pressed && styles.pressed]}>
            <Image
              source={require('@/assets/images/icons/search.png')}
              style={styles.icon}
              tintColor={colors.primary}
            />
          </Pressable>
        )}
      </View>
      {brandSearch !== undefined && (
        <View style={styles.brandSearch}>
          <TextField
            label="Search brands"
            hideLabel
            placeholder="Search brands"
            value={brandSearch}
            onChangeText={setBrandSearch}
            autoCorrect={false}
            autoFocus
          />
        </View>
      )}

      <Heading title="Price" value={`${money(price[0])} - ${money(price[1])}`} />
      <View style={styles.price}>
        <RangeSlider
          label="price"
          max={topPrice}
          value={price}
          onChange={(next) => change({ price: next[0] === 0 && next[1] === topPrice ? undefined : next })}
        />
      </View>

      <Heading title="Colors" />
      <View style={styles.colors}>
        {visibleColors.map((color) => {
          const selected = draft.colors.includes(color.id);
          const pale = color.id === 'white' || color.id === 'yellow';
          return (
            <Pressable
              key={color.id}
              accessibilityRole="checkbox"
              accessibilityLabel={color.name}
              aria-checked={selected}
              onPress={() => change({ colors: toggle(draft.colors, color.id) })}
              style={[
                styles.color,
                { backgroundColor: color.hex },
                color.id === 'white' && styles.whiteColor,
                selected && styles.colorOn,
              ]}>
              {selected && (
                <Image
                  source={require('@/assets/images/icons/check.png')}
                  style={styles.icon}
                  tintColor={pale ? colors.textPrimary : colors.onPrimary}
                />
              )}
            </Pressable>
          );
        })}
        {!allColors && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More colors"
            onPress={() => setAllColors(true)}
            style={({ pressed }) => [styles.pill, styles.colorPill, pressed && styles.pressed]}>
            <Image source={require('@/assets/images/icons/more.png')} style={styles.icon} tintColor={colors.primary} />
          </Pressable>
        )}
      </View>

      <Heading title="Discount" value={draft.discount ? `${draft.discount}% or more` : 'Any'} />
      <View style={styles.discount}>
        <StepSlider
          label="Lowest discount"
          steps={DISCOUNTS}
          value={draft.discount}
          onChange={(discount) => change({ discount })}
        />
      </View>
    </FormScreen>
  );
}

function Heading({ title, value, first }: { title: string; value?: string; first?: boolean }) {
  return (
    <View style={[styles.headingRow, first && styles.firstHeading]}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {!!value && <Text style={styles.heading}>{value}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  icon: { width: 24, height: 24 },
  right: { width: 24, height: 24 },
  clear: { position: 'absolute', right: 0, top: 2, width: 60, alignItems: 'flex-end' },
  clearText: { ...typography.body, fontFamily: fonts.semibold, color: colors.primary },

  headingRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 33 },
  firstHeading: { marginTop: 17 },
  heading: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.textPrimary },

  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 14, marginTop: 13 },
  chip: { minHeight: 34 },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: { width: 46, height: 34 },
  brandSearch: { marginTop: 14 },
  noBrands: { ...typography.body, color: colors.textMuted },

  price: { marginTop: 5 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  color: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  whiteColor: { borderWidth: 1, borderColor: colors.dotInactive },
  colorOn: { borderWidth: 2, borderColor: colors.primary },
  colorPill: { width: 46, height: 40 },
  discount: { marginTop: 7 },
});
