import { useSyncExternalStore } from 'react';

import { fromServerPhone } from '@/utils/phone';
import { resetStores } from '@/utils/store';

/**
 * The person who is logged in. The details come from the server.
 */
export type RecoveryPhone = { id: string; name: string; phone: string };

export type User = {
  fullName: string;
  email: string;
  /** Ten digits without +91. Empty when the person has not given one. */
  phone: string;
  recoveryPhones: RecoveryPhone[];
};

const createUser = (): User => ({
  fullName: '',
  email: '',
  phone: '',
  recoveryPhones: [],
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

function updateUser(changes: Partial<User>) {
  user = { ...user, ...changes };
  tellScreens();
}

/** Shows what the server saved. */
export const setProfile = (profile: ServerUser) => updateUser(fromServer(profile));

const tellScreens = () => listeners.forEach((listener) => listener());

export const isLoggedIn = () => loggedIn;

/** Changes with every login, to notice an answer that was meant for the previous person. */
export const getLoginNumber = () => loginNumber;

/** Opens the app for this person, with nothing left over from the previous one. */
export function startLogin(profile: ServerUser) {
  loginNumber++;
  resetStores();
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
