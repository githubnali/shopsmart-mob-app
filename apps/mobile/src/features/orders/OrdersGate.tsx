import type { Href } from 'expo-router';
import type { ReactNode } from 'react';

import { LoadGate } from '@/components/LoadGate';
import { orderStore } from '@/features/orders/orders';

/** Shows a page once the orders are there, with their newest status. */
export function OrdersGate(props: { title: string; fallback?: Href; children: ReactNode }) {
  return <LoadGate store={orderStore} failed="Your orders did not open" {...props} />;
}
