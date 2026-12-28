const CODE = '+91';

/** The server keeps numbers with the country code. The app shows only Indian ones, without it. */
export const toServerPhone = (digits: string) => CODE + digits;
export const fromServerPhone = (phone: string) => phone.replace(CODE, '');

/** Keeps up to ten digits, and drops a pasted +91 or leading 0. */
export function cleanPhone(text: string) {
  let digits = text.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** 9876543210 -> 987 654 3210 */
export const formatPhone = (digits: string) =>
  [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(' ');
