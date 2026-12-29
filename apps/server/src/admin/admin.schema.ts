import { z } from 'zod';

import { line } from '../auth/login.schema.js';
import { slugSchema } from '../catalog/slug.schema.js';

const COLORS = ['pink', 'purple', 'yellow', 'grey', 'blue', 'black', 'white', 'red', 'green', 'brown'] as const;

export const orderNumberSchema = z.string().regex(/^SS-\d{4}-\d{7}$/, 'This is not an order number');
export const requestNumberSchema = z.string().regex(/^SR-\d{4}-\d{7}$/, 'This is not a request number');
export const productIdSchema = z.uuid('This is not a product');

export const orderStepSchema = z.object({ step: z.enum(['ready', 'out', 'delivered']) });
export const requestStepSchema = z.object({ step: z.enum(['pickup', 'received', 'refunded', 'sent', 'delivered']) });
export const rejectSchema = z.object({ reason: text('the reason', 200) });

export const reviewIdSchema = z.uuid('This is not a review');

/** Never ACCOUNT_ALERTS or SHIPMENTS: customers must be able to trust that those come from the server itself. */
export const messageSchema = z.object({
  category: z.enum(['SHOPPING', 'RECOMMENDATIONS', 'COMMUNITY'], 'Choose the kind of message'),
  title: text('the title', 60),
  text: text('the message', 200),
  /** The page that opens when it is tapped. */
  link: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('OFFERS') }),
      z.object({ kind: z.literal('PRODUCT'), id: slugSchema }),
      z.object({ kind: z.literal('CATEGORY'), id: slugSchema }),
    ])
    .nullable(),
});
export type Message = z.infer<typeof messageSchema>;

export const listSchema = z.object({
  show: z.enum(['todo', 'finished']).default('todo'),
  /** Part of a number, a name or a phone number. Looks in everything, whatever `show` says. */
  search: line(100).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type List = z.infer<typeof listSchema>;

/** One line of text, with an error that says which field it is about. */
function text(name: string, max: number) {
  return z
    .string(`Fill in ${name}`)
    .trim()
    .min(1, `Fill in ${name}`)
    .max(max, `Use at most ${max} characters for ${name}`)
    .refine((value) => !/\p{Cc}/u.test(value), `Use one line for ${name}`);
}
const count = (max: number, message: string) => z.int(message).min(0, message).max(max, message);
const cents = z.int('Fill in the price').min(1, 'The price must be more than 0').max(100_000_000, 'This price is too high');
const unique = (items: unknown[]) => new Set(items).size === items.length;

const sizeSchema = z.object({
  /** Empty for a new size. */
  id: z.uuid().optional(),
  /** Empty for things without sizes, such as a bag. */
  size: text('the size', 20).nullable(),
  stock: count(1_000_000, 'The stock must be a whole number, 0 or more'),
  /** What the page showed before the change, so that something sold meanwhile is not forgotten. */
  stockWas: z.int().optional(),
});

/** Everything about a product. The page always sends all of it, for a new one and for a change. */
export const productSchema = z
  .object({
    title: text('the title', 120),
    description: z
      .string('Fill in the description')
      .transform((value) => value.replace(/\r\n?/g, '\n').trim())
      .refine((value) => value.length >= 1, 'Fill in the description')
      .refine((value) => value.length <= 4000, 'Use at most 4000 characters for the description')
      .refine((value) => !/[^\P{Cc}\n]/u.test(value), 'The description has invisible characters. Type it again'),
    brand: text('the brand', 60),
    price: cents,
    /** Before the discount. The same as the price when there is none. */
    originalPrice: cents,
    colors: z.array(z.enum(COLORS)).refine(unique),
    categories: z.array(z.string().max(100)).max(30).refine(unique),
    trending: z.boolean(),
    status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']),
    photos: z.array(z.string().regex(/^[\w-]+\.jpg$/)).max(8, 'Use at most 8 photos').refine(unique, 'A photo is there twice'),
    sizes: z.array(sizeSchema).min(1, 'Add at least one size').max(30, 'Use at most 30 sizes'),
    /** For a change: which version the page was showing. */
    updatedAt: z.iso.datetime().optional(),
  })
  .superRefine((product, context) => {
    const problem = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
    if (product.originalPrice < product.price) problem('originalPrice', 'The old price must be higher than the price');
    if (product.sizes.length > 1 && product.sizes.some(({ size }) => size === null)) problem('sizes', 'Fill in every size');
    if (!unique(product.sizes.map(({ size }) => size?.toLowerCase()))) problem('sizes', 'A size is there twice');
    if (product.status !== 'ACTIVE') return;
    // The app cannot show it properly without these.
    if (!product.photos.length) problem('photos', 'Add a photo before you put it for sale');
    if (!product.categories.length) problem('categories', 'Choose a category before you put it for sale');
  });
export type ProductDetails = z.infer<typeof productSchema>;
