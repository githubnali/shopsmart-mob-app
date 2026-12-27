import type { ImageProps } from 'expo-image';
import { useSyncExternalStore } from 'react';

import { getPublic, messageOf, photoAddress } from '@/api/client';

/**
 * What the shop sells, from the server (GET /v1/categories and /v1/products).
 * Everything is loaded at once and kept in memory, so filters and search are instant. That is fine for a small shop.
 */

/** Colours to filter by. The first five are always shown; the rest appear after tapping "more". */
export const productColors = [
  { id: 'pink', name: 'Pink', hex: '#FFA2A2' },
  { id: 'purple', name: 'Purple', hex: '#A098F5' },
  { id: 'yellow', name: 'Yellow', hex: '#FFDA96' },
  { id: 'grey', name: 'Grey', hex: '#667378' },
  { id: 'blue', name: 'Blue', hex: '#4C8DDB' },
  { id: 'black', name: 'Black', hex: '#172B33' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'red', name: 'Red', hex: '#D8232A' },
  { id: 'green', name: 'Green', hex: '#2E8B6E' },
  { id: 'brown', name: 'Brown', hex: '#B07A45' },
] as const;
export type ColorId = (typeof productColors)[number]['id'];

/** `id` is what goes in the cart: this size of this product. */
export type Size = { id: string; name: string; inStock: boolean };

export type Product = {
  /** Its name in an address, such as "classic-blue-shirt". */
  id: string;
  title: string;
  description: string;
  /** In dollars. */
  price: number;
  brand: string;
  brandTag: string;
  colors: ColorId[];
  /** Percent off. The price already includes it. */
  discount: number;
  /** The categories it is in, and the groups above them. */
  tags: string[];
  image: ImageProps['source'];
  photos: ImageProps['source'][];
  /** Empty for things without sizes, such as bags. */
  sizes: Size[];
  /** What goes in the cart when there are no sizes. */
  onlyId?: string;
  inStock: boolean;
  /** Its place under "Trending now". */
  trendingRank: number | null;
};

export type Category = { tag: string; name: string; title: string };
export type CategoryGroup = Category & { items: Category[] };

type ServerCategory = { slug: string; name: string; title: string };
type ServerGroup = ServerCategory & { items: ServerCategory[] };
/** Amounts are in cents. */
type ServerProduct = {
  slug: string;
  title: string;
  description: string;
  brand: { slug: string; name: string };
  price: { amount: number };
  discountPercent: number;
  colors: ColorId[];
  categories: string[];
  photos: string[];
  variants: { id: string; size: string | null; inStock: boolean }[];
  inStock: boolean;
  trendingRank: number | null;
};

function toProduct({ slug, price, brand, discountPercent, categories, photos, variants, ...product }: ServerProduct): Product {
  const pictures = photos.map((path) => ({ uri: photoAddress(path) }));
  return {
    ...product,
    id: slug,
    price: price.amount / 100,
    brand: brand.name,
    brandTag: brand.slug,
    discount: discountPercent,
    tags: categories,
    image: pictures[0],
    photos: pictures,
    sizes: variants.flatMap(({ id, size, inStock }) => (size ? [{ id, name: size, inStock }] : [])),
    onlyId: variants.find(({ size }) => !size)?.id,
  };
}

const toCategory = ({ slug, name, title }: ServerCategory): Category => ({ tag: slug, name, title });

function createCatalog(serverGroups: ServerGroup[], serverProducts: ServerProduct[]) {
  const products = serverProducts.map(toProduct);
  const groups = serverGroups.map((group): CategoryGroup => ({ ...toCategory(group), items: group.items.map(toCategory) }));
  const categories: Category[] = groups.flatMap((group) => [group, ...group.items]);

  return {
    products,
    /** Every category and every group. */
    categories,
    /** The Categories page. A group without categories of its own opens all its products. */
    menu: groups.map((group) => ({
      ...group,
      items: group.items.length > 0 ? group.items : [{ ...group, name: `All ${group.title.toLowerCase()}` }],
    })),
    getProduct: (id: string) => products.find((product) => product.id === id),
    /** Products of a category, a group or a brand. */
    getProducts: (tag: string) => products.filter((product) => product.tags.includes(tag) || product.brandTag === tag),
    getListingTitle: (tag: string) =>
      categories.find((category) => category.tag === tag)?.title ??
      products.find((product) => product.brandTag === tag)?.brand ??
      'Products',
    getTrending: () =>
      products
        .filter((product) => product.trendingRank !== null)
        .sort((a, b) => (a.trendingRank ?? 0) - (b.trendingRank ?? 0)),
    /** Other products that share categories with this one. The ones that share most come first. */
    getSimilar(product: Product, count: number) {
      const shared = (other: Product) => other.tags.filter((tag) => product.tags.includes(tag)).length;
      return products
        .filter((other) => other.id !== product.id && other.inStock && shared(other) > 0)
        .sort((a, b) => shared(b) - shared(a))
        .slice(0, count);
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;

/** Sizes on the product page. `more` appears after tapping "More sizes". */
export const getSizes = ({ sizes }: Product) => ({ main: sizes.slice(0, 4), more: sizes.slice(4) });

export const sizesInStock = ({ sizes }: Product) => sizes.filter((size) => size.inStock).map((size) => size.name);

/** What to put in the cart. Undefined when a size is still needed. */
export const cartIdOf = ({ sizes, onlyId }: Product, size?: string) =>
  sizes.length > 0 ? sizes.find(({ name }) => name === size)?.id : onlyId;

const FRESH = 60_000;
const nothing = createCatalog([], []);

type State = { catalog?: Catalog; problem?: string };
let state: State = {};
let loadedAt = 0;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function setState(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getState = () => state;

export const useCatalogState = () => useSyncExternalStore(subscribe, getState, getState);

/** What the shop sells. Screens using this redraw by themselves when it changes. */
export const useCatalog = () => useCatalogState().catalog ?? nothing;

/** The same, for code outside a screen. */
export const getCatalog = () => state.catalog ?? nothing;

/** Gets the products, unless that happened less than a minute ago. `now` gets them anyway. Never throws. */
export function loadCatalog(now = false): Promise<void> {
  if (!now && state.catalog && Date.now() - loadedAt < FRESH) return Promise.resolve();
  loading ??= load().finally(() => {
    loading = undefined;
  });
  return loading;
}

async function load() {
  if (state.problem) setState({}); // trying again
  try {
    const [categories, products] = await Promise.all([
      getPublic<{ items: ServerGroup[] }>('/categories'),
      getPublic<{ items: ServerProduct[] }>('/products'),
    ]);
    loadedAt = Date.now();
    setState({ catalog: createCatalog(categories.items, products.items) });
  } catch (error) {
    // When there are products from a moment ago, those stay on the screen.
    if (!state.catalog) setState({ problem: messageOf(error) });
  }
}
