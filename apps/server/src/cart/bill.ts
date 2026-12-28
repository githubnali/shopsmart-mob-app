/** Works out what a cart costs. Only here, never in the app: an app on someone's phone can be changed. */

/** All amounts are whole cents. */
export const CURRENCY = 'USD';

/** MADE UP, like the tax: decide the real ones before launch. */
const SHIPPING = 1500;
const TAX_PERCENT = 8;

type Coupon = {
  code: string;
  title: string;
  /** The items must cost at least this much. */
  minimum: number;
  firstOrderOnly?: boolean;
  saves: (itemTotal: number) => number;
};

/** FIRSTPURCHASE is in the design. The others are made up. */
const coupons: Coupon[] = [
  { code: 'FIRSTPURCHASE', title: '$5 off your first order', minimum: 0, firstOrderOnly: true, saves: () => 500 },
  {
    code: 'STYLE10',
    title: '10% off when you spend $100 or more, up to $20',
    minimum: 10_000,
    saves: (itemTotal) => Math.min(2000, Math.round(itemTotal / 10)),
  },
  { code: 'FREESHIP', title: 'Free shipping when you spend $150 or more', minimum: 15_000, saves: () => SHIPPING },
];

/** A coupon with what it does for this cart. `reason` says why it cannot be used now. */
export type Offer = { code: string; title: string; saves: number; reason?: string };

/** The choice of someone who wants no offer. */
export const NO_COUPON = 'NONE';

/** 2450 is "$24.50". */
export const dollars = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

export function makeBill(itemTotal: number, choice: string | null, hasOrdered: boolean) {
  const shipping = itemTotal > 0 ? SHIPPING : 0;
  const offers = coupons.map(({ code, title, minimum, firstOrderOnly, saves }): Offer => {
    const missing = minimum - itemTotal;
    return {
      code,
      title,
      saves: Math.min(saves(itemTotal), itemTotal + shipping), // never below zero
      reason:
        firstOrderOnly && hasOrdered
          ? 'Only for your first order'
          : itemTotal === 0
            ? 'Add something to your cart first'
            : missing > 0
              ? `Add ${dollars(missing)} more to use this offer`
              : undefined,
    };
  });

  const usable = offers.filter((offer) => !offer.reason).sort((a, b) => b.saves - a.saves);
  // A chosen coupon that no longer fits the cart is replaced by the best one that does.
  const coupon = choice === NO_COUPON ? undefined : (usable.find((offer) => offer.code === choice) ?? usable[0]);
  const discount = coupon?.saves ?? 0;
  const tax = Math.round((itemTotal * TAX_PERCENT) / 100);

  return { offers, coupon, itemTotal, shipping, discount, tax, total: itemTotal + shipping - discount + tax };
}
