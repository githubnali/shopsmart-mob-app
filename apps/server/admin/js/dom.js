/** Small helpers to build the page. Text is always added as text, never as HTML, so nobody can hide code in a name. */

/** h('p', { class: 'muted' }, 'Hello') makes <p class="muted">Hello</p>. "on…" adds what happens on an event. */
export function h(tag, details = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(details)) {
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'value' || name === 'checked' || name === 'disabled') element[name] = value;
    else if (value !== undefined && value !== null && value !== false) element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

let timer;
/** A short message at the bottom. */
export function say(text, bad = false) {
  const message = document.getElementById('message');
  message.textContent = text;
  message.classList.toggle('bad', bad);
  message.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (message.hidden = true), bad ? 8000 : 4000);
}

/** Asks "are you sure?". Gives true or false, or with `field` what was typed, or null. */
export function ask({ title, text, button, danger = false, field }) {
  return new Promise((resolve) => {
    const input = field && h('input', { required: true, maxlength: 200, pattern: '.*\\S.*' });
    const dialog = h(
      'dialog',
      { 'aria-labelledby': 'dialog-title', onclose: () => { dialog.remove(); resolve(field ? null : false); } },
      h(
        'form',
        { onsubmit: (event) => { event.preventDefault(); resolve(field ? input.value.trim() : true); dialog.close(); } },
        h('h2', { id: 'dialog-title' }, title),
        h('p', {}, text),
        field && h('label', {}, field, input),
        h(
          'div',
          { class: 'row' },
          h('button', { type: 'button', class: 'quiet', onclick: () => dialog.close() }, 'Go back'),
          h('button', { class: danger ? 'danger' : '' }, button),
        ),
      ),
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Runs something a button started. The button waits meanwhile, so a second click does nothing. */
export async function busy(button, work) {
  button.disabled = true;
  try {
    await work();
  } catch (error) {
    say(error.message, true);
  } finally {
    button.disabled = false;
  }
}

/** 1750 is "$17.50". */
export const dollars = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export const day = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const time = (date) =>
  new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const photo = (path) => (path ? h('img', { class: 'photo', src: `/v1${path}`, alt: '' }) : h('span', { class: 'photo' }));
