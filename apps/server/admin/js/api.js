/** Talks to the server. The login is forgotten when this tab is closed, in case other people use the computer. */
const KEY = 'shopsmart.shop';
let accessToken;
let refreshing;
let onLoggedOut = () => {};

export const hasLogin = () => sessionStorage.getItem(KEY) !== null;
export const whenLoggedOut = (work) => (onLoggedOut = work);

class ServerError extends Error {
  constructor(status, { code, message, details } = {}) {
    // The fields say more than "Please check the details you entered".
    super(details?.fields?.map((field) => field.message).join('. ') || message || 'Something went wrong. Please try again.');
    this.status = status;
    this.code = code;
  }
}

async function send(path, method, body, token) {
  const isPhoto = body instanceof Blob;
  let response;
  try {
    response = await fetch(`/v1${path}`, {
      method,
      headers: {
        ...(body && { 'Content-Type': isPhoto ? body.type : 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: isPhoto ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new Error('The server does not answer. Check that it is running, and try again.');
  }
  const answer = await response.json().catch(() => undefined);
  if (!response.ok) throw new ServerError(response.status, answer?.error);
  return answer;
}

function keep(tokens) {
  accessToken = tokens.accessToken;
  sessionStorage.setItem(KEY, tokens.refreshToken);
}

function forget() {
  accessToken = undefined;
  sessionStorage.removeItem(KEY);
}

/** The access token works for 15 minutes. This swaps the refresh token for a new pair, once for all who wait. */
function refresh() {
  refreshing ??= send('/auth/token/refresh', 'POST', { refreshToken: sessionStorage.getItem(KEY) })
    .then(keep)
    .finally(() => (refreshing = undefined));
  return refreshing;
}

export async function api(path, method = 'GET', body) {
  try {
    if (!accessToken) await refresh();
    try {
      return await send(path, method, body, accessToken);
    } catch (error) {
      if (error.status !== 401) throw error;
      await refresh();
      return await send(path, method, body, accessToken);
    }
  } catch (error) {
    if (error.status === 401 || error.code === 'NOT_STAFF') {
      forget();
      onLoggedOut(error.code === 'NOT_STAFF' ? error.message : 'Please log in again.');
    }
    throw error;
  }
}

export async function logIn(identifier, password) {
  try {
    keep(await send('/auth/login', 'POST', { identifier, password, device: { id: 'shop-page', name: 'Shop page' } }));
  } catch (error) {
    if (error.code === 'EMAIL_NOT_VERIFIED') throw new Error('Finish signing up in the app first, with the code we emailed.');
    throw error;
  }
  try {
    await send('/admin/todo', 'GET', undefined, accessToken);
  } catch (error) {
    await logOut(); // a customer: do not leave them logged in here
    throw error;
  }
}

export async function logOut() {
  const token = accessToken;
  const waiting = token ? undefined : refresh().catch(() => {});
  await waiting;
  await send('/auth/logout', 'POST', undefined, token ?? accessToken).catch(() => {});
  forget();
}
