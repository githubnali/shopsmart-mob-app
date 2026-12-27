import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { loadEnvFile, readConfig } from '../config.js';
import { transaction } from '../database/transaction.js';
import { type SampleCategory, sampleCategories, type SampleProduct, sampleProducts } from './sample-products.js';

/**
 * Puts the made-up products in the database. Returns how many were new.
 * Safe to run again: what is already there stays as it is, with any price or stock you changed.
 */
export const addSamples = (pool: Pool) =>
  transaction(pool, async (db) => {
    await addCategories(db, sampleCategories);
    let added = 0;
    for (const [index, product] of sampleProducts.entries()) {
      if (await addProduct(db, product, index + 1)) added++;
    }
    return added;
  });

async function addCategories(db: PoolClient, categories: SampleCategory[], parentSlug?: string) {
  for (const [index, { slug, name, title, items = [] }] of categories.entries()) {
    await db.query(
      `INSERT INTO categories (id, parent_id, slug, name, title, sort_order)
       VALUES ($1, (SELECT id FROM categories WHERE slug = $2), $3, $4, $5, $6)
       ON CONFLICT (slug) DO NOTHING`,
      [uuid(), parentSlug, slug, name, title, index + 1],
    );
    await addCategories(db, items, slug);
  }
}

async function addProduct(db: PoolClient, product: SampleProduct, place: number) {
  const brandSlug = product.brand.toLowerCase().replace(/\s+/g, '-');
  await db.query('INSERT INTO brands (id, slug, name) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING', [
    uuid(),
    brandSlug,
    product.brand,
  ]);

  const id = uuid();
  const cents = (dollars: number) => Math.round(dollars * 100);
  const { rowCount } = await db.query(
    `INSERT INTO products (id, slug, title, description, brand_id, price_minor, original_price_minor, currency,
                           colors, status, sort_order, trending_rank)
     VALUES ($1, $2, $3, $4, (SELECT id FROM brands WHERE slug = $5), $6, $7, 'USD', $8, 'ACTIVE', $9, $10)
     ON CONFLICT (slug) DO NOTHING`,
    [
      id,
      product.slug,
      product.title,
      product.description,
      brandSlug,
      cents(product.price),
      cents(product.was ?? product.price),
      product.colors,
      place,
      product.trending,
    ],
  );
  if (!rowCount) return false; // it is already there

  for (const slug of product.categories) {
    await db.query(
      'INSERT INTO product_categories (product_id, category_id) VALUES ($1, (SELECT id FROM categories WHERE slug = $2))',
      [id, slug],
    );
  }
  const sizes: [string | null, number][] =
    typeof product.stock === 'number' ? [[null, product.stock]] : Object.entries(product.stock);
  for (const [index, [size, quantity]] of sizes.entries()) {
    const sku = [product.slug, size].filter(Boolean).join('-').toUpperCase();
    await db.query(
      'INSERT INTO product_variants (id, product_id, sku, size, stock_qty, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
      [uuid(), id, sku, size, quantity, index + 1],
    );
  }
  await db.query('INSERT INTO product_photos (id, product_id, file_name, sort_order) VALUES ($1, $2, $3, 1)', [
    uuid(),
    id,
    product.photo,
  ]);
  return true;
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  loadEnvFile();
  const { databaseUrl, production } = readConfig();
  if (production) throw new Error('These products are made up. They do not belong in the real shop.');
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    console.log(`New sample products: ${await addSamples(pool)}`);
  } finally {
    await pool.end();
  }
}
