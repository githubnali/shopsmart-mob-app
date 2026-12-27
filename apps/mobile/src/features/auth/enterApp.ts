import { router } from 'expo-router';

import { endLogin } from './session';

/** Opens Home and clears the login screens, so "back" cannot return to them. */
export function enterApp() {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/home');
}

/** Opens Login after signing out and clears the app's screens, so "back" cannot return to them. */
export function leaveApp() {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/login');
  endLogin();
}
