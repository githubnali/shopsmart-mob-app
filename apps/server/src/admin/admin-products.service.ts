import { randomInt } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { CURRENCY, dollars } from '../cart/bill.js';
import { photoPath } from '../catalog/catalog.service.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { notifyAll } from '../notifications/notify.js';
import type { ProductDetails } from './admin.schema.js';
import { addHistory } from './history.js';
import { Photos } from './photos.js';

type Size = { id: string; size: string | null; sku: string; stock: number };
type Product = {
  id: string;
  slug: string;
  title: string;
  description: string;
  brand: string;
  price: number;
  originalPrice: number;
  colors: string[];
  categories: string[];
  trending: boolean;
  status: string;
  photos: string[];
  sizes: Size[];
  updatedAt: Date;
};

/** What the shop sells, with everything customers do not see: drafts, and how many there are. */
@Injectable()
export class AdminProductsService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly photos: Photos,
  ) {}

  async list() {
    const products = await readProducts(this.pool);
    const brands = await this.pool.query<{ name: string }>('SELECT name FROM brands ORDER BY name');
    const categories = await this.pool.query(
      `SELECT c.slug, c.name, parent.name AS "group" FROM categories c LEFT JOIN categories parent ON parent.id = c.parent_id
       ORDER BY coalesce(parent.sort_order, c.sort_order), parent.id NULLS FIRST, c.sort_order`,
    );
    return {
      items: products.map(({ photos, ...product }) => ({
        ...product,
        photos: photos.map((name) => ({ name, path: photoPath(name) })),
      })),
      brands: brands.rows.map((brand) => brand.name),
      categories: categories.rows,
    };
  }

  add(staffId: string, details: ProductDetails) {
    return transaction(this.pool, async (db) => {
      const id = uuid();
      const brandId = await brandFor(db, details.brand);
      await insertWithFreeName(slugify(details.title), async (slug) => {
        const { rowCount } = await db.query(
          `INSERT INTO products (id, slug, title, description, brand_id, price_minor, original_price_minor, currency)
           VALUES ($1, $2, $3, $4, $5, $6, $7, '${CURRENCY}') ON CONFLICT (slug) DO NOTHING`,
          [id, slug, details.title, details.description, brandId, details.price, details.originalPrice],
        );
        return rowCount === 1;
      });
      await this.write(db, id, details, brandId);
      await addHistory(db, staffId, details.title, details.status === 'ACTIVE' ? 'new product, for sale' : 'new product');
      return { id };
    });
  }

  change(staffId: string, id: string, details: ProductDetails) {
    return transaction(this.pool, async (db) => {
      await db.query('SELECT 1 FROM products WHERE id = $1 FOR UPDATE', [id]);
      // Nobody can buy it while we are changing it. In the same order as when placing an order.
      await db.query('SELECT 1 FROM product_variants WHERE product_id = $1 ORDER BY id FOR UPDATE', [id]);
      const [before] = await readProducts(db, id);
      if (!before) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'We cannot find this product.');
      if (before.updatedAt.toISOString() !== details.updatedAt) {
        throw new ApiError(409, 'PRODUCT_CHANGED', 'Someone else changed this product. Open it again to see the new version.');
      }
      await this.write(db, id, details, await brandFor(db, details.brand), before);
      const [after] = await readProducts(db, id);
      const changes = differences(before, after!);
      if (changes) await addHistory(db, staffId, after!.title, changes);
      await tellWishers(db, before, after!);
      return { id };
    });
  }

  private async write(db: PoolClient, id: string, details: ProductDetails, brandId: string, before?: Product) {
    await db.query(
      `UPDATE products SET title = $2, description = $3, brand_id = $4, price_minor = $5, original_price_minor = $6,
              colors = $7, status = $8, updated_at = clock_timestamp(),
              trending_rank = CASE WHEN $9 THEN coalesce(trending_rank, (SELECT coalesce(max(trending_rank), 0) + 1 FROM products)) END
       WHERE id = $1`,
      [id, details.title, details.description, brandId, details.price, details.originalPrice, details.colors, details.status, details.trending],
    );

    await db.query('DELETE FROM product_categories WHERE product_id = $1', [id]);
    const { rowCount } = await db.query(
      'INSERT INTO product_categories (product_id, category_id) SELECT $1, id FROM categories WHERE slug = ANY($2)',
      [id, details.categories],
    );
    if (rowCount !== details.categories.length) throw invalid('categories', 'This category does not exist');

    await db.query('DELETE FROM product_photos WHERE product_id = $1', [id]);
    for (const [index, name] of details.photos.entries()) {
      if (!this.photos.exists(name)) throw invalid('photos', 'This photo is not on the server. Add it again');
      await db.query('INSERT INTO product_photos (id, product_id, file_name, sort_order) VALUES ($1, $2, $3, $4)', [
        uuid(), id, name, index + 1,
      ]);
    }
    await writeSizes(db, id, details.sizes, before?.sizes ?? []);
  }
}

/** Good news for everyone who has it on their wishlist: it got cheaper, or it is back in stock. */
async function tellWishers(db: PoolClient, before: Product, after: Product) {
  if (before.status !== 'ACTIVE' || after.status !== 'ACTIVE') return;
  const inStock = (product: Product) => product.sizes.some((size) => size.stock > 0);
  const news =
    inStock(after) && !inStock(before)
      ? { title: 'Back in stock', text: `${after.title} from your wishlist is here again, for ${dollars(after.price)}.` }
      : inStock(after) && after.price < before.price
        ? { title: 'Now cheaper', text: `${after.title} from your wishlist is now ${dollars(after.price)} instead of ${dollars(before.price)}.` }
        : undefined;
  if (!news) return;
  const { rows } = await db.query<{ user_id: string }>('SELECT user_id FROM wishlist_items WHERE product_id = $1', [after.id]);
  await notifyAll(db, rows.map((row) => row.user_id), { category: 'WAITLISTED_DEALS', link: { kind: 'PRODUCT', id: after.slug }, ...news });
}

async function writeSizes(db: PoolClient, productId: string, wanted: ProductDetails['sizes'], existing: Size[]) {
  const removed = existing.filter((size) => !wanted.some(({ id }) => id === size.id));
  for (const { id, size } of removed) {
    // An order needs its size, to put the stock back when something is cancelled or returned.
    const { rowCount } = await db.query(
      'SELECT 1 FROM order_items WHERE variant_id = $1 UNION ALL SELECT 1 FROM return_requests WHERE new_variant_id = $1 LIMIT 1',
      [id],
    );
    if (rowCount) {
      throw new ApiError(409, 'SIZE_WAS_ORDERED', `${size ? `Size ${size}` : 'This product without a size'} was already ordered, so it cannot be removed. Set its stock to 0.`);
    }
    await db.query('DELETE FROM product_variants WHERE id = $1', [id]);
  }

  const { slug } = (await db.query<{ slug: string }>('SELECT slug FROM products WHERE id = $1', [productId])).rows[0]!;
  for (const [index, { id, size, stock, stockWas }] of wanted.entries()) {
    if (!id) {
      const sku = [slug, size && slugify(size)].filter(Boolean).join('-').toUpperCase();
      await insertWithFreeName(sku, async (free) => {
        const { rowCount } = await db.query(
          `INSERT INTO product_variants (id, product_id, sku, size, stock_qty, sort_order) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (sku) DO NOTHING`,
          [uuid(), productId, free, size, stock, index + 1],
        );
        return rowCount === 1;
      });
      continue;
    }
    const now = existing.find((item) => item.id === id);
    if (!now || now.size !== size) throw invalid('sizes', 'A size cannot be renamed. Add a new one instead');
    // Only touch the stock when the person changed it: customers may have bought something meanwhile.
    if (stock !== stockWas && now.stock !== stockWas) {
      throw new ApiError(409, 'STOCK_CHANGED', `The stock${size ? ` of size ${size}` : ''} changed to ${now.stock} while you were typing. Open the product again.`);
    }
    await db.query('UPDATE product_variants SET stock_qty = $2, sort_order = $3 WHERE id = $1', [
      id, stock === stockWas ? now.stock : stock, index + 1,
    ]);
  }
}

async function readProducts(db: Pool | PoolClient, id?: string): Promise<Product[]> {
  const { rows } = await db.query<Product>(
    `SELECT p.id, p.slug, p.title, p.description, b.name AS brand, p.price_minor AS price,
            p.original_price_minor AS "originalPrice", p.colors, p.trending_rank IS NOT NULL AS trending, p.status,
            p.updated_at AS "updatedAt",
            ARRAY(SELECT c.slug FROM product_categories pc JOIN categories c ON c.id = pc.category_id
                  WHERE pc.product_id = p.id ORDER BY c.slug) AS categories,
            ARRAY(SELECT file_name FROM product_photos WHERE product_id = p.id ORDER BY sort_order, id) AS photos,
            (SELECT coalesce(json_agg(json_build_object('id', v.id, 'size', v.size, 'sku', v.sku, 'stock', v.stock_qty)
                                      ORDER BY v.sort_order, v.id), '[]')
             FROM product_variants v WHERE v.product_id = p.id) AS sizes
     FROM products p JOIN brands b ON b.id = p.brand_id
     WHERE $1::uuid IS NULL OR p.id = $1 ORDER BY p.sort_order, p.created_at DESC`,
    [id],
  );
  return rows;
}

async function brandFor(db: PoolClient, name: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>('SELECT id FROM brands WHERE lower(name) = lower($1) LIMIT 1', [name]);
  if (rows[0]) return rows[0].id;
  const id = uuid();
  await insertWithFreeName(slugify(name), async (slug) => {
    const { rowCount } = await db.query(
      'INSERT INTO brands (id, slug, name) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING',
      [id, slug, name],
    );
    return rowCount === 1;
  });
  return id;
}

/** "Fashion Café, new!" becomes "fashion-cafe-new". */
const slugify = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '') || 'item'; // for example a name in another alphabet

/** Tries the plain name first, and adds a number when it is taken. */
async function insertWithFreeName(name: string, insert: (name: string) => Promise<boolean>) {
  if (await insert(name)) return;
  for (let attempt = 0; attempt < 5; attempt++) if (await insert(`${name}-${randomInt(1000, 1_000_000)}`)) return;
  throw new Error(`No free name was found for ${name}`);
}

const invalid = (field: string, message: string) =>
  new ApiError(400, 'VALIDATION_FAILED', 'Please check the details you entered.', { fields: [{ field, message }] });

/** What changed, in words, for the history. */
function differences(before: Product, after: Product): string {
  const changes: string[] = [];
  const compare = (name: string, was: string, is: string) => was !== is && changes.push(`${name} ${was || 'none'} → ${is || 'none'}`);
  compare('title', before.title, after.title);
  compare('brand', before.brand, after.brand);
  compare('price', dollars(before.price), dollars(after.price));
  compare('old price', dollars(before.originalPrice), dollars(after.originalPrice));
  compare('status', before.status.toLowerCase(), after.status.toLowerCase());
  compare('trending', before.trending ? 'yes' : 'no', after.trending ? 'yes' : 'no');
  compare('colours', before.colors.join(', '), after.colors.join(', '));
  compare('categories', before.categories.join(', '), after.categories.join(', '));
  if (before.description !== after.description) changes.push('new description');
  if (before.photos.join() !== after.photos.join()) changes.push('new photos');
  for (const { id, size, stock } of after.sizes) {
    const was = before.sizes.find((item) => item.id === id);
    const name = size ? `stock ${size}` : 'stock';
    if (!was) changes.push(`${name} new, ${stock}`);
    else compare(name, String(was.stock), String(stock));
  }
  for (const { id, size } of before.sizes) {
    if (!after.sizes.some((item) => item.id === id)) changes.push(`removed size ${size ?? 'none'}`);
  }
  return changes.join('; ');
}
