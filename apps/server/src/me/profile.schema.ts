import { z } from 'zod';

import { emailRule, fullNameRule } from '../auth/signup.schema.js';

/** The rules for the Account screens, the same as in the app: apps/mobile/src/features/auth/validation.ts. */
const phone = z.string('Enter a valid 10-digit mobile number').regex(/^\+91[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const whose = 'Enter whose number this is';
const name = z
  .string(whose)
  .trim()
  .min(1, whose)
  .max(60, 'Use at most 60 characters')
  .refine((value) => !/\p{Cc}/u.test(value), whose);

export const nameSchema = z.object({ fullName: fullNameRule });
export const phoneSchema = z.object({ phone });
export const emailSchema = z.object({
  email: emailRule,
  password: z.string('Enter your password').min(1, 'Enter your password').max(128, 'Use at most 128 characters'),
});
export type NewEmail = z.infer<typeof emailSchema>;

/** `id` is the recovery phone to change. Without it, a new one is added. */
export const recoverySchema = z.object({ id: z.uuid('This is not a recovery phone').optional(), name, phone });
export type RecoveryDetails = z.infer<typeof recoverySchema>;
export const recoveryNameSchema = z.object({ name });
export const recoveryIdSchema = z.uuid('This is not a recovery phone');

export const confirmSchema = z.object({
  challengeId: z.uuid('Please start again'),
  code: z.string('Enter the 4-digit code').regex(/^\d{4}$/, 'Enter the 4-digit code'),
});
export type Confirm = z.infer<typeof confirmSchema>;
