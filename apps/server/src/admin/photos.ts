import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { photoPath } from '../catalog/catalog.service.js';
import { ApiError } from '../common/api-error.js';

export const UPLOADS_FOLDER = 'UPLOADS_FOLDER';
/** The sample photos, which came with the project. */
export const SAMPLE_PHOTOS = join(import.meta.dirname, '../../photos');

const MAX_BYTES = 3 * 1024 * 1024;
const tooBig = () => new ApiError(413, 'PHOTO_TOO_BIG', 'This photo is too big.');

/** Everything that was sent, but never more than a photo can be. */
export async function readBody(request: Request): Promise<Buffer> {
  if (Number(request.headers['content-length']) > MAX_BYTES) throw tooBig();
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MAX_BYTES) throw tooBig();
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** Looks at the file itself: what it calls itself can be anything. Every JPEG starts with these three bytes. */
export function checkJpeg(photo: Buffer): Buffer {
  if (photo.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return photo;
  throw new ApiError(422, 'NOT_A_PHOTO', 'This file is not a JPEG photo.');
}

/** Keeps the product photos in a folder. Never deletes one, because old orders still show it. */
@Injectable()
export class Photos {
  constructor(@Inject(UPLOADS_FOLDER) private readonly folder: string) {}

  /** The page makes every photo a JPEG of a sensible size first, without the place where it was taken. */
  async save(request: Request) {
    const photo = checkJpeg(await readBody(request));
    const name = `${randomUUID()}.jpg`; // our own name, never the one of the file
    await writeFile(join(this.folder, name), photo, { flag: 'wx' });
    return { name, path: photoPath(name) };
  }

  exists(name: string) {
    return existsSync(join(this.folder, name)) || existsSync(join(SAMPLE_PHOTOS, name));
  }
}
