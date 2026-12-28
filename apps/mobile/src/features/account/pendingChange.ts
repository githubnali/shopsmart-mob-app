/** `password` is only needed for a new email. It is only kept in memory, and gone when the code screen is left. */
export type Contact = { channel: 'phone'; value: string } | { channel: 'email'; value: string; password: string };

/** `id` is set when an existing recovery phone is being changed. */
export type RecoveryDraft = { id?: string; name: string; phone: string };

/** `challengeId` belongs to the code that was sent for the first one. */
export type PendingChange =
  | { type: 'account'; contacts: Contact[]; challengeId: string }
  | { type: 'recovery'; draft: RecoveryDraft; challengeId: string };

/** Remembers what is waiting for a code between a form and the "Verify number" screen. */
let pending: PendingChange | undefined;

export const getPendingChange = () => pending;

export function setPendingChange(change: PendingChange | undefined) {
  pending = change;
}
