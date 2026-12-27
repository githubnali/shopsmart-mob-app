import type { Href } from 'expo-router';
import type { ReactNode } from 'react';

import { LoadGate } from '@/components/LoadGate';
import { cartStore } from '@/features/cart/cart';

/** Shows a page once the cart is there, with the newest prices and stock. */
export function CartGate(props: { title: string; fallback?: Href; children: ReactNode }) {
  return <LoadGate store={cartStore} failed="Your cart did not open" {...props} />;
}
