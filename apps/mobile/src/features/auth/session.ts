import { useSyncExternalStore } from 'react';

import { fromServerPhone } from '@/utils/phone';
import { resetStores } from '@/utils/store';

/**
 * The person who is logged in. The details come from the server.
 * TEST STAND-IN: the notification choices are only kept until the app reloads.
 */
export type RecoveryPhone = { id: string; name: string; phone: string };

export type NotificationCategory =
  | 'ACCOUNT_ALERTS'
  | 'SHIPMENTS'
  | 'RECOMMENDATIONS'
  | 'WAITLISTED_DEALS'
  | 'SHOPPING'
  | 'COMMUNITY';

export type User = {
  fullName: string;
  email: string;
  /** Ten digits without +91. Empty when the person has not given one. */
  phone: string;
  recoveryPhones: RecoveryPhone[];
  /** Which push notifications are on. */
  notifications: Record<NotificationCategory, boolean>;
};

const createUser = (): User => ({
  fullName: '',
  email: '',
  phone: '',
  recoveryPhones: [],
  notifications: {
    ACCOUNT_ALERTS: true,
    SHIPMENTS: false,
    RECOMMENDATIONS: true,
    WAITLISTED_DEALS: false,
    SHOPPING: true,
    COMMUNITY: true,
  },
});

/** What the server knows about a person. */
export type ServerUser = { fullName: string; email: string; phone: string | null; recoveryPhones: RecoveryPhone[] };

const fromServer = ({ fullName, email, phone, recoveryPhones }: ServerUser) => ({
  fullName,
  email,
  phone: phone ? fromServerPhone(phone) : '',
  recoveryPhones: recoveryPhones.map((item) => ({ ...item, phone: fromServerPhone(item.phone) })),
});

let user = createUser();
let loggedIn = false;
let loginNumber = 0;
const listeners = new Set<() => void>();

export const getUser = () => user;

export function updateUser(changes: Partial<User>) {
  user = { ...user, ...changes };
  tellScreens();
}

/** Shows what the server saved. */
export const setProfile = (profile: ServerUser) => updateUser(fromServer(profile));

const tellScreens = () => listeners.forEach((listener) => listener());

export const isLoggedIn = () => loggedIn;

/** Changes with every login, to notice an answer that was meant for the previous person. */
export const getLoginNumber = () => loginNumber;

/**
 * Opens the app for this person, with nothing left over from the previous one.
 * A new person starts empty. Others see the sample messages, cards and wishlist, until those come from the server too.
 */
export function startLogin(profile: ServerUser, isNew: boolean) {
  loginNumber++;
  resetStores(isNew ? 'empty' : 'sample');
  user = { ...createUser(), ...fromServer(profile) };
  loggedIn = true;
  tellScreens();
}

/** Closes the screens that need a login. */
export function endLogin() {
  loggedIn = false;
  tellScreens();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The logged-in person. Screens using this redraw by themselves when a detail changes. */
export const useUser = () => useSyncExternalStore(subscribe, getUser, getUser);
export const useLoggedIn = () => useSyncExternalStore(subscribe, isLoggedIn, isLoggedIn);
