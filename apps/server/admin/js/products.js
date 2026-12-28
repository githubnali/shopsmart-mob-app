import { api } from './api.js';
import { dollars, h, photo } from './dom.js';

export const statuses = { ACTIVE: ['For sale', 'good'], DRAFT: ['Not for sale yet', 'new'], ARCHIVED: ['Out of the shop', ''] };

export async function productsPage() {
  const { items } = await api('/admin/products');
  const body = h('tbody');
  const search = h('input', { type: 'search', class: 'search', placeholder: 'Title, brand or code', 'aria-label': 'Title, brand or code', oninput: fill });
  const filter = h(
    'select',
    { class: 'search', 'aria-label': 'Which products', onchange: fill },
    [['', 'All products'], ['LOW', 'Sold out or almost (0 to 3)'], ...Object.entries(statuses).map(([value, [label]]) => [value, label])].map(([value, label]) => h('option', { value }, label)),
  );

  function fill() {
    const words = search.value.trim().toLowerCase();
    const found = items.filter(
      (item) =>
        (!filter.value || (filter.value === 'LOW' ? item.status === 'ACTIVE' && item.sizes.some((size) => size.stock <= 3) : item.status === filter.value)) &&
        [item.title, item.brand, ...item.sizes.map((size) => size.sku)].some((text) => text.toLowerCase().includes(words)),
    );
    body.replaceChildren(...(found.length ? found.map(row) : [h('tr', {}, h('td', { colspan: 5, class: 'empty' }, 'Nothing found.'))]));
  }
  fill();

  return h(
    'section',
    {},
    h('div', { class: 'row top' }, h('h1', {}, 'Products'), h('a', { class: 'button', href: '#products/new' }, 'Add a product')),
    h('div', { class: 'row top' }, filter, search),
    h(
      'div',
      { class: 'card scroll' },
      h('table', {}, h('thead', {}, h('tr', {}, ['', 'Product', 'Price', 'In stock', 'Status'].map((name) => h('th', { scope: 'col' }, name)))), body),
    ),
  );
}

function row(item) {
  const [label, look] = statuses[item.status];
  return h(
    'tr',
    {},
    h('td', {}, photo(item.photos[0]?.path)),
    h('td', {}, h('a', { href: `#products/${item.id}` }, item.title), h('div', { class: 'muted' }, item.brand)),
    h('td', {}, dollars(item.price), item.originalPrice > item.price && h('div', { class: 'muted' }, h('s', {}, dollars(item.originalPrice)))),
    h('td', {}, item.sizes.map(({ size, stock }, index) => [index > 0 && ', ', h('span', { class: stock ? '' : 'error' }, size ? `${size}: ${stock}` : `${stock}`)]).flat()),
    h('td', {}, h('span', { class: `status ${look}` }, label)),
  );
}
