import { savedLogin } from '@/api/savedLogin';

/**
 * The only place that talks to the server (apps/server).
 * EXPO_PUBLIC_API_URL sets another address, e.g. for a real phone. See README.md.
 */
const SERVER = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4100/v1';
const TIMEOUT = 15_000;

/** Something the server refused, or a server that could not be reached. `message` can be shown to the person. */
export class ApiProblem extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const messageOf = (error: unknown) =>
  error instanceof ApiProblem ? error.message : 'Something went wrong. Please try again.';

type Tokens = { accessToken: string; refreshToken: string };

/** Proves who is asking. Lasts 15 minutes and is only kept in memory. */
let accessToken: string | undefined;
/** Gets the next access token. Works once: every answer brings a new one. */
let refreshToken: string | undefined;
let whenEnded = () => {};

/** Calls the server without a login. */
export const callPublic = <T>(path: string, body: object) => send<T>('POST', path, body);

/** Reads something that everyone may see. */
export const getPublic = <T>(path: string) => send<T>('GET', path);

/** The full address of a photo. The server gives only the last part, because its own address can differ. */
export const photoAddress = (path: string) => (path.startsWith('http') ? path : SERVER + path);

/** Calls the server as the person who is logged in. A text is sent as it is, e.g. a photo. Gets a new access token when the old one has run out. */
export async function call<T>(method: string, path: string, body?: object | string): Promise<T> {
  const token = accessToken ?? (await renew());
  try {
    return await send<T>(method, path, body, token);
  } catch (error) {
    if (!(error instanceof ApiProblem)) throw error;
    if (error.code === 'TOKEN_EXPIRED') return send<T>(method, path, body, await renew());
    if (error.code === 'UNAUTHENTICATED' && token === accessToken) await end(); // e.g. the account was blocked
    throw error;
  }
}

export async function saveTokens(tokens: Tokens) {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;
  await savedLogin.write(tokens.refreshToken);
}

export async function forgetTokens() {
  accessToken = undefined;
  refreshToken = undefined;
  await savedLogin.remove();
}

/** Finds the login from last time. False when there is none. */
export async function readTokens() {
  refreshToken = (await savedLogin.read()) ?? undefined;
  return !!refreshToken;
}

/** `action` runs when the server no longer accepts this login. */
export function onLoginEnded(action: () => void) {
  whenEnded = action;
}

async function end() {
  await forgetTokens();
  whenEnded();
}

let renewing: Promise<string> | undefined;

/** Several screens may ask at the same moment. They share one swap, because the refresh token works only once. */
function renew(): Promise<string> {
  renewing ??= swapTokens().finally(() => {
    renewing = undefined;
  });
  return renewing;
}

async function swapTokens(): Promise<string> {
  const used = refreshToken;
  if (!used) throw new ApiProblem('UNAUTHENTICATED', 'Please log in first.');
  try {
    const tokens = await callPublic<Tokens>('/auth/token/refresh', { refreshToken: used });
    // The person may have logged out, or in as someone else, while we were waiting.
    if (refreshToken !== used) throw new ApiProblem('UNAUTHENTICATED', 'Please log in first.');
    await saveTokens(tokens);
    return tokens.accessToken;
  } catch (error) {
    // Only when the server says no. Without internet the person stays logged in.
    if (error instanceof ApiProblem && error.code === 'UNAUTHENTICATED' && refreshToken === used) await end();
    throw error;
  }
}

async function send<T>(method: string, path: string, body?: object | string, token?: string): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  let status: number;
  let text: string;
  try {
    const response = await fetch(SERVER + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: typeof body === 'string' ? body : body && JSON.stringify(body),
      signal: stop.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new ApiProblem('OFFLINE', 'We cannot reach Shopsmart. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  let answer;
  try {
    answer = text ? JSON.parse(text) : undefined;
  } catch {
    answer = undefined; // e.g. an error page from something between the app and the server
  }
  if (status >= 200 && status < 300) return answer as T;
  const { code = 'INTERNAL', message = 'Something went wrong. Please try again.', details } = answer?.error ?? {};
  throw new ApiProblem(code, message, details);
}
