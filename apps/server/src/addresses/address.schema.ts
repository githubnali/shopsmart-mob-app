import { z } from 'zod';

/** The rules for an address, the same as in the app: apps/mobile/src/app/checkout/add-address.tsx. */

/** Invisible characters, such as line breaks. They could mess up a parcel label. */
const hidden = /\p{Cc}/u;

const text = (message: string, max: number, min = 1) =>
  z
    .string(message)
    .trim()
    .min(min, message)
    .max(max, `Use at most ${max} characters`)
    .refine((value) => !hidden.test(value), message);

export const addressSchema = z.object({
  label: text('Choose a name for this address', 30),
  recipient: text('Enter the full name', 60, 2),
  phone: z.string('Enter a valid mobile number').regex(/^\+91[6-9]\d{9}$/, 'Enter a valid mobile number'),
  street: text('Enter the house number and street', 120),
  city: text('Enter the city', 60),
  state: text('Enter the state', 60),
  postalCode: z
    .string('Enter a valid postal code')
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9 -]{1,8}[A-Z0-9]$/, 'Enter a valid postal code'),
  country: text('Enter the country', 60),
});
export type AddressDetails = z.infer<typeof addressSchema>;

export const addressIdSchema = z.uuid('This is not an address');
