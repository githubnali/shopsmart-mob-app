import { type Href, useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { createServerStore } from '@/utils/serverStore';

/** The messages behind the bell, and which kinds someone wants, on the server (/v1/notifications). */
export type NotificationCategory =
  | 'ACCOUNT_ALERTS'
  | 'SHIPMENTS'
  | 'RECOMMENDATIONS'
  | 'WAITLISTED_DEALS'
  | 'SHOPPING'
  | 'COMMUNITY';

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

type ServerLink = { kind: string; id: string | null };
type Answer = {
  items: (Omit<Notice, 'at' | 'link'> & { at: string; link: ServerLink | null })[];
  choices: Record<NotificationCategory, boolean>;
};

/** A kind this version of the app does not know yet opens nothing. */
function toHref({ kind, id }: ServerLink): Href | undefined {
  if (kind === 'OFFERS') return '/offers';
  if (kind === 'ORDERS') return '/orders';
  if (kind === 'ACCOUNT') return '/account';
  if (!id) return undefined;
  if (kind === 'ORDER') return { pathname: '/order/[id]', params: { id } };
  if (kind === 'REQUEST') return { pathname: '/request/[id]', params: { id } };
  if (kind === 'PRODUCT') return { pathname: '/product/[id]', params: { id } };
  if (kind === 'CATEGORY') return { pathname: '/listing/[tag]', params: { tag: id } };
  return undefined;
}

export const inboxStore = createServerStore('/notifications', ({ items, choices }: Answer) => ({
  /** Newest first. */
  notices: items.map((item): Notice => ({ ...item, at: Date.parse(item.at), link: item.link ? toHref(item.link) : undefined })),
  choices,
}));

const none: Notice[] = [];

export const useNotices = () => inboxStore.useState().value?.notices ?? none;
export const useUnreadCount = () => useNotices().filter((notice) => !notice.read).length;

const LOOK_EVERY = 60_000;

/** Keeps the dot on the bell up to date while a main screen is open. */
export function useInboxUpdates() {
  useFocusEffect(
    useCallback(() => {
      void inboxStore.load();
    }, []),
  );
  useEffect(() => {
    const look = () => {
      if (AppState.currentState === 'active') void inboxStore.load();
    };
    const timer = setInterval(look, LOOK_EVERY);
    const back = AppState.addEventListener('change', look); // coming back from another app
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, []);
}

/** When this fails, the message simply stays unread. */
export const markRead = (id: string) => void inboxStore.send('POST', '/read', { ids: [id] }).catch(() => {});

/** These throw an ApiProblem with a message for the person. */
export const markAllRead = () => inboxStore.send('POST', '/read', { all: true });
export const saveChoice = (category: NotificationCategory, on: boolean) => inboxStore.send('PUT', `/choices/${category}`, { on });
