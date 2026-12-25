import type { ImageProps } from 'expo-image';

/** SAMPLE DATA from the design. When the backend exists, this comes from the server instead. */

type Picture = ImageProps['source'];

export type Category = { id: string; name: string; image: Picture };
export type TrendingItem = { id: string; productId: string; title: string; discount: number; seller: string; image: Picture };
export type Brand = { id: string; name: string; discount: number; background: Picture };

export const categories: Category[] = [
  { id: 'mens', name: 'Mens', image: require('@/assets/images/home/category-mens.jpg') },
  { id: 'womens', name: 'Womens', image: require('@/assets/images/home/category-womens.jpg') },
  { id: 'kids', name: 'Kids', image: require('@/assets/images/home/category-kids.jpg') },
  { id: 'gadgets', name: 'Gadgets', image: require('@/assets/images/home/category-gadgets.jpg') },
];

const deal = { discount: 50, seller: 'Gildan super store' };

const homePicks: TrendingItem[] = [
  { id: 't1', productId: 'p6', title: 'Buy menswear', ...deal, image: require('@/assets/images/home/trend-1.jpg') },
  { id: 't2', productId: 'p5', title: 'Buy menswear', ...deal, image: require('@/assets/images/home/trend-2.jpg') },
];

const morePicks: TrendingItem[] = [
  { id: 't3', productId: 'p7', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-3.jpg') },
  { id: 't4', productId: 'p8', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-4.jpg') },
  { id: 't5', productId: 'p9', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-5.jpg') },
  { id: 't6', productId: 'p10', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-6.jpg') },
  { id: 't7', productId: 'p26', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-7.jpg') },
  { id: 't8', productId: 'p11', title: 'Buy womenswear', ...deal, image: require('@/assets/images/home/trend-8.jpg') },
];

/** The "Trending now" row on Home. */
export const trendingPreview = [...homePicks, ...morePicks.slice(0, 3)];
/** The full Trending page. */
export const trending = [...morePicks, ...homePicks];

export const brands: Brand[] = [
  { id: 'menswire', name: 'Menswire', discount: 60, background: require('@/assets/images/home/brand-1.png') },
  { id: 'alphamale', name: 'Alphamale', discount: 40, background: require('@/assets/images/home/brand-2.png') },
  // The design shows only the edge of a third, indigo card. Its name and discount are made up.
  { id: 'trendora', name: 'Trendora', discount: 30, background: require('@/assets/images/home/brand-3.png') },
];
