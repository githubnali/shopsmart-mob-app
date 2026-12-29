import { z } from 'zod';

import { CURRENCY } from '../cart/bill.js';

export const placeOrderSchema = z.object({
  /** Made up by the app for each order. Sending it again gives the same order instead of a second one. */
  orderKey: z.uuid('This is not an order key'),
  addressId: z.uuid('Choose a delivery address'),
  /** Paying online starts at /v1/payments instead. */
  paymentMethod: z.literal('COD', 'Only cash on delivery is possible here'),
  /** What the person saw. When it is no longer right, they are asked again. */
  expectedTotal: z.object({ amount: z.int().min(0), currency: z.literal(CURRENCY) }),
});
export type PlaceOrder = z.infer<typeof placeOrderSchema>;

export const startPaymentSchema = placeOrderSchema.omit({ paymentMethod: true });
export type StartPayment = z.infer<typeof startPaymentSchema>;

export const cancelSchema = z.object({
  reason: z.enum(['CHANGED_MIND', 'BETTER_PRICE', 'TOO_SLOW', 'MISTAKE'], 'Choose a reason'),
});
export type CancelItem = z.infer<typeof cancelSchema>;

export const returnSchema = z.object({
  reason: z.enum(['DOES_NOT_FIT', 'NOT_AS_DESCRIBED', 'FAULTY', 'CHANGED_MIND'], 'Choose a reason'),
});
export type AskReturn = z.infer<typeof returnSchema>;

export const exchangeSchema = z.object({ variantId: z.uuid('Choose the new size') });
export type AskExchange = z.infer<typeof exchangeSchema>;

export const itemIdSchema = z.uuid('This is not an ordered item');
