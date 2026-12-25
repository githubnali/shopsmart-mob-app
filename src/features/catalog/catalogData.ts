import type { ImageProps } from 'expo-image';

/** SAMPLE DATA. When the backend exists, categories and products come from the server instead. */

export type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  /** The shop that sells it. */
  merchant: string;
  /** The listings this product appears in (see `listingTitles` below). */
  tags: string[];
  image: ImageProps['source'];
};

export type CategoryGroup = { name: string; items: { name: string; tag: string }[] };

/** The Categories page. "Men" comes from the design; the contents of the other groups are made up. */
export const categoryGroups: CategoryGroup[] = [
  {
    name: 'Womens',
    items: [
      { name: 'Dresses', tag: 'dresses' },
      { name: 'Jackets', tag: 'womens-jackets' },
      { name: 'Sweaters', tag: 'womens-sweaters' },
      { name: 'Handbags', tag: 'handbags' },
    ],
  },
  {
    name: 'Men',
    items: [
      { name: 'Shirt', tag: 'shirts' },
      { name: 'T-shirt', tag: 't-shirts' },
      { name: 'Jeans', tag: 'jeans' },
      { name: 'Sweaters', tag: 'mens-sweaters' },
      { name: 'Kurta', tag: 'kurta' },
      { name: 'Pants', tag: 'pants' },
      { name: 'Shorts', tag: 'shorts' },
    ],
  },
  { name: 'Kids', items: [{ name: 'All kidswear', tag: 'kids' }] },
  {
    name: 'Beauty & grooming',
    items: [
      { name: 'Skincare', tag: 'skincare' },
      { name: 'Makeup', tag: 'makeup' },
    ],
  },
  {
    name: 'Festive wears',
    items: [
      { name: 'For women', tag: 'festive-women' },
      { name: 'For men', tag: 'festive-men' },
    ],
  },
  {
    name: 'Accessories',
    items: [
      { name: 'Earphones', tag: 'gadgets' },
      { name: 'Handbags', tag: 'handbags' },
    ],
  },
];

/** Page titles for listings that are not in `categoryGroups`, or that need a clearer name. */
const listingTitles: Record<string, string> = {
  mens: 'Menswear',
  womens: 'Womenswear',
  kids: 'Kidswear',
  gadgets: 'Earphones',
  menswire: 'Menswire',
  alphamale: 'Alphamale',
  trendora: 'Trendora',
};

export function getListingTitle(tag: string) {
  const item = categoryGroups.flatMap((group) => group.items).find((entry) => entry.tag === tag);
  return listingTitles[tag] ?? item?.name ?? 'Products';
}

export const getProducts = (tag: string) => products.filter((product) => product.tags.includes(tag));

// The design shows the same shirts under "T-shirt", so they carry both tags for now.
const products: Product[] = [
  {
    id: 'p1',
    title: 'Classic blue shirt',
    description: 'Slim fit cotton shirt',
    price: 100,
    merchant: 'Myntra',
    tags: ['mens', 'shirts', 't-shirts', 'menswire'],
    image: require('@/assets/images/products/shirt-1.jpg'),
  },
  {
    id: 'p2',
    title: 'White formal shirt with a spread collar and long sleeves',
    description: 'Wrinkle-free cotton for the office',
    price: 85,
    merchant: 'Amazon',
    tags: ['mens', 'shirts', 't-shirts', 'menswire'],
    image: require('@/assets/images/products/shirt-2.jpg'),
  },
  {
    id: 'p3',
    title: 'Short sleeve shirt',
    description: 'Light summer linen',
    price: 60,
    merchant: 'Myntra',
    tags: ['mens', 'shirts', 't-shirts', 'alphamale'],
    image: require('@/assets/images/products/shirt-3.jpg'),
  },
  {
    id: 'p4',
    title: 'Lilac casual shirt',
    description: 'Relaxed everyday fit',
    price: 72,
    merchant: 'Myntra',
    tags: ['mens', 'shirts', 't-shirts', 'alphamale'],
    image: require('@/assets/images/products/shirt-4.jpg'),
  },
  {
    id: 'p5',
    title: 'Black leather jacket',
    description: 'Biker style with zips',
    price: 240,
    merchant: 'Amazon',
    tags: ['mens', 'alphamale'],
    image: require('@/assets/images/home/trend-2.jpg'),
  },
  {
    id: 'p6',
    title: 'Tan chino pants',
    description: 'Tapered stretch cotton',
    price: 55,
    merchant: 'Myntra',
    tags: ['mens', 'pants', 'menswire'],
    image: require('@/assets/images/home/trend-1.jpg'),
  },
  {
    id: 'p7',
    title: 'Yellow track suit',
    description: 'Cropped hoodie and joggers',
    price: 95,
    merchant: 'Amazon',
    tags: ['womens', 'trendora'],
    image: require('@/assets/images/home/trend-3.jpg'),
  },
  {
    id: 'p8',
    title: 'Oversized black jacket',
    description: 'Heavy cotton twill',
    price: 130,
    merchant: 'Myntra',
    tags: ['womens', 'womens-jackets', 'trendora'],
    image: require('@/assets/images/home/trend-4.jpg'),
  },
  {
    id: 'p9',
    title: 'Burgundy wool coat with a high collar',
    description: 'Warm winter wool blend',
    price: 210,
    merchant: 'Amazon',
    tags: ['womens', 'womens-jackets', 'trendora'],
    image: require('@/assets/images/home/trend-5.jpg'),
  },
  {
    id: 'p10',
    title: 'Floral wrap dress',
    description: 'Flowing summer dress',
    price: 78,
    merchant: 'Myntra',
    tags: ['womens', 'dresses'],
    image: require('@/assets/images/home/trend-6.jpg'),
  },
  {
    id: 'p11',
    title: 'Ribbed knit sweater',
    description: 'Soft chunky knit',
    price: 65,
    merchant: 'Myntra',
    tags: ['womens', 'womens-sweaters', 'trendora'],
    image: require('@/assets/images/home/trend-8.jpg'),
  },
  {
    id: 'p12',
    title: 'Green leather handbag',
    description: 'Structured with top handles',
    price: 100,
    merchant: 'Myntra',
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-1.jpg'),
  },
  {
    id: 'p13',
    title: 'Quilted shoulder bag with a gold chain',
    description: 'Cream with a chain strap',
    price: 145,
    merchant: 'Amazon',
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-2.jpg'),
  },
  {
    id: 'p14',
    title: 'Blue tote bag',
    description: 'Roomy everyday tote',
    price: 88,
    merchant: 'Myntra',
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-3.jpg'),
  },
  {
    id: 'p15',
    title: 'Peach mini handbag',
    description: 'Compact with a charm',
    price: 92,
    merchant: 'Myntra',
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-4.jpg'),
  },
  {
    id: 'p16',
    title: 'Groove X53',
    description: 'Crystal clear sound',
    price: 100,
    merchant: 'Myntra',
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-1.jpg'),
  },
  {
    id: 'p17',
    title: 'Blastical Eclipse 001 - X5246',
    description: 'Deep bass, wired',
    price: 120,
    merchant: 'Amazon',
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-2.jpg'),
  },
  {
    id: 'p18',
    title: 'Syntax 141',
    description: 'Never miss any beat',
    price: 45,
    merchant: 'Myntra',
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-3.jpg'),
  },
  {
    id: 'p19',
    title: 'Groove Earphones X45',
    description: 'In-ear with a mic',
    price: 35,
    merchant: 'Myntra',
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-4.jpg'),
  },
  {
    id: 'p20',
    title: 'Kids denim shirt',
    description: 'Soft washed denim',
    price: 38,
    merchant: 'Myntra',
    tags: ['kids'],
    image: require('@/assets/images/products/kids-1.jpg'),
  },
];
