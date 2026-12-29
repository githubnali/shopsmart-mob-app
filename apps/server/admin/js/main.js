import { api, hasLogin, logIn, logOut, whenLoggedOut } from './api.js';
import { ask, busy, h, say } from './dom.js';
import { historyPage } from './history.js';
import { messagesPage } from './messages.js';
import { ordersPage } from './orders.js';
import { productForm } from './product-form.js';
import { productsPage } from './products.js';
import { returnsPage } from './returns.js';
import { reviewsPage } from './reviews.js';

/** Which page is open comes from the end of the address, such as /admin/#products. */
const menu = document.getElementById('menu');
const page = document.getElementById('page');
const guard = { changed: false }; // a form that is not saved
let current = '';
let opened = 0;
const lists = { orders: ordersPage, returns: returnsPage, reviews: reviewsPage };
let jobs; // the list of orders, returns or reviews, when that is open

async function counts() {
  const toDo = await api('/admin/todo');
  for (const [name, count] of Object.entries(toDo)) {
    const badge = document.getElementById(`count-${name}`);
    badge.textContent = count;
    badge.hidden = !count;
  }
}

async function open() {
  if (!hasLogin()) return showLogin();
  const wanted = location.hash.slice(1) || 'orders';
  if (guard.changed && wanted !== current) {
    history.replaceState(null, '', `#${current}`);
    if (!(await ask({ title: 'Leave without saving?', text: 'What you typed will be lost.', button: 'Leave', danger: true }))) return;
    guard.changed = false;
    location.hash = wanted; // opens it, because the address changes
    return;
  }
  guard.changed = false;
  current = wanted;
  const mine = ++opened;
  menu.hidden = false;
  const [name, id] = wanted.split('/');
  for (const link of menu.querySelectorAll('nav a')) {
    if (link.hash === `#${name}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  jobs = undefined;
  page.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  try {
    let element;
    let list;
    if (name === 'products') element = id ? await productForm(id, guard) : await productsPage();
    else if (name === 'history') element = await historyPage();
    else if (name === 'messages') element = await messagesPage(guard);
    else {
      list = (Object.hasOwn(lists, name) ? lists[name] : ordersPage)(counts);
      await list.load();
      element = list.element;
    }
    if (mine !== opened) return; // another page was chosen meanwhile
    jobs = list;
    page.replaceChildren(element);
    scrollTo(0, 0);
    await counts();
  } catch (error) {
    if (mine !== opened || !hasLogin()) return;
    page.replaceChildren(h('div', { class: 'card empty' }, h('p', { class: 'error' }, error.message), h('button', { type: 'button', onclick: open }, 'Try again')));
  }
}

function showLogin(message = '') {
  opened++;
  jobs = undefined;
  guard.changed = false;
  menu.hidden = true;
  document.querySelector('dialog')?.close();
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, maxlength: 254 });
  const password = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: 128 });
  const problem = h('p', { class: 'error', role: 'alert' }, message);
  const button = h('button', {}, 'Log in');
  const form = h(
    'form',
    {
      class: 'card login',
      onsubmit: async (event) => {
        event.preventDefault();
        problem.textContent = '';
        button.disabled = true;
        try {
          await logIn(email.value, password.value);
          await open();
        } catch (error) {
          problem.textContent = error.message;
          button.disabled = false;
        }
      },
    },
    h('h1', {}, 'Shopsmart shop'),
    h('p', { class: 'muted' }, 'Only for people who work in the shop. Use your account from the app.'),
    h('label', {}, 'Email', email),
    h('label', {}, 'Password', password),
    problem,
    button,
  );
  page.replaceChildren(form);
  email.focus();
}

whenLoggedOut(showLogin);
document.getElementById('log-out').addEventListener('click', (event) =>
  busy(event.target, async () => {
    if (guard.changed && !(await ask({ title: 'Log out without saving?', text: 'What you typed will be lost.', button: 'Log out', danger: true }))) return;
    await logOut();
    showLogin();
  }),
);
addEventListener('hashchange', open);
addEventListener('beforeunload', (event) => guard.changed && event.preventDefault());
// Coming back to this tab shows what happened meanwhile.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !jobs || document.querySelector('dialog')) return;
  Promise.all([jobs.refresh(), counts()]).catch((error) => say(error.message, true));
});
open();
