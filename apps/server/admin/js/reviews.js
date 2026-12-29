import { busy, h, time } from './dom.js';
import { jobsPage } from './jobs.js';
import { act } from './orders.js';

export const reviewsPage = (changed) =>
  jobsPage({
    title: 'Reviews',
    address: 'reviews',
    searchFor: 'Product, name or text',
    nothing: { todo: 'No reviews yet.', finished: 'No hidden reviews.' },
    tabs: ['Shown', 'Hidden'],
    card: reviewCard,
    changed,
  });

function reviewCard(review, reload) {
  const change = review.hidden ? 'show' : 'hide';
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'row' },
      h('h2', {}, review.title),
      h('span', { class: `status ${review.stars < 3 ? 'bad' : 'good'}` }, `${review.stars} of 5 stars`),
      review.hidden && h('span', { class: 'status' }, 'Hidden'),
      h('span', { class: 'muted' }, `${review.name}, ${time(review.at)}`),
    ),
    h('p', {}, review.text || h('em', {}, 'Only stars, no text')),
    h('button', { type: 'button', class: 'quiet', onclick: (event) => busy(event.target, () => act(`/admin/reviews/${review.id}/${change}`, {}, reload)) },
      review.hidden ? 'Show it again' : 'Hide it from customers'),
  );
}
