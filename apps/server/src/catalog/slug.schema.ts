import { z } from 'zod';

/** The name of a product in an address, such as "classic-blue-shirt". */
export const slugSchema = z.string().max(100).regex(/^[a-z0-9-]+$/, 'This is not a product');
