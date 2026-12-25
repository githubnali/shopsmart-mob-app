import type { ImageProps } from 'expo-image';

/** Taken from the design. Get each shop's permission before launch. A shop without a logo shows only its name. */
export const merchantLogos: Record<string, ImageProps['source']> = {
  Myntra: require('@/assets/images/merchants/myntra.png'),
  Amazon: require('@/assets/images/merchants/amazon.png'),
};
