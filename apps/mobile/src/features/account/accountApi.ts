/**
 * TEST STAND-IN for the server. Nothing is sent or saved outside this app's memory.
 * When the backend exists, replace the bodies with real calls and keep the names:
 *   saveName            -> PATCH /v1/me
 *   requestCode         -> PATCH /v1/me (email or phone), or POST/PATCH /v1/me/recovery-phones
 *   confirmContact      -> POST /v1/auth/otp/verify
 *   confirmRecoveryPhone -> POST /v1/auth/otp/verify
 *   renameRecoveryPhone -> PATCH /v1/me/recovery-phones/{id}
 *   deleteRecoveryPhone -> DELETE /v1/me/recovery-phones/{id}
 *   saveNotification    -> PUT /v1/me/notification-preferences
 *   deleteAccount       -> DELETE /v1/me, and delete the saved login tokens
 */
import type { Contact, RecoveryDraft } from '@/features/account/pendingChange';
import { logIn, verifyCode } from '@/features/auth/authApi';
import { getUser, type NotificationCategory, removeUser, updateUser } from '@/features/auth/session';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const MAX_RECOVERY_PHONES = 3;

export async function saveName(fullName: string): Promise<void> {
  await wait(500);
  updateUser({ fullName });
}

/** Sends a code to a phone number or email, to prove the person can use it. */
export async function requestCode(_contact: Contact): Promise<void> {
  await wait(500);
}

/** Checks the code and, if it is right, saves the new phone number or email. */
export async function confirmContact(contact: Contact, code: string): Promise<{ ok: boolean }> {
  const { ok } = await verifyCode(contact.value, code);
  if (ok) updateUser({ [contact.channel]: contact.value });
  return { ok };
}

/** Checks the code and, if it is right, adds the recovery phone or saves its changes. */
export async function confirmRecoveryPhone(draft: RecoveryDraft, code: string): Promise<{ ok: boolean }> {
  const { ok } = await verifyCode(draft.phone, code);
  if (ok) {
    const phones = getUser().recoveryPhones;
    updateUser({
      recoveryPhones: draft.id
        ? phones.map((p) => (p.id === draft.id ? { ...p, name: draft.name, phone: draft.phone } : p))
        : [...phones, { id: String(Date.now()), name: draft.name, phone: draft.phone }],
    });
  }
  return { ok };
}

/** Changing only the name needs no code. */
export async function renameRecoveryPhone(id: string, name: string): Promise<void> {
  await wait(500);
  updateUser({ recoveryPhones: getUser().recoveryPhones.map((p) => (p.id === id ? { ...p, name } : p)) });
}

export async function deleteRecoveryPhone(id: string): Promise<void> {
  await wait(500);
  updateUser({ recoveryPhones: getUser().recoveryPhones.filter((p) => p.id !== id) });
}

export async function saveNotification(category: NotificationCategory, on: boolean): Promise<void> {
  await wait(300);
  updateUser({ notifications: { ...getUser().notifications, [category]: on } });
}

/** Deletes the account if the password is right. The server erases personal details within 30 days. */
export async function deleteAccount(password: string, _reason?: string): Promise<{ ok: boolean }> {
  const { ok } = await logIn(getUser().email, password);
  if (ok) removeUser();
  return { ok };
}
