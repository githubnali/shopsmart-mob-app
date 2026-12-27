import type { ImageProps } from 'expo-image';

type Picture = ImageProps['source'];

/** The round pictures on Home. `id` is the category's name on the server. */
export const categories: { id: string; name: string; image: Picture }[] = [
  { id: 'mens', name: 'Mens', image: require('@/assets/images/home/category-mens.jpg') },
  { id: 'womens', name: 'Womens', image: require('@/assets/images/home/category-womens.jpg') },
  { id: 'kids', name: 'Kids', image: require('@/assets/images/home/category-kids.jpg') },
  { id: 'gadgets', name: 'Gadgets', image: require('@/assets/images/home/category-gadgets.jpg') },
];

/** The brands on Home and their card colours. The names and discounts come from their products. */
export const homeBrands: { tag: string; background: Picture }[] = [
  { tag: 'menswire', background: require('@/assets/images/home/brand-1.png') },
  { tag: 'alphamale', background: require('@/assets/images/home/brand-2.png') },
  { tag: 'trendora', background: require('@/assets/images/home/brand-3.png') },
];
