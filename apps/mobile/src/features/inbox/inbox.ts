import type { Href } from 'expo-router';

import type { NotificationCategory } from '@/features/auth/session';
import { dayFromNow } from '@/utils/date';
import { createStore } from '@/utils/store';

/** TEST STAND-IN for the messages from the server (/v1/notifications). */
export type Notice = {
  id: string;
  category: NotificationCategory;
  title: string;
  text: string;
  at: number;
  read: boolean;
  /** The page that opens when it is tapped. */
  link?: Href;
};

const store = createStore<Notice[]>(
  [
    {
      id: 'n1',
      category: 'SHIPMENTS',
      title: 'Ready to deliver',
      text: 'Your Skeleton print T-shirt has been picked and will be on its way soon.',
      at: dayFromNow(0, 0, 15),
      read: false,
      link: { pathname: '/order/[id]', params: { id: 'o1' } },
    },
    {
      id: 'n2',
      category: 'SHOPPING',
      title: 'Save $5 on your first order',
      text: 'Use the code FIRSTPURCHASE in your cart.',
      at: dayFromNow(-1, 18),
      read: false,
      link: '/offers',
    },
    {
      id: 'n3',
      category: 'SHIPMENTS',
      title: 'Exchange requested',
      text: 'We will pick up your Skeleton print T-shirt and bring you size M.',
      at: dayFromNow(-1, 10),
      read: true,
      link: { pathname: '/request/[id]', params: { id: 'o2' } },
    },
    {
      id: 'n4',
      category: 'SHIPMENTS',
      title: 'Order delivered',
      text: 'How do you like your Fashion style plain T-shirt? Leave a review.',
      at: dayFromNow(-2, 19),
      read: true,
      link: { pathname: '/order/[id]', params: { id: 'o3' } },
    },
    {
      id: 'n5',
      category: 'RECOMMENDATIONS',
      title: 'Picked for you',
      text: 'Coats and jackets for the cold days.',
      at: dayFromNow(-4, 9),
      read: true,
      link: { pathname: '/listing/[tag]', params: { tag: 'womens-jackets' } },
    },
  ],
  [],
);

/** Newest first. */
export const useNotices = () => store.useValue();
export const useUnreadCount = () => store.useValue().filter((notice) => !notice.read).length;

/** Adds a message to the top. */
export const notify = (notice: Pick<Notice, 'category' | 'title' | 'text' | 'link'>) =>
  store.set([{ ...notice, id: `n${Date.now()}`, at: Date.now(), read: false }, ...store.get()]);

export const markRead = (id: string) =>
  store.set(store.get().map((notice) => (notice.id === id ? { ...notice, read: true } : notice)));

export const markAllRead = () => store.set(store.get().map((notice) => ({ ...notice, read: true })));
