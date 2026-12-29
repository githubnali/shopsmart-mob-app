import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { ApiProblem, call } from '@/api/client';
import { getCatalog, type Product } from '@/features/catalog/catalog';
import { rememberSearch } from '@/features/search/search';
import { createStore } from '@/utils/store';

/** Big enough to recognise a product, small enough for a slow connection. */
const WIDTH = 800;

/** The ids of the products on the page "Visual matches". */
const shown = createStore<string[]>([]);
export const useVisualMatches = shown.useValue;
export const showVisualMatches = (ids: string[]) => shown.set(ids);

/**
 * Asks the server which products look like this photo, the most alike first. The server does not keep the photo.
 * Making it smaller also removes the place where it was taken. Throws an ApiProblem with a message for the person.
 */
export async function findMatches(photo: string): Promise<Product[]> {
  const small = await makeSmall(photo).catch(() => {
    throw new ApiProblem('NOT_A_PHOTO', 'We could not read this photo. Please try another one.');
  });
  const { items } = await call<{ items: string[] }>('POST', '/search/photo', small);
  rememberSearch({ label: 'Photo search', photo, matches: items });
  showVisualMatches(items);
  const { getProduct } = getCatalog();
  return items.flatMap((id) => getProduct(id) ?? []);
}

async function makeSmall(photo: string): Promise<string> {
  const image = await ImageManipulator.manipulate(photo).resize({ width: WIDTH }).renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
  if (!base64) throw new Error('No photo');
  return base64.replace(/^data:[^,]*,/, '');
}
