import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ApiProblem, call, messageOf, photoAddress } from '@/api/client';
import { loadCart } from '@/features/cart/cart';
import { paymentStore } from '@/features/checkout/cards';
import { inboxStore } from '@/features/inbox/inbox';
import { orderStore } from '@/features/orders/orders';

type Payment = {
  id: string;
  /** The page of the payment company, on our server. */
  page: string;
  status: 'WAITING' | 'ORDERED' | 'NO_ORDER' | 'EXPIRED';
  orderNumber: string | null;
  /** Paid, but there is no order. Why, and that the money comes back. */
  problem: string | null;
};

const ASK_EVERY = 2000;

const openPage = async (page: string) => {
  try {
    await WebBrowser.openBrowserAsync(photoAddress(page));
  } catch {
    // E.g. a page is open already, or the browser blocked it. There is a button to try again.
  }
};

/**
 * Pays in the browser of the phone, outside this app. The server hears from the payment company whether it worked, so
 * we ask the server until it knows. `onOrdered` gets the order number.
 */
export function useOnlinePayment(onOrdered: (number: string) => void) {
  const [payment, setPayment] = useState<Payment>();
  const [problem, setProblem] = useState('');
  const whenOrdered = useRef(onOrdered);
  useEffect(() => {
    whenOrdered.current = onOrdered;
  });

  const id = payment?.id;
  useEffect(() => {
    if (!id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      let now: Payment | undefined;
      try {
        now = await call<Payment>('GET', `/payments/${id}`);
      } catch {
        // No connection for a moment. We ask again.
      }
      if (stopped) return;
      if (!now || now.status === 'WAITING') {
        timer = setTimeout(ask, ASK_EVERY);
        return;
      }
      if (Platform.OS === 'ios') void WebBrowser.dismissBrowser(); // elsewhere the person closes it
      await Promise.all([loadCart(), orderStore.load()]);
      void inboxStore.load();
      void paymentStore.load(); // a card may have been saved
      if (stopped) return;
      setPayment(undefined);
      if (now.status === 'ORDERED' && now.orderNumber) whenOrdered.current(now.orderNumber);
      else setProblem(now.problem ?? 'The payment page has expired. You did not pay. Please try again.');
    };
    timer = setTimeout(ask, ASK_EVERY);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id]);

  /** `toPay` is the total the person saw, in dollars. */
  const start = async (orderKey: string, addressId: string, toPay: number) => {
    setProblem('');
    try {
      const expectedTotal = { amount: Math.round(toPay * 100), currency: 'USD' };
      const started = await call<Payment>('POST', '/payments', { orderKey, addressId, expectedTotal });
      setPayment(started);
      void openPage(started.page);
    } catch (error) {
      setProblem(messageOf(error));
      // The server refused, for example because a price changed.
      if (error instanceof ApiProblem && error.code !== 'OFFLINE') await loadCart();
    }
  };

  return {
    waiting: !!payment,
    problem,
    start,
    openAgain: () => payment && void openPage(payment.page),
    /** When they did pay after all, the server still places the order or gives the money back. */
    stop: () => setPayment(undefined),
  };
}
