/** The address that Google sends people back to. features/auth/google.ts waits for it, so it opens no page. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return /(^|\/)google(\?|$)/.test(path) ? null : path;
}
