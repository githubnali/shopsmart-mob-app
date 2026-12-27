const KEY = 'shopsmart.login';

/** Only for the preview on a computer. A browser has no safe like a phone, so do not offer this app as a website. */
export const savedLogin = {
  read: async () => localStorage.getItem(KEY),
  write: async (text: string) => localStorage.setItem(KEY, text),
  remove: async () => localStorage.removeItem(KEY),
};
