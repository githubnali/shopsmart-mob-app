/** MADE-UP categories and products, to try the shop with. Replace them with your real stock before launch. */

export type SampleCategory = { slug: string; name: string; title: string; items?: SampleCategory[] };

const same = (slug: string, name: string): SampleCategory => ({ slug, name, title: name });

export const sampleCategories: SampleCategory[] = [
  {
    slug: 'womens',
    name: 'Womens',
    title: 'Womenswear',
    items: [same('dresses', 'Dresses'), same('womens-jackets', 'Jackets'), same('womens-sweaters', 'Sweaters')],
  },
  {
    slug: 'mens',
    name: 'Men',
    title: 'Menswear',
    items: [
      same('shirts', 'Shirt'),
      same('t-shirts', 'T-shirt'),
      same('jeans', 'Jeans'),
      same('mens-sweaters', 'Sweaters'),
      same('kurta', 'Kurta'),
      same('pants', 'Pants'),
      same('shorts', 'Shorts'),
    ],
  },
  { slug: 'kids', name: 'Kids', title: 'Kidswear' },
  {
    slug: 'beauty',
    name: 'Beauty & grooming',
    title: 'Beauty & grooming',
    items: [same('skincare', 'Skincare'), same('makeup', 'Makeup')],
  },
  {
    slug: 'festive',
    name: 'Festive wears',
    title: 'Festive wears',
    items: [same('festive-women', 'For women'), same('festive-men', 'For men')],
  },
  {
    slug: 'accessories',
    name: 'Accessories',
    title: 'Accessories',
    items: [same('gadgets', 'Earphones'), same('handbags', 'Handbags')],
  },
];

export type SampleProduct = {
  slug: string;
  title: string;
  description: string;
  brand: string;
  /** In dollars. */
  price: number;
  /** The price before the discount, when there is one. */
  was?: number;
  colors: string[];
  categories: string[];
  photo: string;
  /** Place under "Trending now". */
  trending?: number;
  /** How many we have of each size. */
  stock: Record<string, number> | number;
};

const clothes = { S: 12, M: 20, L: 18, XL: 10, XXL: 5, '3XL': 0 };
const kidsClothes = { '2Y': 8, '4Y': 10, '6Y': 10, '8Y': 6, '10Y': 4, '12Y': 0 };

/** In the order the app shows them. */
export const sampleProducts: SampleProduct[] = [
  { slug: 'fashion-style-plain-t-shirt', title: 'Fashion style plain T-shirt', description: 'Keep it cool this season with this soft, plain cotton T-shirt.', brand: 'Menswire', price: 24, was: 30, colors: ['white'], categories: ['t-shirts'], photo: 'tshirt-1.jpg', stock: clothes },
  { slug: 'skeleton-print-t-shirt', title: 'Skeleton print T-shirt', description: 'Black printed cotton', brand: 'Trendora', price: 17, was: 28.5, colors: ['black'], categories: ['womens'], photo: 'tshirt-2.jpg', stock: clothes },
  { slug: 'classic-blue-shirt', title: 'Classic blue shirt', description: 'Slim fit cotton shirt', brand: 'Menswire', price: 100, colors: ['blue'], categories: ['shirts', 't-shirts'], photo: 'shirt-1.jpg', stock: { ...clothes, S: 0 } },
  { slug: 'white-formal-shirt', title: 'White formal shirt with a spread collar and long sleeves', description: 'Wrinkle-free cotton for the office', brand: 'Menswire', price: 85, was: 94.5, colors: ['white'], categories: ['shirts', 't-shirts'], photo: 'shirt-2.jpg', stock: clothes },
  { slug: 'short-sleeve-shirt', title: 'Short sleeve shirt', description: 'Light summer linen', brand: 'Alphamale', price: 60, was: 150, colors: ['white'], categories: ['shirts', 't-shirts'], photo: 'shirt-3.jpg', stock: clothes },
  { slug: 'lilac-casual-shirt', title: 'Lilac casual shirt', description: 'Relaxed everyday fit', brand: 'Alphamale', price: 72, was: 103, colors: ['purple'], categories: ['shirts', 't-shirts'], photo: 'shirt-4.jpg', stock: clothes },
  { slug: 'black-leather-jacket', title: 'Black leather jacket', description: 'Biker style with zips', brand: 'Alphamale', price: 240, was: 480, colors: ['black'], categories: ['mens'], photo: 'trend-2.jpg', trending: 2, stock: { S: 2, M: 3, L: 3, XL: 0 } },
  { slug: 'tan-chino-pants', title: 'Tan chino pants', description: 'Tapered stretch cotton', brand: 'Menswire', price: 55, was: 110, colors: ['brown'], categories: ['pants'], photo: 'trend-1.jpg', trending: 1, stock: clothes },
  { slug: 'yellow-track-suit', title: 'Yellow track suit', description: 'Cropped hoodie and joggers', brand: 'Trendora', price: 95, was: 190, colors: ['yellow'], categories: ['womens'], photo: 'trend-3.jpg', trending: 3, stock: clothes },
  { slug: 'oversized-black-jacket', title: 'Oversized black jacket', description: 'Heavy cotton twill', brand: 'Trendora', price: 130, was: 260, colors: ['black'], categories: ['womens-jackets'], photo: 'trend-4.jpg', trending: 4, stock: clothes },
  { slug: 'burgundy-wool-coat', title: 'Burgundy wool coat with a high collar', description: 'Warm winter wool blend', brand: 'Trendora', price: 210, was: 420, colors: ['red'], categories: ['womens-jackets'], photo: 'trend-5.jpg', trending: 5, stock: { S: 3, M: 4, L: 2, XL: 1 } },
  { slug: 'floral-wrap-dress', title: 'Floral wrap dress', description: 'Flowing summer dress', brand: 'Velora', price: 78, was: 156, colors: ['white', 'red'], categories: ['dresses'], photo: 'trend-6.jpg', trending: 6, stock: clothes },
  { slug: 'ribbed-knit-sweater', title: 'Ribbed knit sweater', description: 'Soft chunky knit', brand: 'Trendora', price: 65, was: 130, colors: ['white', 'grey'], categories: ['womens-sweaters'], photo: 'trend-8.jpg', trending: 8, stock: clothes },
  { slug: 'green-leather-handbag', title: 'Green leather handbag', description: 'Structured with top handles', brand: 'Velora', price: 100, colors: ['green'], categories: ['womens', 'handbags'], photo: 'bag-1.jpg', stock: 7 },
  { slug: 'quilted-shoulder-bag', title: 'Quilted shoulder bag with a gold chain', description: 'Cream with a chain strap', brand: 'Velora', price: 145, was: 181.5, colors: ['brown'], categories: ['womens', 'handbags'], photo: 'bag-2.jpg', stock: 4 },
  { slug: 'blue-tote-bag', title: 'Blue tote bag', description: 'Roomy everyday tote', brand: 'Velora', price: 88, was: 220, colors: ['blue'], categories: ['womens', 'handbags'], photo: 'bag-3.jpg', stock: 0 },
  { slug: 'peach-mini-handbag', title: 'Peach mini handbag', description: 'Compact with a charm', brand: 'Velora', price: 92, was: 102.5, colors: ['pink'], categories: ['womens', 'handbags'], photo: 'bag-4.jpg', stock: 9 },
  { slug: 'groove-x53', title: 'Groove X53', description: 'Crystal clear sound', brand: 'Groove', price: 100, was: 143, colors: ['green'], categories: ['gadgets'], photo: 'headphones-1.jpg', stock: 15 },
  { slug: 'blastical-eclipse-001', title: 'Blastical Eclipse 001 - X5246', description: 'Deep bass, wired', brand: 'Blastical', price: 120, colors: ['red', 'black'], categories: ['gadgets'], photo: 'headphones-2.jpg', stock: 6 },
  { slug: 'syntax-141', title: 'Syntax 141', description: 'Never miss any beat', brand: 'Syntax', price: 45, was: 113, colors: ['green'], categories: ['gadgets'], photo: 'headphones-3.jpg', stock: 30 },
  { slug: 'groove-earphones-x45', title: 'Groove Earphones X45', description: 'In-ear with a mic', brand: 'Groove', price: 35, was: 44, colors: ['red', 'black'], categories: ['gadgets'], photo: 'headphones-4.jpg', stock: 25 },
  { slug: 'kids-denim-shirt', title: 'Kids denim shirt', description: 'Soft washed denim', brand: 'Little Loom', price: 38, was: 42.5, colors: ['blue'], categories: ['kids'], photo: 'kids-1.jpg', stock: kidsClothes },
  { slug: 'grey-belted-jacket', title: 'Grey belted jacket', description: 'Loose fit with wide sleeves', brand: 'Velora', price: 98, was: 163.5, colors: ['grey'], categories: ['womens-jackets'], photo: 'jacket-1.jpg', stock: clothes },
  { slug: 'black-ruffle-coat', title: 'Black ruffle coat with pearl buttons', description: 'Tailored wool blend', brand: 'Trendora', price: 185, was: 231.5, colors: ['black'], categories: ['womens-jackets'], photo: 'coat-1.jpg', stock: { S: 2, M: 5, L: 4, XL: 2 } },
  { slug: 'red-slogan-sweatshirt', title: 'Red slogan sweatshirt', description: 'Soft brushed cotton', brand: 'Trendora', price: 42, was: 105, colors: ['red'], categories: ['womens-sweaters'], photo: 'sweater-1.jpg', stock: clothes },
  { slug: 'teal-lace-top', title: 'Teal lace top', description: 'Cropped with thin straps', brand: 'Velora', price: 29, was: 58, colors: ['green'], categories: ['womens'], photo: 'trend-7.jpg', trending: 7, stock: clothes },
];
