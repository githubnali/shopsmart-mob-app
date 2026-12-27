import type { Href } from 'expo-router';
import type { ReactNode } from 'react';

import { LoadGate } from '@/components/LoadGate';
import { addressStore } from '@/features/checkout/addresses';

/** Shows a page once the saved addresses are there. */
export function AddressGate(props: { title: string; fallback?: Href; children: ReactNode }) {
  return <LoadGate store={addressStore} failed="Your addresses did not open" {...props} />;
}
