import { api } from './api.js';
import { h, time } from './dom.js';

export async function historyPage() {
  const { items } = await api('/admin/history');
  return h(
    'section',
    {},
    h('div', { class: 'row top' }, h('h1', {}, 'History'), h('span', { class: 'muted' }, 'The last 200 changes')),
    items.length
      ? h('div', { class: 'card scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, ['When', 'Who', 'What', 'Change'].map((name) => h('th', { scope: 'col' }, name)))),
          h('tbody', {}, items.map((item) => h('tr', {},
            h('td', {}, time(item.createdAt)),
            h('td', {}, item.name ?? (item.source === 'COMMAND' ? 'Command' : 'Deleted account')),
            h('td', {}, item.subject),
            h('td', {}, item.change),
          ))),
        ))
      : h('p', { class: 'card empty' }, 'Nothing was changed yet.'),
  );
}
