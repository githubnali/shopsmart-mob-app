/** A phone number or email that must be confirmed with a code. */
export type Contact = { channel: 'phone' | 'email'; value: string };

/** `id` is set when an existing recovery phone is being changed. */
export type RecoveryDraft = { id?: string; name: string; phone: string };

export type PendingChange =
  | { type: 'account'; contacts: Contact[] }
  | { type: 'recovery'; draft: RecoveryDraft };

/** Remembers what is waiting for a code between a form and the "Verify number" screen. */
let pending: PendingChange | undefined;

export const getPendingChange = () => pending;

export function setPendingChange(change: PendingChange | undefined) {
  pending = change;
}
