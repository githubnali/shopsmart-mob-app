import { ApiProblem, call, callPublic, forgetTokens, messageOf, onLoginEnded, readTokens, saveTokens } from '@/api/client';
import { showToast } from '@/components/Toast';
import { toServerPhone } from '@/utils/phone';

import { leaveApp } from './enterApp';
import { isLoggedIn, type ServerUser, startLogin } from './session';

/** Signing up, logging in, logging out and forgotten passwords, on the server. */

export type SignUpDetails = {
  fullName: string;
  email: string;
  password: string;
  /** From confirming a phone number first. */
  phoneToken?: string;
};

/** The server is waiting for the code it sent. The id goes back together with the code. */
type SentCode = { challengeId: string };
export type Session = { accessToken: string; refreshToken: string; user: ServerUser };

/** The sign-up screen lets nobody through without agreeing to the terms. */
export const signUp = (details: SignUpDetails) =>
  callPublic<SentCode>('/auth/signup', { ...details, termsAccepted: true });

export const resendCode = (challengeId: string) => callPublic<SentCode>('/auth/otp/resend', { challengeId });

/** To log in, or to sign up with this number. The answer is the same for both. */
export const sendPhoneCode = (phone: string) => callPublic<SentCode>('/auth/phone', { phone: toServerPhone(phone) });

/**
 * Checks the code. When it is right, the person is logged in. Only for a phone number without an account it gives a
 * token instead, to sign up with.
 */
export async function verifyCode(challengeId: string, code: string): Promise<{ phoneToken?: string }> {
  const answer = await callPublic<Session | { phoneToken: string }>('/auth/otp/verify', { challengeId, code });
  if ('phoneToken' in answer) return answer;
  await openSession(answer);
  return {};
}

export async function logIn(identifier: string, password: string) {
  await openSession(await callPublic<Session>('/auth/login', { identifier, password }));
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
    startLogin(await call<ServerUser>('GET', '/me'));
  } catch (error) {
    // Without internet we cannot know who it is, but the login is kept for next time.
    if (error instanceof ApiProblem && error.code === 'OFFLINE') {
      showToast({ title: 'No connection', message: error.message });
    }
  }
}

export async function openSession({ accessToken, refreshToken, user }: Session) {
  await saveTokens({ accessToken, refreshToken });
  startLogin(user);
}

/** Always succeeds, even for unknown accounts, so nobody can test which accounts exist. */
export const requestPasswordReset = (identifier: string) => callPublic<SentCode>('/auth/password/forgot', { identifier });

export const verifyResetCode = (challengeId: string, code: string) =>
  callPublic<{ resetToken: string }>('/auth/otp/verify', { challengeId, code });

/** Changes the password. The server also logs the person out everywhere, so this phone forgets its login too. */
export async function resetPassword(resetToken: string, newPassword: string) {
  await callPublic('/auth/password/reset', { resetToken, newPassword });
  await forgetTokens();
}

/** What to show when a code is refused, with how many tries are left. */
export function codeMessage(problem: unknown) {
  const left = problem instanceof ApiProblem && problem.code === 'OTP_INVALID' && problem.details.attemptsRemaining;
  if (typeof left !== 'number') return messageOf(problem);
  if (left === 0) return 'That code is not correct. Please ask for a new code.';
  return `That code is not correct. You have ${left} ${left === 1 ? 'try' : 'tries'} left.`;
}
