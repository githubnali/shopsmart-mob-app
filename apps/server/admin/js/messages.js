import { api } from './api.js';
import { ask, busy, h, say } from './dom.js';

const kinds = { SHOPPING: 'Sales and offers', RECOMMENDATIONS: 'Recommended products', COMMUNITY: 'News and tips' };

/** Writes a message for the bell of all customers. */
export async function messagesPage(guard) {
  const { items, categories } = await api('/admin/products');
  const option = (value, label) => h('option', { value }, label);
  const category = h('select', {}, Object.entries(kinds).map(([value, label]) => option(value, label)));
  const title = h('input', { maxlength: 60, required: true, placeholder: 'For example: 20% off all coats' });
  const text = h('textarea', { maxlength: 200, required: true });
  const link = h(
    'select',
    {},
    option('', 'Nothing'),
    option('OFFERS', 'The offers'),
    h('optgroup', { label: 'A category' }, categories.map(({ slug, name, group }) => option(`CATEGORY ${slug}`, group ? `${group}: ${name}` : name))),
    h('optgroup', { label: 'A product' }, items.filter((item) => item.status === 'ACTIVE').map((item) => option(`PRODUCT ${item.slug}`, item.title))),
  );
  const button = h('button', {}, 'Send');

  async function send() {
    const sure = await ask({ title: 'Send this to all customers?', text: `"${title.value.trim()}" appears behind everyone's bell. This cannot be undone.`, button: 'Send' });
    if (!sure) return;
    const [kind, id] = link.value.split(' ');
    const answer = await api('/admin/messages', 'POST', { category: category.value, title: title.value, text: text.value, link: kind ? { kind, id } : null });
    say(answer.message);
    guard.changed = false;
    title.value = text.value = link.value = '';
  }

  return h(
    'section',
    {},
    h('div', { class: 'row top' }, h('h1', {}, 'Message to customers')),
    h(
      'form',
      { class: 'card', oninput: () => (guard.changed = true), onsubmit: (event) => { event.preventDefault(); busy(button, send); } },
      h('p', { class: 'muted' }, 'Everyone who has this kind of message switched on sees it behind the bell in the app.'),
      h('div', { class: 'columns' }, h('label', {}, 'Kind', category), h('label', {}, 'Opens', link)),
      h('label', {}, 'Title', title),
      h('label', {}, 'Message', text),
      h('div', { class: 'row' }, button),
    ),
  );
}
