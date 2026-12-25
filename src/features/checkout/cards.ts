import { createStore } from '@/utils/store';

/**
 * TEST STAND-IN for saved cards. Nothing is sent anywhere.
 *
 * SECURITY: the full card number and CVV must never be stored, logged or sent to Shopsmart's server.
 * When payments are real, the payment company's own card form replaces the fields on "Add card" and
 * gives back a token. Only what is in `SavedCard` below is kept.
 */
export type SavedCard = { id: string; brand: CardBrand; last4: string; expiry: string; label: string };
export type CardBrand = 'Visa' | 'Mastercard' | 'American Express' | 'Card';

const store = createStore<SavedCard[]>(
  [{ id: 'c1', brand: 'Visa', last4: '3532', expiry: '02/29', label: 'Personal' }],
  [],
);

export const useCards = () => store.useValue();
export const getCards = () => store.get();

export async function saveCard(card: Omit<SavedCard, 'id'>): Promise<SavedCard> {
  await new Promise((resolve) => setTimeout(resolve, 800));
  const saved = { ...card, id: `c${Date.now()}` };
  store.set([saved, ...store.get()]);
  return saved;
}

export const removeCard = (id: string) => store.set(store.get().filter((card) => card.id !== id));

const digitsOf = (text: string) => text.replace(/\D/g, '');

export function getBrand(number: string): CardBrand {
  const digits = digitsOf(number);
  if (digits.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'American Express';
  return 'Card';
}

const isAmex = (number: string) => getBrand(number) === 'American Express';
export const cvvLength = (number: string) => (isAmex(number) ? 4 : 3);

/** Puts a space after every 4 digits while typing. */
export const formatCardNumber = (text: string) =>
  digitsOf(text)
    .slice(0, isAmex(text) ? 15 : 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** Turns "229" or "0229" into "02/29" while typing. */
export function formatExpiry(text: string) {
  let digits = digitsOf(text);
  if (/^[2-9]/.test(digits)) digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** The checks return a message when something is wrong, otherwise undefined. */
export function checkCardNumber(number: string) {
  const digits = digitsOf(number);
  if (digits.length < (isAmex(number) ? 15 : 16)) return 'Enter all the digits of your card number';
  // Every real card number passes this sum (the "Luhn" check), so it catches typing mistakes.
  const sum = [...digits].reverse().reduce((total, char, index) => {
    const n = Number(char) * (index % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return sum % 10 === 0 ? undefined : 'This card number is not right. Please check it.';
}

export function checkExpiry(expiry: string) {
  const [month, year] = expiry.split('/').map(Number);
  if (expiry.length < 5 || month < 1 || month > 12) return 'Enter it as MM/YY';
  const firstDayAfter = new Date(2000 + year, month, 1);
  return firstDayAfter > new Date() ? undefined : 'This card has expired';
}

export const checkCvv = (cvv: string, number: string) =>
  cvv.length === cvvLength(number) ? undefined : `Enter ${cvvLength(number)} digits`;
