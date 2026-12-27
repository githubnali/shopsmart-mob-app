import { useCatalog } from '@/features/catalog/catalog';
import { ProductResults } from '@/features/catalog/ProductResults';
import { getSampleMatches } from '@/features/search/visualSearch';

/** All products that look like a photo (screen VS-04). */
export default function VisualMatchesScreen() {
  return <ProductResults title="Visual matches" products={getSampleMatches(useCatalog())} empty={null} />;
}
