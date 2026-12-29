import { existsSync } from 'node:fs';
import { join } from 'node:path';

import sharp from 'sharp';

/** Turns a photo into a list of numbers. Two photos of similar things give similar lists. */
export abstract class Eye {
  abstract readonly model: string;
  /** Below this, two photos have nothing to do with each other. 1 means the same photo. */
  abstract readonly alike: number;
  abstract ready(): boolean;
  /** Throws when the file is not a photo. */
  abstract look(photo: Buffer): Promise<number[]>;
}

/**
 * A model made for fashion, by Marqo (free to use: Apache 2.0). It runs on this server, so photos go nowhere else.
 * The exact version is fixed, so a changed file on their website never gets in by itself.
 */
export const MODEL = {
  name: 'Marqo/marqo-fashionSigLIP',
  options: { revision: 'c56244cc94f92419e8369fa71efdaf403b124ce8', dtype: 'q8' } as const,
  folder: join(import.meta.dirname, '../../models'),
};
/** Written after a complete download. */
export const MODEL_READY = join(MODEL.folder, `${MODEL.options.revision}.ready`);

/** Bigger photos are refused before opening them: a small file can hold a picture that fills the whole memory. */
const MAX_PIXELS = 30_000_000;

/** `download` is only for "npm run photos:model". The server itself never goes to the internet for this. */
export async function openModel(download = false) {
  // Loaded here and not at the top, because it is big and most of the time nobody searches with a photo.
  const { AutoProcessor, env, RawImage, SiglipVisionModel } = await import('@huggingface/transformers');
  env.cacheDir = MODEL.folder;
  env.allowRemoteModels = download; // otherwise only from the folder above
  if (!download && !existsSync(MODEL_READY)) throw new Error('Run "npm run photos:model" first');
  const processor = await AutoProcessor.from_pretrained(MODEL.name, MODEL.options);
  const model = await SiglipVisionModel.from_pretrained(MODEL.name, MODEL.options);
  return async (pixels: Buffer, width: number, height: number): Promise<number[]> => {
    const answer = await model(await processor(new RawImage(new Uint8ClampedArray(pixels), width, height, 3)));
    return Array.from(answer.image_embeds.data as Float32Array);
  };
}

export class ModelEye extends Eye {
  readonly model = `${MODEL.name}@${MODEL.options.revision.slice(0, 8)}`;
  /** Tried out with the sample photos: a bag and another bag give 0.65 to 0.85, a bag and a shirt about 0.55. */
  readonly alike = 0.65;
  private opened?: ReturnType<typeof openModel>;

  ready() {
    return existsSync(MODEL_READY);
  }

  async look(photo: Buffer) {
    const { data, info } = await openPhoto(photo).raw().toBuffer({ resolveWithObject: true });
    this.opened ??= openModel().catch((error) => {
      this.opened = undefined; // try again next time
      throw error;
    });
    return sameLength(await (await this.opened)(data, info.width, info.height));
  }
}

/** Upright, not too big, and in plain colours. */
export const openPhoto = (photo: Buffer) =>
  sharp(photo, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#fff' })
    .toColourspace('srgb')
    .removeAlpha();

/** Then multiplying two lists says how alike they are. */
export function sameLength(numbers: number[]) {
  const length = Math.hypot(...numbers) || 1;
  return numbers.map((number) => number / length);
}
