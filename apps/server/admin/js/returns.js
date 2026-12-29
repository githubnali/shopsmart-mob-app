import { ask, busy, day, dollars, h, photo, time } from './dom.js';
import { jobsPage } from './jobs.js';
import { act, isLate, person } from './orders.js';

const statuses = {
  NEW: ['New', 'new'],
  PICKUP: ['Courier is getting it', ''],
  RECEIVED: ['Back in the shop', 'new'],
  SENT: ['New size sent', ''],
  FINISHED: ['Finished', 'good'],
  WITHDRAWN: ['Stopped by the customer', ''],
  REJECTED: ['Rejected', 'bad'],
};
const reasons = {
  DOES_NOT_FIT: 'It does not fit',
  NOT_AS_DESCRIBED: 'Not as described',
  FAULTY: 'It is faulty',
  CHANGED_MIND: 'Changed their mind',
};
const stock = (request) => (request.reason === 'FAULTY' ? 'It was faulty, so it does not go back in stock.' : 'The old one goes back in stock.');
const steps = {
  pickup: { button: 'The courier left', text: () => 'The courier goes to get it. The customer can no longer stop the request.' },
  received: { button: 'It is back here', text: () => 'Check it well before the next step.' },
  refunded: { button: 'Money given back', text: (request) => `${request.paidOnline ? `The server sends ${dollars(request.refund.amount)} back online.` : `Only when the customer has the ${dollars(request.refund.amount)} in cash.`} ${stock(request)}` },
  sent: { button: 'New size is sent', text: (request) => `Send size ${request.newSize}. ${stock(request)}` },
  delivered: { button: 'New size arrived', text: () => 'The exchange is finished.' },
};

export const returnsPage = (changed) =>
  jobsPage({
    title: 'Exchanges and returns',
    address: 'requests',
    searchFor: 'Number, name or phone',
    nothing: { todo: 'Nothing is coming back.', finished: 'No finished exchanges or returns yet.' },
    card: requestCard,
    changed,
  });

function requestCard(request, reload) {
  const [label, look] = statuses[request.status];
  const step = steps[request.nextStep];
  const isReturn = request.type === 'RETURN';
  const late = isLate(request.expectedAt) && (!isReturn || request.status === 'NEW');
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'row' },
      h('h2', {}, `${isReturn ? 'Return' : 'Exchange'} ${request.number}`),
      h('span', { class: `status ${look}` }, label),
      h('span', { class: 'muted' }, `Asked ${time(request.requestedAt)}, order ${request.orderNumber}`),
      step && h('span', { class: late ? 'error' : 'muted' }, `${late ? 'Late! ' : ''}${isReturn ? 'Pickup' : 'New size'} promised for ${day(request.expectedAt)}`),
    ),
    h(
      'div',
      { class: 'job' },
      h(
        'div',
        {},
        h(
          'div',
          { class: 'item' },
          photo(request.photo),
          h('div', { class: 'grow' }, `${request.quantity} × ${request.title}${request.size ? `, size ${request.size}` : ''}`, h('div', { class: 'muted' }, request.sku)),
        ),
        h('p', { class: 'item' }, isReturn ? `Reason: ${reasons[request.reason]}` : `Wants size ${request.newSize} instead (${request.newSku}). It is already kept apart.`),
        request.rejectReason && h('p', { class: 'item' }, `Rejected because: ${request.rejectReason}`),
      ),
      h(
        'div',
        { class: 'side' },
        h('p', { class: 'grow' }, person(request)),
        isReturn && request.status !== 'REJECTED' && request.status !== 'WITHDRAWN' &&
          h('p', {}, h('span', { class: 'muted' }, request.finishedAt ? 'Given back ' : request.paidOnline ? 'Goes back online ' : 'Give back in cash '), h('span', { class: 'cash' }, dollars(request.refund.amount))),
        step &&
          h('button', {
            type: 'button',
            onclick: (event) =>
              busy(event.target, async () => {
                const sure = await ask({ title: `${request.number}: ${step.button}?`, text: `${step.text(request)} The customer gets an email. This cannot be undone.`, button: step.button });
                if (sure) await act(`/admin/requests/${request.number}/step`, { step: request.nextStep }, reload);
              }),
          }, step.button),
        request.canReject &&
          h('button', {
            type: 'button',
            class: 'danger',
            onclick: (event) =>
              busy(event.target, async () => {
                const reason = await ask({ title: `Reject ${request.number}?`, text: 'The customer gets your reason in an email. This cannot be undone.', field: 'Reason, for example: It was worn', button: 'Reject', danger: true });
                if (reason) await act(`/admin/requests/${request.number}/reject`, { reason }, reload);
              }),
          }, 'Reject'),
      ),
    ),
  );
}
