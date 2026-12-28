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
      id: 'n2',
      category: 'SHOPPING',
      title: 'Save $5 on your first order',
      text: 'Use the code FIRSTPURCHASE in your cart.',
      at: dayFromNow(-1, 18),
      read: false,
      link: '/offers',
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
