import { api } from './api.js';
import { ask, busy, day, dollars, h, photo, say, time } from './dom.js';
import { jobsPage } from './jobs.js';

const statuses = {
  NEW: ['New', 'new'],
  READY: ['Packed', ''],
  OUT: ['With the courier', ''],
  DELIVERED: ['Delivered', 'good'],
  CANCELLED: ['Cancelled', 'bad'],
};
const steps = {
  ready: { button: 'It is packed', text: () => 'The customer gets an email that the parcel is ready.' },
  out: { button: 'The courier left', text: () => 'The customer gets an email, and can no longer cancel.' },
  delivered: {
    button: 'Delivered',
    text: (order) => (order.paidOnline ? 'It was already paid online.' : `Only when the courier has the ${dollars(order.total.amount)} in cash.`),
  },
};

export const ordersPage = (changed) =>
  jobsPage({
    title: 'Orders',
    address: 'orders',
    searchFor: 'Order number, name or phone',
    nothing: { todo: 'No orders to deliver. Well done!', finished: 'No finished orders yet.' },
    card: orderCard,
    changed,
  });

export const isLate = (date) => new Date(date) < new Date();
export const person = ({ recipient, phone, address }) =>
  recipient ? [h('strong', {}, recipient), h('br'), phone, h('br'), address] : [h('em', {}, 'This customer deleted their account'), h('br'), address];

function orderCard(order, reload) {
  const [label, look] = statuses[order.status];
  const step = steps[order.nextStep];
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'row' },
      h('h2', {}, order.number),
      h('span', { class: `status ${look}` }, label),
      h('span', { class: 'muted' }, `Ordered ${time(order.placedAt)}`),
      order.nextStep && h('span', { class: isLate(order.arrivesAt) ? 'error' : 'muted' }, `${isLate(order.arrivesAt) ? 'Late! ' : ''}Promised for ${day(order.arrivesAt)}`),
      order.deliveredAt && h('span', { class: 'muted' }, `Delivered ${time(order.deliveredAt)}`),
    ),
    h(
      'div',
      { class: 'job' },
      h(
        'div',
        {},
        order.items.map((item) =>
          h(
            'div',
            { class: `item${item.cancelled ? ' cancelled' : ''}` },
            photo(item.photo),
            h('div', { class: 'grow' }, `${item.quantity} × ${item.title}${item.size ? `, size ${item.size}` : ''}${item.cancelled ? ' (cancelled)' : ''}`, h('div', { class: 'muted' }, item.sku)),
          ),
        ),
      ),
      h(
        'div',
        { class: 'side' },
        h('p', { class: 'grow' }, person(order)),
        order.status !== 'CANCELLED' && h('p', {}, h('span', { class: 'muted' }, order.paidOnline ? 'Paid online, collect nothing ' : order.deliveredAt ? 'Paid in cash ' : 'Collect in cash '), h('span', { class: 'cash' }, dollars(order.total.amount))),
        step &&
          h('button', {
            type: 'button',
            onclick: (event) =>
              busy(event.target, async () => {
                const sure = await ask({ title: `${order.number}: ${step.button}?`, text: `${step.text(order)} This cannot be undone.`, button: step.button });
                if (sure) await act(`/admin/orders/${order.number}/step`, { step: order.nextStep }, reload);
              }),
          }, step.button),
      ),
    ),
  );
}

/** Afterwards the list is read again, also when it failed: then someone else was probably faster. */
export async function act(path, body, reload) {
  try {
    say((await api(path, 'POST', body)).message);
  } finally {
    await reload();
  }
}
