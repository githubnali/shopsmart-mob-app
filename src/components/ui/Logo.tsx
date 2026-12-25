import { Image } from 'expo-image';

/** The "Shopsmart." logo, taken from the design. Change `height` to resize it. */
export function Logo({ height = 29 }: { height?: number }) {
  return (
    <Image
      source={require('@/assets/images/logo.png')}
      style={{ height, width: height * (622 / 116) }}
      contentFit="contain"
      accessibilityLabel="Shopsmart"
    />
  );
}
