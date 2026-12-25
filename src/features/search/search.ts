import { categoryGroups, getAllProducts, type Product } from '@/features/catalog/catalogData';
import { createStore } from '@/utils/store';

/** TEST STAND-IN for the server's search (GET /v1/search). It looks through the sample products only. */

/** Different words for the same thing. */
const synonyms: Record<string, string> = {
  tee: 'tshirt',
  headphone: 'earphone',
  headset: 'earphone',
  trouser: 'pant',
  chino: 'pant',
  jumper: 'sweater',
  pullover: 'sweater',
  coat: 'jacket',
  purse: 'handbag',
  bag: 'handbag',
  kid: 'kidswear',
  man: 'men',
  woman: 'women',
};

/** "T-Shirts" -> ["tshirt"] */
const toWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/\b(t|tee)[\s-]shirt/g, 'tshirt')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && !word.endsWith('ss') ? word.replace(/s$/, '') : word));

const withSynonyms = (words: string[]) => words.map((word) => synonyms[word] ?? word);

/** Whether two words differ by one typing mistake: a letter added, missing, changed or swapped. */
function isNearly(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

const groupWords: Record<string, string> = { mens: 'men menswear', womens: 'women womenswear', gadgets: 'gadget earphone' };
const categoryNames = new Map(categoryGroups.flatMap((group) => group.items).map((item) => [item.tag, item.name]));

/** Every word that can find a product. */
function wordsOf(product: Product) {
  const tags = product.tags.map((tag) => groupWords[tag] ?? categoryNames.get(tag) ?? '');
  const text = [product.title, product.description, product.brand, product.merchant, ...product.colors, ...tags].join(' ');
  const words = toWords(text);
  const found = [...words, ...withSynonyms(words)];
  // The other words for the same thing too, so that a mistake in one of them ("hedphones") is understood.
  const others = Object.keys(synonyms).filter((word) => found.includes(synonyms[word]));
  return [...found, ...others];
}

/** Products that match every word. A small typing mistake is fine when nothing matches exactly. */
export function searchProducts(query: string): Product[] {
  const wanted = withSynonyms(toWords(query));
  if (wanted.length === 0) return [];
  const find = (fits: (word: string, want: string) => boolean) =>
    getAllProducts().filter((product) => {
      const words = wordsOf(product);
      return wanted.every((want) => words.some((word) => fits(word, want)));
    });

  const exact = find((word, want) => word.startsWith(want));
  return exact.length > 0 ? exact : find((word, want) => word.startsWith(want) || (want.length > 3 && isNearly(word, want)));
}

/** Up to 6 ready-made searches for the letters typed so far. */
export function getSuggestions(typed: string): string[] {
  const text = typed.trim().toLowerCase();
  if (text.length < 2) return [];
  const names = [
    ...categoryNames.values(),
    ...getAllProducts().map((product) => product.brand),
    ...getAllProducts().map((product) => product.title),
  ];
  return [...new Set(names)]
    .filter((name) => ` ${name.toLowerCase()}`.includes(` ${text}`) && searchProducts(name).length > 0)
    .slice(0, 6);
}

/** `photo` is set for a search with a photo. It is a file on this phone. */
export type RecentSearch = { label: string; photo?: string };

const MAX_RECENT = 10;
const recent = createStore<RecentSearch[]>([{ label: 'T-shirts' }, { label: 'Jackets' }, { label: 'Headphones' }], []);

export const useRecentSearches = () => recent.useValue();
export const clearRecentSearches = () => recent.set([]);

/** Puts a search at the top of the list, without repeating it. */
export function rememberSearch(search: RecentSearch) {
  const isSame = (other: RecentSearch) =>
    other.photo === search.photo && other.label.toLowerCase() === search.label.toLowerCase();
  recent.set([search, ...recent.get().filter((other) => !isSame(other))].slice(0, MAX_RECENT));
}
