/**
 * TEST STAND-IN for the server. Nothing is sent, saved or emailed.
 * When the backend exists, replace the bodies with real calls and keep the names:
 *   signUp     -> POST /v1/auth/signup
 *   logIn      -> POST /v1/auth/login
 *   verifyCode -> POST /v1/auth/otp/verify
 *   resendCode -> POST /v1/auth/otp/resend
 *   requestPasswordReset -> POST /v1/auth/password/forgot
 *   verifyResetCode      -> POST /v1/auth/otp/verify
 *   resetPassword        -> POST /v1/auth/password/reset
 *   signOut    -> POST /v1/auth/logout, and delete the saved login tokens
 */
import { startNewUser } from './session';

const TEST_CODE = '0001';
const TEST_RESET_TOKEN = 'test-reset-token';
let testPassword = 'Password1'; // works with any email or phone; "Reset password" changes it until the app reloads

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type SignUpDetails = { fullName: string; email: string; password: string };

export async function signUp(details: SignUpDetails): Promise<void> {
  await wait(800);
  startNewUser(details.fullName, details.email);
}

export async function logIn(_identifier: string, password: string): Promise<{ ok: boolean }> {
  await wait(800);
  return { ok: password === testPassword };
}

export async function verifyCode(_email: string, code: string): Promise<{ ok: boolean }> {
  await wait(1500);
  return { ok: code === TEST_CODE };
}

export async function resendCode(_email: string): Promise<void> {
  await wait(500);
}

/** Always succeeds, even for unknown accounts, so nobody can test which accounts exist. */
export async function requestPasswordReset(_identifier: string): Promise<void> {
  await wait(800);
}

export async function verifyResetCode(_identifier: string, code: string): Promise<{ resetToken?: string }> {
  await wait(800);
  return { resetToken: code === TEST_CODE ? TEST_RESET_TOKEN : undefined };
}

/** `ok` is false when the reset has expired and the person must start again. */
export async function resetPassword(resetToken: string, newPassword: string): Promise<{ ok: boolean }> {
  await wait(800);
  if (resetToken !== TEST_RESET_TOKEN) return { ok: false };
  testPassword = newPassword;
  return { ok: true };
}

export async function signOut(): Promise<void> {
  await wait(500);
}
