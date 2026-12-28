import { call, forgetTokens } from '@/api/client';
import type { Contact, RecoveryDraft } from '@/features/account/pendingChange';
import { getLoginNumber, getUser, type NotificationCategory, type ServerUser, setProfile, updateUser } from '@/features/auth/session';
import { toServerPhone } from '@/utils/phone';

/** Changing your own details, on the server. Every answer has the whole profile, so the screens always show what was saved. */

export const MAX_RECOVERY_PHONES = 3;

async function change(method: string, path: string, body?: object) {
  const login = getLoginNumber();
  const profile = await call<ServerUser>(method, path, body);
  if (login === getLoginNumber()) setProfile(profile); // not when someone else logged in meanwhile
}

/** Reads the profile again, because it can be changed on another phone. Without internet the old one stays. */
export const refreshProfile = () => change('GET', '/me').catch(() => {});

export const saveName = (fullName: string) => change('PATCH', '/me', { fullName });

type SentCode = { challengeId: string };

/** Sends a code to a new phone number or email, to prove the person can use it. Gives the id that belongs to the code. */
export async function requestCode(contact: Contact): Promise<string> {
  const { challengeId } =
    contact.channel === 'phone'
      ? await call<SentCode>('POST', '/me/phone', { phone: toServerPhone(contact.value) })
      : await call<SentCode>('POST', '/me/email', { email: contact.value, password: contact.password });
  return challengeId;
}

export async function requestRecoveryCode({ id, name, phone }: RecoveryDraft): Promise<string> {
  return (await call<SentCode>('POST', '/me/recovery-phones', { id, name, phone: toServerPhone(phone) })).challengeId;
}

/** Checks the code and, if it is right, saves what it was for. */
export const confirmCode = (challengeId: string, code: string) => change('POST', '/me/confirm', { challengeId, code });

/** Changing only the name needs no code. */
export const renameRecoveryPhone = (id: string, name: string) => change('PATCH', `/me/recovery-phones/${id}`, { name });

export const deleteRecoveryPhone = (id: string) => change('DELETE', `/me/recovery-phones/${id}`);

/** TEST STAND-IN: only remembered until the app reloads. Later: PUT /v1/me/notification-preferences. */
export async function saveNotification(category: NotificationCategory, on: boolean): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  updateUser({ notifications: { ...getUser().notifications, [category]: on } });
}

export const leaveReasons = [
  { code: 'NOT_USING', label: 'I no longer use Shopsmart' },
  { code: 'OTHER_ACCOUNT', label: 'I have another account' },
  { code: 'PRIVACY', label: 'I am worried about my privacy' },
  { code: 'OTHER', label: 'Another reason' },
];

/** Really deletes the account on the server, if the password is right. */
export async function deleteAccount(password: string, reason?: string): Promise<void> {
  await call('DELETE', '/me', { password, reason });
  await forgetTokens();
}
