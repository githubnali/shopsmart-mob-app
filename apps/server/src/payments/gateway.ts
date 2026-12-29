export type Card = { id: string; brand: string; last4: string; /** "02/29" */ expiry: string };
export type Person = { name: string; email: string; phone: string | null };
export type PageDetails = {
  companyOrderId: string;
  amount: number;
  currency: string;
  customerId: string | undefined;
  person: Person;
  /** Only scripts with this word may run on the page. */
  nonce: string;
};

/** A payment company. All amounts are in cents. */
export abstract class Gateway {
  /** Which account of ours, because names from one account mean nothing in another. */
  abstract readonly account: string;
  /** Prepares a payment. `reference` is our own name for it. Gives back the company's name for it. */
  abstract createOrder(order: { reference: string; amount: number; currency: string }): Promise<string>;
  /** Needed to save cards. */
  abstract createCustomer(person: Person): Promise<string>;
  /** The inside of the payment page, in HTML. */
  abstract page(details: PageDetails): string;
  /** Asks the company whether the money is really there. Gives back the name of the payment. */
  abstract findPaid(order: { companyOrderId: string; amount: number; currency: string }): Promise<string | undefined>;
  /** Trying again with the same `reference` never gives the money back twice. */
  abstract refund(refund: { paymentId: string; reference: string; amount: number }): Promise<string>;
  abstract cards(customerId: string): Promise<Card[]>;
  abstract removeCard(customerId: string, cardId: string): Promise<void>;
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
