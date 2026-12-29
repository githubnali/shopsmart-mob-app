import { api } from './api.js';
import { busy, h, say } from './dom.js';

/** The page around orders, returns and reviews, which work the same: two tabs, searching, and 50 at a time. */
export function jobsPage({ title, address, searchFor, nothing, card, changed, tabs = ['To do', 'Finished'] }) {
  let show = 'todo';
  let search = '';
  let page = 1;
  let asked = 0;
  const list = h('div');
  const more = h('button', { type: 'button', class: 'quiet', hidden: true, onclick: () => busy(more, () => load(page + 1)) }, 'Show more');

  async function load(wanted = 1) {
    const mine = ++asked;
    const query = new URLSearchParams({ show, page: wanted, ...(search && { search }) });
    const answer = await api(`/admin/${address}?${query}`);
    if (mine !== asked) return; // a newer question was asked meanwhile
    page = wanted;
    const cards = answer.items.map((item) => card(item, reload));
    if (page > 1) list.append(...cards);
    else list.replaceChildren(...(cards.length ? cards : [h('p', { class: 'card empty' }, search ? 'Nothing found.' : nothing[show])]));
    more.hidden = !answer.more;
  }
  const reload = () => Promise.all([load(), changed()]);
  const tryLoad = () => load().catch((error) => say(error.message, true));

  const tab = (name, label) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(name === show),
      onclick: (event) => {
        show = name;
        search = input.value = '';
        for (const button of event.target.parentElement.children) button.setAttribute('aria-pressed', String(button === event.target));
        tryLoad();
      },
    }, label);

  let timer;
  const input = h('input', {
    type: 'search',
    class: 'search',
    maxlength: 100,
    placeholder: searchFor,
    'aria-label': searchFor,
    oninput: () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        search = input.value.trim();
        tryLoad();
      }, 300);
    },
  });

  const element = h(
    'section',
    {},
    h('div', { class: 'row top' }, h('h1', {}, title), h('button', { type: 'button', class: 'quiet', onclick: (event) => busy(event.target, reload) }, 'Refresh')),
    h('div', { class: 'row top' }, h('div', { class: 'row tabs' }, tab('todo', tabs[0]), tab('finished', tabs[1])), input),
    list,
    more,
  );
  return { element, load, refresh: () => (page === 1 ? load() : undefined) };
}
