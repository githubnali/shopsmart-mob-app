import { router } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { useCatalog } from '@/features/catalog/catalog';
import { ProductResults } from '@/features/catalog/ProductResults';
import { useVisualMatches } from '@/features/search/visualSearch';

/** All products that look like a photo (screen VS-04). */
export default function VisualMatchesScreen() {
  const { getProduct } = useCatalog();
  const products = useVisualMatches().flatMap((id) => getProduct(id) ?? []);
  return (
    <ProductResults
      title="Visual matches"
      products={products}
      empty={
        <EmptyState
          title="Nothing looks like this"
          message="Try another photo, with the product large and in good light."
          action={{ title: 'Search with a photo', onPress: () => router.replace('/search/camera') }}
        />
      }
    />
  );
}
