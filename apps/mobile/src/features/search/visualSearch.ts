import { getProducts, type Product } from '@/features/catalog/catalogData';
import { rememberSearch } from '@/features/search/search';

/**
 * TEST STAND-IN for photo search (POST /v1/search/visual). The photo is NOT looked at and never leaves
 * the phone: the same sample products come back every time.
 * The real version makes the photo smaller (longest side 1024) and sends it to the server.
 */
export async function findMatches(photo: string): Promise<Product[]> {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  rememberSearch({ label: 'Photo search', photo });
  return getSampleMatches();
}

/** In the order of the design. */
export function getSampleMatches(): Product[] {
  const first = ['p8', 'p9', 'p23', 'p24', 'p25'];
  const rank = (product: Product) => (first.includes(product.id) ? first.indexOf(product.id) : first.length);
  return getProducts('womens').sort((a, b) => rank(a) - rank(b));
}
