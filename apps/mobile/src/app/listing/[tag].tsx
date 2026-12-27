import { useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { useCatalog } from '@/features/catalog/catalog';
import { ProductResults } from '@/features/catalog/ProductResults';

/** Products of one category or brand (screens LIST-01 grid, LIST-02 list). */
export default function ListingScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const { getListingTitle, getProducts } = useCatalog();

  return (
    <ProductResults
      title={getListingTitle(tag)}
      products={getProducts(tag)}
      empty={<EmptyState title="No products yet" message="Please check back soon." />}
    />
  );
}
