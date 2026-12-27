import { z } from 'zod';

/** No invisible characters, such as line breaks. The database cannot store some of them. */
export const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/\p{Cc}/u.test(text));

/** The phone someone logs in on, to show later in a list like "Where you are logged in". */
export const deviceSchema = z.object({ id: line(100), name: line(100) }).optional();
export type Device = z.infer<typeof deviceSchema>;

/** The password rules are not checked here. The only question is whether it is the right one. */
export const loginSchema = z.object({
  identifier: line(254), // an email; phone numbers come with the phone login feature
  password: z.string().min(1).max(128),
  device: deviceSchema,
});
export type LoginDetails = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(1).max(1000) });
export type Refresh = z.infer<typeof refreshSchema>;
