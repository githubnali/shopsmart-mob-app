import { z } from 'zod';

/**
 * The rules for signing up (PRD FR-2), the same as in the app: apps/mobile/src/features/auth/validation.ts.
 * The server checks again, because anyone can send it requests without using the app.
 */
const NAME = 'Enter your full name';
const EMAIL = 'Enter a valid email, like name@email.com';
const PASSWORD = 'Use at least 8 characters, with a letter and a number';

/** Invisible characters, such as line breaks. */
const hidden = /\p{Cc}/u;

/** Also used for choosing a new password. */
export const passwordRule = z
  .string(PASSWORD)
  .max(128, 'Use at most 128 characters')
  .refine((password) => password.length >= 8 && /[a-z]/i.test(password) && /\d/.test(password), PASSWORD);

/** These two are also used for changing your details. */
export const fullNameRule = z
  .string(NAME)
  .trim()
  .min(2, NAME)
  .max(60, NAME)
  .refine((name) => !hidden.test(name), NAME);

export const emailRule = z
  .string(EMAIL)
  .trim()
  .max(254, EMAIL)
  .refine((email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && !hidden.test(email), EMAIL);

/** An Indian mobile number. */
const PHONE = 'Enter a valid 10-digit mobile number';
export const phoneRule = z.string(PHONE).regex(/^\+91[6-9]\d{9}$/, PHONE);
export const phoneSchema = z.object({ phone: phoneRule });

export const signUpSchema = z.object({
  fullName: fullNameRule,
  email: emailRule,
  password: passwordRule,
  termsAccepted: z.literal(true, 'Please agree to the user agreement and privacy policy'),
  /** From confirming a phone number first, see phone-login.service.ts. */
  phoneToken: z.string().min(1).max(200).optional(),
});

export type SignUp = z.infer<typeof signUpSchema>;
