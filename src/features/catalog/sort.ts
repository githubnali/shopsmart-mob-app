import type { Product } from '@/features/catalog/catalogData';

export const sortOptions = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'price-low', label: 'Price: low to high' },
  { id: 'price-high', label: 'Price: high to low' },
] as const;

export type SortId = (typeof sortOptions)[number]['id'];

export function sortProducts(products: Product[], sort: SortId) {
  if (sort === 'relevance') return products;
  const direction = sort === 'price-low' ? 1 : -1;
  return [...products].sort((a, b) => (a.price - b.price) * direction);
}
