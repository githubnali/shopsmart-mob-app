import { categoryGroups, type ColorId, type Product } from '@/features/catalog/catalogData';

export type Filters = {
  /** Category tags. */
  categories: string[];
  brands: string[];
  /** Lowest and highest price. Not set = any price. */
  price?: [number, number];
  colors: ColorId[];
  /** At least this many percent off. 0 = any. */
  discount: number;
};

export const noFilters: Filters = { categories: [], brands: [], colors: [], discount: 0 };

/** Nothing picked in a group means that everything in the group is fine. */
const matches = (picked: string[], values: string[]) =>
  picked.length === 0 || picked.some((value) => values.includes(value));

export const applyFilters = (products: Product[], { categories, brands, price, colors, discount }: Filters) =>
  products.filter(
    (product) =>
      matches(categories, product.tags) &&
      matches(brands, [product.brand]) &&
      matches(colors, product.colors) &&
      (!price || (product.price >= price[0] && product.price <= price[1])) &&
      product.discount >= discount,
  );

/** The number on the "Filters" button. */
export const countFilters = ({ categories, brands, price, colors, discount }: Filters) =>
  categories.length + brands.length + colors.length + (price ? 1 : 0) + (discount ? 1 : 0);

export type Facet = { value: string; name: string; count: number };

const byCount = (a: Facet, b: Facet) => b.count - a.count;

/** The categories these products belong to, with the most products first. */
export function getCategoryFacets(products: Product[]): Facet[] {
  const names = new Map(categoryGroups.flatMap((group) => group.items).map((item) => [item.tag, item.name]));
  return [...names]
    .map(([value, name]) => ({ value, name, count: products.filter((p) => p.tags.includes(value)).length }))
    .filter((facet) => facet.count > 0)
    .sort(byCount);
}

export const getBrandFacets = (products: Product[]): Facet[] =>
  [...new Set(products.map((product) => product.brand))]
    .map((name) => ({ value: name, name, count: products.filter((p) => p.brand === name).length }))
    .sort(byCount);

/** The end of the price slider: the highest price, rounded up to the next 10. */
export const getTopPrice = (products: Product[]) =>
  Math.max(10, Math.ceil(Math.max(0, ...products.map((product) => product.price)) / 10) * 10);
