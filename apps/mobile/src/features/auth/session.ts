import { useSyncExternalStore } from 'react';

import { clearStores } from '@/utils/store';

/**
 * TEST STAND-IN for the logged-in person's details, kept in memory until the app reloads.
 * When the backend exists, they come from GET /v1/me and the addresses under it.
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

const createUser = (fullName: string, email: string, phone = ''): User => ({
  fullName: fullName.trim(),
  email: email.trim(),
  phone,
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

const createSampleUser = () => createUser('Kyle Garrick', 'kylegarrick@email.com', '9876543210'); // the person in the design

let user = createSampleUser();
const listeners = new Set<() => void>();

export const getUser = () => user;

export function updateUser(changes: Partial<User>) {
  user = { ...user, ...changes };
  listeners.forEach((listener) => listener());
}

/** Starts a fresh account, with nothing left over from the previous person. */
export function startNewUser(fullName: string, email: string) {
  clearStores();
  updateUser(createUser(fullName, email));
}

/** Forgets everything after the account is deleted. The next test login finds the sample person, with nothing saved. */
export function removeUser() {
  clearStores();
  updateUser(createSampleUser());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The logged-in person. Screens using this redraw by themselves when a detail changes. */
export const useUser = () => useSyncExternalStore(subscribe, getUser, getUser);
