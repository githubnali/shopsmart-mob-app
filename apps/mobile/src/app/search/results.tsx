import { router, useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { useCatalog } from '@/features/catalog/catalog';
import { ProductResults } from '@/features/catalog/ProductResults';
import { searchProducts } from '@/features/search/search';

/** Products for the words typed in Search (screen SRCH-02). */
export default function SearchResultsScreen() {
  const catalog = useCatalog();
  const { q = '' } = useLocalSearchParams<{ q?: string }>();

  return (
    <ProductResults
      title={q}
      products={searchProducts(catalog, q)}
      initialView="list"
      empty={
        <EmptyState
          title="No products found"
          message={`Nothing matches “${q}”. Check the spelling or try another word.`}
          action={{
            title: 'Search again',
            onPress: () => (router.canGoBack() ? router.back() : router.replace('/search')),
          }}
        />
      }
    />
  );
}
