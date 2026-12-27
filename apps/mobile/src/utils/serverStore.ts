import { call, messageOf } from '@/api/client';
import { getLoginNumber } from '@/features/auth/session';
import { createStore } from '@/utils/store';

/**
 * Keeps something of the logged-in person that lives on the server, such as the cart.
 * Every change is sent to the server, which answers with the whole thing again.
 * `read` turns the server's answer into what the screens use.
 */
export function createServerStore<Answer, Value>(address: string, read: (answer: Answer) => Value) {
  type State = { value?: Value; problem?: string };
  const store = createStore<State>({}, {});
  /** Requests go one after another, so an older answer can never replace a newer one. */
  let last: Promise<unknown> = Promise.resolve();

  /** Throws an ApiProblem with a message for the person. */
  function send(method: string, path = '', body?: object): Promise<Value> {
    const login = getLoginNumber();
    const check = () => {
      // Someone else may have logged in while we were waiting. This was not meant for them.
      if (login !== getLoginNumber()) throw new Error('The login has changed');
    };
    const next = last.then(async () => {
      check();
      const value = read(await call<Answer>(method, address + path, body));
      check();
      store.set({ value });
      return value;
    });
    last = next.catch(() => {});
    return next;
  }

  /** Gets the newest version. Never throws. */
  async function load(): Promise<void> {
    const login = getLoginNumber();
    if (store.get().problem) store.set({}); // trying again
    try {
      await send('GET');
    } catch (error) {
      // What we got a moment ago stays on the screen.
      if (login === getLoginNumber() && !store.get().value) store.set({ problem: messageOf(error) });
    }
  }

  return { get: () => store.get().value, useState: store.useValue, send, load };
}

export type ServerStore = Pick<ReturnType<typeof createServerStore<unknown, unknown>>, 'useState' | 'load'>;
