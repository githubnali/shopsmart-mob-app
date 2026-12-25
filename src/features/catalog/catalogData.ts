import type { ImageProps } from 'expo-image';

/** SAMPLE DATA. When the backend exists, categories and products come from the server instead. */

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

export type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  /** The shop that sells it. */
  merchant: string;
  brand: string;
  colors: ColorId[];
  /** Percent off. The price already includes it. */
  discount: number;
  /** The listings this product appears in (see `listingTitles` below). */
  tags: string[];
  image: ImageProps['source'];
  /** Photos on the product page, when there are more than `image`. */
  gallery?: ImageProps['source'][];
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
};

export function getListingTitle(tag: string) {
  const item = categoryGroups.flatMap((group) => group.items).find((entry) => entry.tag === tag);
  const brand = products.find((product) => brandTag(product.brand) === tag)?.brand;
  return listingTitles[tag] ?? item?.name ?? brand ?? 'Products';
}

/** "Little Loom" -> "little-loom", for the address of a brand's listing. */
export const brandTag = (brand: string) => brand.toLowerCase().replace(/\s+/g, '-');

/** Products of a category or a brand. */
export const getProducts = (tag: string) =>
  products.filter((product) => product.tags.includes(tag) || brandTag(product.brand) === tag);

export const getAllProducts = () => products;

export const getProduct = (id: string) => products.find((product) => product.id === id);

/** Other products from the same listings. */
export const getSimilar = (product: Product, count: number) =>
  products
    .filter((other) => other.id !== product.id && other.tags.some((tag) => product.tags.includes(tag)))
    .slice(0, count);

/** Sizes on the product page. `more` appears after tapping "More sizes". Bags and earphones have none. */
export function getSizes({ tags }: Product): { main: string[]; more: string[] } {
  if (tags.includes('gadgets') || tags.includes('handbags')) return { main: [], more: [] };
  if (tags.includes('kids')) return { main: ['2Y', '4Y', '6Y', '8Y'], more: ['10Y', '12Y'] };
  return { main: ['S', 'M', 'L', 'XL'], more: ['XXL', '3XL'] };
}

// The design shows the same shirts under "T-shirt", so they carry both tags for now.
const plainTshirt = require('@/assets/images/products/tshirt-1.jpg');

const products: Product[] = [
  {
    id: 'p21',
    title: 'Fashion style plain T-shirt',
    description: 'Keep it cool this season with this soft, plain cotton T-shirt.',
    price: 24,
    merchant: 'Myntra',
    brand: 'Menswire',
    colors: ['white'],
    discount: 20,
    tags: ['mens', 't-shirts', 'menswire'],
    image: plainTshirt,
    // The design has five photos but shows only the first, so it stands in for the other four.
    gallery: [plainTshirt, plainTshirt, plainTshirt, plainTshirt, plainTshirt],
  },
  {
    id: 'p22',
    title: 'Skeleton print T-shirt',
    description: 'Black printed cotton',
    price: 17,
    merchant: 'Myntra',
    brand: 'Trendora',
    colors: ['black'],
    discount: 40,
    tags: ['womens', 'trendora'],
    image: require('@/assets/images/products/tshirt-2.jpg'),
  },
  {
    id: 'p1',
    title: 'Classic blue shirt',
    description: 'Slim fit cotton shirt',
    price: 100,
    merchant: 'Myntra',
    brand: 'Menswire',
    colors: ['blue'],
    discount: 0,
    tags: ['mens', 'shirts', 't-shirts', 'menswire'],
    image: require('@/assets/images/products/shirt-1.jpg'),
  },
  {
    id: 'p2',
    title: 'White formal shirt with a spread collar and long sleeves',
    description: 'Wrinkle-free cotton for the office',
    price: 85,
    merchant: 'Amazon',
    brand: 'Menswire',
    colors: ['white'],
    discount: 10,
    tags: ['mens', 'shirts', 't-shirts', 'menswire'],
    image: require('@/assets/images/products/shirt-2.jpg'),
  },
  {
    id: 'p3',
    title: 'Short sleeve shirt',
    description: 'Light summer linen',
    price: 60,
    merchant: 'Myntra',
    brand: 'Alphamale',
    colors: ['white'],
    discount: 60,
    tags: ['mens', 'shirts', 't-shirts', 'alphamale'],
    image: require('@/assets/images/products/shirt-3.jpg'),
  },
  {
    id: 'p4',
    title: 'Lilac casual shirt',
    description: 'Relaxed everyday fit',
    price: 72,
    merchant: 'Myntra',
    brand: 'Alphamale',
    colors: ['purple'],
    discount: 30,
    tags: ['mens', 'shirts', 't-shirts', 'alphamale'],
    image: require('@/assets/images/products/shirt-4.jpg'),
  },
  {
    id: 'p5',
    title: 'Black leather jacket',
    description: 'Biker style with zips',
    price: 240,
    merchant: 'Amazon',
    brand: 'Alphamale',
    colors: ['black'],
    discount: 50,
    tags: ['mens', 'alphamale'],
    image: require('@/assets/images/home/trend-2.jpg'),
  },
  {
    id: 'p6',
    title: 'Tan chino pants',
    description: 'Tapered stretch cotton',
    price: 55,
    merchant: 'Myntra',
    brand: 'Menswire',
    colors: ['brown'],
    discount: 50,
    tags: ['mens', 'pants', 'menswire'],
    image: require('@/assets/images/home/trend-1.jpg'),
  },
  {
    id: 'p7',
    title: 'Yellow track suit',
    description: 'Cropped hoodie and joggers',
    price: 95,
    merchant: 'Amazon',
    brand: 'Trendora',
    colors: ['yellow'],
    discount: 50,
    tags: ['womens', 'trendora'],
    image: require('@/assets/images/home/trend-3.jpg'),
  },
  {
    id: 'p8',
    title: 'Oversized black jacket',
    description: 'Heavy cotton twill',
    price: 130,
    merchant: 'Myntra',
    brand: 'Trendora',
    colors: ['black'],
    discount: 50,
    tags: ['womens', 'womens-jackets', 'trendora'],
    image: require('@/assets/images/home/trend-4.jpg'),
  },
  {
    id: 'p9',
    title: 'Burgundy wool coat with a high collar',
    description: 'Warm winter wool blend',
    price: 210,
    merchant: 'Amazon',
    brand: 'Trendora',
    colors: ['red'],
    discount: 50,
    tags: ['womens', 'womens-jackets', 'trendora'],
    image: require('@/assets/images/home/trend-5.jpg'),
  },
  {
    id: 'p10',
    title: 'Floral wrap dress',
    description: 'Flowing summer dress',
    price: 78,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['white', 'red'],
    discount: 50,
    tags: ['womens', 'dresses'],
    image: require('@/assets/images/home/trend-6.jpg'),
  },
  {
    id: 'p11',
    title: 'Ribbed knit sweater',
    description: 'Soft chunky knit',
    price: 65,
    merchant: 'Myntra',
    brand: 'Trendora',
    colors: ['white', 'grey'],
    discount: 50,
    tags: ['womens', 'womens-sweaters', 'trendora'],
    image: require('@/assets/images/home/trend-8.jpg'),
  },
  {
    id: 'p12',
    title: 'Green leather handbag',
    description: 'Structured with top handles',
    price: 100,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['green'],
    discount: 0,
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-1.jpg'),
  },
  {
    id: 'p13',
    title: 'Quilted shoulder bag with a gold chain',
    description: 'Cream with a chain strap',
    price: 145,
    merchant: 'Amazon',
    brand: 'Velora',
    colors: ['brown'],
    discount: 20,
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-2.jpg'),
  },
  {
    id: 'p14',
    title: 'Blue tote bag',
    description: 'Roomy everyday tote',
    price: 88,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['blue'],
    discount: 60,
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-3.jpg'),
  },
  {
    id: 'p15',
    title: 'Peach mini handbag',
    description: 'Compact with a charm',
    price: 92,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['pink'],
    discount: 10,
    tags: ['womens', 'handbags'],
    image: require('@/assets/images/products/bag-4.jpg'),
  },
  {
    id: 'p16',
    title: 'Groove X53',
    description: 'Crystal clear sound',
    price: 100,
    merchant: 'Myntra',
    brand: 'Groove',
    colors: ['green'],
    discount: 30,
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-1.jpg'),
  },
  {
    id: 'p17',
    title: 'Blastical Eclipse 001 - X5246',
    description: 'Deep bass, wired',
    price: 120,
    merchant: 'Amazon',
    brand: 'Blastical',
    colors: ['red', 'black'],
    discount: 0,
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-2.jpg'),
  },
  {
    id: 'p18',
    title: 'Syntax 141',
    description: 'Never miss any beat',
    price: 45,
    merchant: 'Myntra',
    brand: 'Syntax',
    colors: ['green'],
    discount: 60,
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-3.jpg'),
  },
  {
    id: 'p19',
    title: 'Groove Earphones X45',
    description: 'In-ear with a mic',
    price: 35,
    merchant: 'Myntra',
    brand: 'Groove',
    colors: ['red', 'black'],
    discount: 20,
    tags: ['gadgets'],
    image: require('@/assets/images/products/headphones-4.jpg'),
  },
  {
    id: 'p20',
    title: 'Kids denim shirt',
    description: 'Soft washed denim',
    price: 38,
    merchant: 'Myntra',
    brand: 'Little Loom',
    colors: ['blue'],
    discount: 10,
    tags: ['kids'],
    image: require('@/assets/images/products/kids-1.jpg'),
  },
  {
    id: 'p23',
    title: 'Grey belted jacket',
    description: 'Loose fit with wide sleeves',
    price: 98,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['grey'],
    discount: 40,
    tags: ['womens', 'womens-jackets'],
    image: require('@/assets/images/products/jacket-1.jpg'),
  },
  {
    id: 'p24',
    title: 'Black ruffle coat with pearl buttons',
    description: 'Tailored wool blend',
    price: 185,
    merchant: 'Amazon',
    brand: 'Trendora',
    colors: ['black'],
    discount: 20,
    tags: ['womens', 'womens-jackets', 'trendora'],
    image: require('@/assets/images/products/coat-1.jpg'),
  },
  {
    id: 'p25',
    title: 'Red slogan sweatshirt',
    description: 'Soft brushed cotton',
    price: 42,
    merchant: 'Myntra',
    brand: 'Trendora',
    colors: ['red'],
    discount: 60,
    tags: ['womens', 'womens-sweaters', 'trendora'],
    image: require('@/assets/images/products/sweater-1.jpg'),
  },
  {
    id: 'p26',
    title: 'Teal lace top',
    description: 'Cropped with thin straps',
    price: 29,
    merchant: 'Myntra',
    brand: 'Velora',
    colors: ['green'],
    discount: 50,
    tags: ['womens'],
    image: require('@/assets/images/home/trend-7.jpg'),
  },
];
