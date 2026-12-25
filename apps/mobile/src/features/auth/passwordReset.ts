/**
 * Remembers the reset in progress between the "Check email" and "Reset your password" screens.
 * Kept in memory only: the token lets someone change a password, so it must never go in a link.
 */
let resetToken: string | undefined;

export const getResetToken = () => resetToken;

export function setResetToken(token: string | undefined) {
  resetToken = token;
}
