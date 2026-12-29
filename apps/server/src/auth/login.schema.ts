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

/** A phone number as people type it becomes "+919876543210", the way we keep it. */
export const identifierRule = line(254).transform((text) => {
  const digits = text.replace(/[\s()-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : text;
});

/** The password rules are not checked here. The only question is whether it is the right one. */
export const loginSchema = z.object({
  identifier: identifierRule, // an email or a phone number
  password: z.string().min(1).max(128),
  device: deviceSchema,
});
export type LoginDetails = z.infer<typeof loginSchema>;

const token = z.string().min(1).max(200);
export const googleStartSchema = z.object({ returnTo: z.string().max(300) });
export const googleFinishSchema = z.object({ secret: token, code: token, device: deviceSchema });
export type GoogleFinish = z.infer<typeof googleFinishSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(1).max(1000) });
export type Refresh = z.infer<typeof refreshSchema>;
