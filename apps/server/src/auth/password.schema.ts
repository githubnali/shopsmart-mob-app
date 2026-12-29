import { z } from 'zod';

import { identifierRule } from './login.schema.js';
import { passwordRule } from './signup.schema.js';

export const forgotSchema = z.object({ identifier: identifierRule });
export type Forgot = z.infer<typeof forgotSchema>;

/** The app asks for the new password twice. Here once is enough. */
export const resetSchema = z.object({ resetToken: z.string().min(1).max(1000), newPassword: passwordRule });
export type Reset = z.infer<typeof resetSchema>;
