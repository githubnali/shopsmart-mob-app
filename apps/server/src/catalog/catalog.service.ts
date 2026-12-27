import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

/** Where the app finds the photos, after the server's address. */
export const PHOTOS_PATH = '/photos';
export const photoPath = (fileName: string) => `${PHOTOS_PATH}/${encodeURIComponent(fileName)}`;

export type Category = { slug: string; name: string; title: string; items: Omit<Category, 'items'>[] };

type ProductRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  brand: { slug: string; name: string };
  price: number;
  originalPrice: number;
  currency: string;
  colors: string[];
  trendingRank: number | null;
  categories: string[];
  photos: string[];
  variants: { id: string; size: string | null; inStock: boolean }[];
};

/** Reads what the shop sells. */
@Injectable()
export class CatalogService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  /** The main groups in the menu, each with its own categories. */
  async categories(): Promise<{ items: Category[] }> {
    const { rows } = await this.pool.query<Category>(
      `SELECT parent.slug, parent.name, parent.title,
              coalesce(
                json_agg(json_build_object('slug', child.slug, 'name', child.name, 'title', child.title)
                         ORDER BY child.sort_order, child.name) FILTER (WHERE child.id IS NOT NULL),
                '[]') AS items
       FROM categories parent
       LEFT JOIN categories child ON child.parent_id = parent.id
       WHERE parent.parent_id IS NULL
       GROUP BY parent.id
       ORDER BY parent.sort_order, parent.name`,
    );
    return { items: rows };
  }

  /**
   * Everything that is for sale, in one answer. That is fine for a small shop.
   * With many hundreds of products, this should send one page at a time.
   */
  async products() {
    const { rows } = await this.pool.query<ProductRow>(
      `SELECT p.id, p.slug, p.title, p.description, p.colors, p.currency,
              json_build_object('slug', b.slug, 'name', b.name) AS brand,
              p.price_minor AS price, p.original_price_minor AS "originalPrice",
              p.trending_rank AS "trendingRank",
              -- Its own categories and the groups they are in, so a shirt is found under "Men" too.
              ARRAY(SELECT DISTINCT unnest(ARRAY[c.slug, parent.slug])
                    FROM product_categories pc
                    JOIN categories c ON c.id = pc.category_id
                    LEFT JOIN categories parent ON parent.id = c.parent_id
                    WHERE pc.product_id = p.id) AS categories,
              ARRAY(SELECT file_name FROM product_photos WHERE product_id = p.id ORDER BY sort_order, id) AS photos,
              (SELECT coalesce(json_agg(json_build_object('id', v.id, 'size', v.size, 'inStock', v.stock_qty > 0)
                                        ORDER BY v.sort_order, v.id), '[]')
               FROM product_variants v WHERE v.product_id = p.id) AS variants
       FROM products p
       JOIN brands b ON b.id = p.brand_id
       WHERE p.status = 'ACTIVE'
       ORDER BY p.sort_order, p.created_at DESC`,
    );
    return { items: rows.map(toAnswer) };
  }
}

function toAnswer({ price, originalPrice, currency, categories, photos, variants, ...product }: ProductRow) {
  return {
    ...product,
    price: { amount: price, currency },
    originalPrice: { amount: originalPrice, currency },
    // Rounded down, so we never promise more than we give.
    discountPercent: Math.floor(((originalPrice - price) * 100) / originalPrice),
    categories: categories.filter(Boolean), // a main group has no group above it
    photos: photos.map(photoPath),
    // Only yes or no: how many we have left is nobody else's business.
    variants,
    inStock: variants.some((variant) => variant.inStock),
  };
}
