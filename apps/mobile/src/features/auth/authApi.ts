import { ApiProblem, call, callPublic, forgetTokens, onLoginEnded, readTokens, saveTokens } from '@/api/client';
import { showToast } from '@/components/Toast';

import { leaveApp } from './enterApp';
import { isLoggedIn, type ServerUser, startLogin } from './session';

/** Signing up, logging in and logging out on the server. Resetting a password is still a stand-in: see below. */

export type SignUpDetails = { fullName: string; email: string; password: string };

/** The server is waiting for the code it sent. The id goes back together with the code. */
type SentCode = { challengeId: string };
type Session = { accessToken: string; refreshToken: string; user: ServerUser & { isNewUser: boolean } };

/** The sign-up screen lets nobody through without agreeing to the terms. */
export const signUp = (details: SignUpDetails) =>
  callPublic<SentCode>('/auth/signup', { ...details, termsAccepted: true });

export const resendCode = (challengeId: string) => callPublic<SentCode>('/auth/otp/resend', { challengeId });

/** Checks the emailed code. When it is right, the new person is logged in. */
export async function verifyCode(challengeId: string, code: string) {
  await open(await callPublic<Session>('/auth/otp/verify', { challengeId, code }));
}

export async function logIn(identifier: string, password: string) {
  await open(await callPublic<Session>('/auth/login', { identifier, password }));
}

/** Logs out on this phone, even when the server cannot be reached. */
export async function signOut() {
  await call('POST', '/auth/logout').catch(() => {});
  await forgetTokens();
}

/** Runs once when the app opens: is someone still logged in from last time? */
export async function restoreLogin() {
  onLoginEnded(() => {
    if (!isLoggedIn()) return;
    leaveApp();
    showToast({ title: 'Please log in again', message: 'You were logged out to keep your account safe.' });
  });
  try {
    if (!(await readTokens())) return;
    startLogin(await call<ServerUser>('GET', '/me'), false);
  } catch (error) {
    // Without internet we cannot know who it is, but the login is kept for next time.
    if (error instanceof ApiProblem && error.code === 'OFFLINE') {
      showToast({ title: 'No connection', message: error.message });
    }
  }
}

async function open({ accessToken, refreshToken, user }: Session) {
  await saveTokens({ accessToken, refreshToken });
  startLogin(user, user.isNewUser);
}

/*
 * TEST STAND-IN: resetting a password. Nothing is sent or changed, and the code is always 0001. To replace with
 *   requestPasswordReset -> POST /v1/auth/password/forgot
 *   verifyResetCode      -> POST /v1/auth/otp/verify
 *   resetPassword        -> POST /v1/auth/password/reset
 */
const TEST_CODE = '0001';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Always succeeds, even for unknown accounts, so nobody can test which accounts exist. */
export async function requestPasswordReset(_identifier: string): Promise<void> {
  await wait(800);
}

export async function verifyResetCode(_identifier: string, code: string): Promise<{ resetToken?: string }> {
  await wait(800);
  return { resetToken: code === TEST_CODE ? 'test-reset-token' : undefined };
}

/** `ok` is false when the reset has expired and the person must start again. */
export async function resetPassword(_resetToken: string, _newPassword: string): Promise<{ ok: boolean }> {
  await wait(800);
  throw new ApiProblem('NOT_BUILT', 'This is not connected to the server yet, so your password has not changed.');
}
