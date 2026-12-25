import type { ImageProps } from 'expo-image';

/**
 * Onboarding slide content (screens ONB-01..03).
 *
 * Each slide has a 3-photo collage: one tall photo on the left, two stacked on the right.
 * The photos were cut out of the design screens, so the white/grey corner brackets are
 * part of the main and top photos. To replace one, overwrite the file in
 * assets/images/onboarding/ (same name) with an export that includes the bracket.
 * placeholderColor shows while a photo is loading.
 *
 * Later this content will come from the API (GET /v1/app/onboarding); this file stays as the offline fallback.
 */
export type CollageTile = {
  placeholderColor: string;
  label: string; // describes the photo; also used by screen readers
  image: ImageProps['source'];
};

export type OnboardingSlide = {
  id: string;
  title: string;
  subtitle: string;
  collage: [CollageTile, CollageTile, CollageTile]; // [left tall, right top, right bottom]
};

export const onboardingSlides: OnboardingSlide[] = [
  {
    id: 'discover',
    title: 'Discover Products\nYou Love',
    subtitle: 'Find items that match your style.',
    collage: [
      { placeholderColor: '#E9E9EB', label: 'Black and red sneakers in a red bag', image: require('@/assets/images/onboarding/slide1-main.jpg') },
      { placeholderColor: '#C9CCCF', label: 'Black t-shirt on a hanger', image: require('@/assets/images/onboarding/slide1-top.jpg') },
      { placeholderColor: '#E6DCCF', label: 'Hand holding a phone', image: require('@/assets/images/onboarding/slide1-bottom.jpg') },
    ],
  },
  {
    id: 'discounts',
    title: 'Unlock Exclusive\nDiscounts',
    subtitle: 'Save more on every purchase.',
    collage: [
      { placeholderColor: '#E8C9B5', label: 'Man smiling at his phone', image: require('@/assets/images/onboarding/slide2-main.jpg') },
      { placeholderColor: '#D9DDE3', label: 'Man in a blue shirt using a phone', image: require('@/assets/images/onboarding/slide2-top.jpg') },
      { placeholderColor: '#9FD3B0', label: 'Man in a yellow t-shirt using a phone', image: require('@/assets/images/onboarding/slide2-bottom.jpg') },
    ],
  },
  {
    id: 'checkout',
    title: 'Enjoy Fast, Secure\nCheckout',
    subtitle: 'Shop easily with safe payments.',
    collage: [
      { placeholderColor: '#2FA6E8', label: 'Two people laughing at a phone', image: require('@/assets/images/onboarding/slide3-main.jpg') },
      { placeholderColor: '#9BA9B5', label: 'Friends looking at a phone', image: require('@/assets/images/onboarding/slide3-top.jpg') },
      { placeholderColor: '#EFE4D8', label: 'Hand holding a phone with the checkout screen', image: require('@/assets/images/onboarding/slide3-bottom.jpg') },
    ],
  },
];
