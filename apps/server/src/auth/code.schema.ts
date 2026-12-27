import { z } from 'zod';

import { deviceSchema } from './login.schema.js';

const challengeId = z.uuid('Please sign up again');

export const verifySchema = z.object({
  challengeId,
  code: z.string('Enter the 4-digit code').regex(/^\d{4}$/, 'Enter the 4-digit code'),
  device: deviceSchema,
});
export type Verify = z.infer<typeof verifySchema>;

export const resendSchema = z.object({ challengeId });
export type Resend = z.infer<typeof resendSchema>;
