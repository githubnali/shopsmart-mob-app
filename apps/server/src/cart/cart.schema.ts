import { z } from 'zod';

export const MAX_QUANTITY = 10;

const quantity = z
  .int('Choose a whole number')
  .min(1, 'Choose at least 1')
  .max(MAX_QUANTITY, `You can buy at most ${MAX_QUANTITY} of one item`);

/** One size of one product. */
export const variantIdSchema = z.uuid('This is not a product');

export const addSchema = z.object({ variantId: variantIdSchema, quantity: quantity.default(1) });
export type AddItem = z.infer<typeof addSchema>;

export const quantitySchema = z.object({ quantity });
export type ChangeQuantity = z.infer<typeof quantitySchema>;

export const couponSchema = z.object({
  code: z.string('Enter a code').trim().toUpperCase().min(1, 'Enter a code').max(20, 'This code is too long'),
});
export type UseCoupon = z.infer<typeof couponSchema>;
