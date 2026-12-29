import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { ApiProblem, callPublic } from '@/api/client';

import { openSession, type Session } from './authApi';

const failed = () => new ApiProblem('GOOGLE_FAILED', 'Logging in with Google did not work. Please try again.');

/**
 * Opens Google's page in the browser and logs in. False when the person closed the page.
 * Google only talks to our server. The app gets a code back, which works only with the secret it kept here.
 */
export async function logInWithGoogle(): Promise<boolean> {
  const returnTo = Linking.createURL('google');
  const { url, secret } = await callPublic<{ url: string; secret: string }>('/auth/google/start', { returnTo });
  const result = await WebBrowser.openAuthSessionAsync(url, returnTo).catch(() => {
    throw new ApiProblem(
      'GOOGLE_FAILED',
      Platform.OS === 'web'
        ? 'Your browser blocked the Google page. Allow pop-ups for this page and try again.'
        : 'We could not open the Google page. Please try again.',
    );
  });
  if (result.type !== 'success') return false;
  const code = Linking.parse(result.url).queryParams?.code;
  if (typeof code !== 'string') throw failed();
  await openSession(await callPublic<Session>('/auth/google/finish', { secret, code }));
  return true;
}
