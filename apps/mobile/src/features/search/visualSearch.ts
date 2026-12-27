import { type Catalog, getCatalog, type Product } from '@/features/catalog/catalog';
import { rememberSearch } from '@/features/search/search';

/**
 * TEST STAND-IN for photo search (POST /v1/search/visual). The photo is NOT looked at and never leaves
 * the phone: the same products come back every time.
 * The real version makes the photo smaller (longest side 1024) and sends it to the server.
 */
export async function findMatches(photo: string): Promise<Product[]> {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  rememberSearch({ label: 'Photo search', photo });
  return getSampleMatches(getCatalog());
}

/** In the order of the design. */
export function getSampleMatches({ getProducts }: Catalog): Product[] {
  const first = ['oversized-black-jacket', 'burgundy-wool-coat', 'grey-belted-jacket', 'black-ruffle-coat', 'red-slogan-sweatshirt'];
  const rank = (product: Product) => (first.includes(product.id) ? first.indexOf(product.id) : first.length);
  return getProducts('womens').sort((a, b) => rank(a) - rank(b));
}
