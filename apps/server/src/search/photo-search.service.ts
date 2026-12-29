import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';

import { SAMPLE_PHOTOS, UPLOADS_FOLDER } from '../admin/photos.js';
import { ApiError } from '../common/api-error.js';
import { Eye } from './eye.js';

const MAX_MATCHES = 20;
/** Looking at a photo keeps the computer busy, so they go one by one. More people than this get "try again". */
const MAX_WAITING = 8;

/** Finds products that look like a photo. The photo itself is never saved. */
@Injectable()
export class PhotoSearchService {
  private readonly logger = new Logger('Photo search');
  private waiting = 0;
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    @Inject(UPLOADS_FOLDER) private readonly uploads: string,
    private readonly eye: Eye,
  ) {}

  /** Gives the ids of the products, the most alike first. */
  async search(photo: Buffer): Promise<string[]> {
    if (!this.eye.ready()) {
      throw new ApiError(503, 'PHOTO_SEARCH_NOT_READY', 'Searching with a photo is not possible yet. Please search with words.');
    }
    if (this.waiting >= MAX_WAITING) {
      throw new ApiError(503, 'BUSY', 'Many people are searching with a photo right now. Please try again in a moment.');
    }
    const look = await this.inTurn(async () => {
      await this.lookAtNewPhotos();
      return this.eye.look(photo).catch((error) => {
        this.logger.warn(`A photo could not be read: ${error instanceof Error ? error.message : error}`);
        throw new ApiError(422, 'NOT_A_PHOTO', 'We could not read this photo. Please try another one.');
      });
    });

    const { rows } = await this.pool.query<{ slug: string; look: number[] }>(
      `SELECT p.slug, l.look FROM photo_looks l
       JOIN product_photos f ON f.file_name = l.file_name JOIN products p ON p.id = f.product_id
       WHERE l.model = $1 AND p.status = 'ACTIVE' AND cardinality(l.look) = $2`,
      [this.eye.model, look.length],
    );
    const best = new Map<string, number>(); // a product counts with its best photo
    for (const row of rows) {
      const alike = row.look.reduce((sum, number, index) => sum + number * look[index]!, 0);
      best.set(row.slug, Math.max(alike, best.get(row.slug) ?? -1));
    }
    return [...best]
      .filter(([, alike]) => alike >= this.eye.alike)
      .sort(([, a], [, b]) => b - a)
      .slice(0, MAX_MATCHES)
      .map(([slug]) => slug);
  }

  /** At the start of the server, so the first search does not have to wait for it. */
  async prepare() {
    if (!this.eye.ready()) {
      this.logger.log('Not possible yet. Run "npm run photos:model" to download the model.');
      return;
    }
    await this.inTurn(() => this.lookAtNewPhotos()).catch((error) => this.logger.error(error instanceof Error ? error.message : error));
  }

  private async lookAtNewPhotos() {
    const { rows } = await this.pool.query<{ name: string }>(
      `SELECT DISTINCT f.file_name AS name FROM product_photos f JOIN products p ON p.id = f.product_id
       WHERE p.status = 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM photo_looks WHERE file_name = f.file_name AND model = $1)`,
      [this.eye.model],
    );
    for (const { name } of rows) {
      const file = await readFile(join(this.uploads, name)).catch(() => readFile(join(SAMPLE_PHOTOS, name)).catch(() => undefined));
      if (!file) continue; // perhaps the file still has to be copied to this computer
      const look = await this.eye.look(file).catch((error): number[] => {
        // Without a working model no photo can be read. Then nothing may be written down about this one.
        if (!this.eye.ready()) throw error;
        this.logger.warn(`${name} could not be read, so photo search does not find it.`);
        return [];
      });
      await this.pool.query('INSERT INTO photo_looks (file_name, model, look) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
        name, this.eye.model, look,
      ]);
    }
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    this.waiting++;
    const next = this.last.then(work).finally(() => this.waiting--);
    this.last = next.catch(() => {});
    return next;
  }
}
