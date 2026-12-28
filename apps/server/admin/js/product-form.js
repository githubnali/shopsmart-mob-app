import { api } from './api.js';
import { busy, h, say } from './dom.js';
import { statuses } from './products.js';

const colors = ['black', 'white', 'grey', 'blue', 'green', 'yellow', 'red', 'pink', 'purple', 'brown'];
const LONGEST_SIDE = 1400;

/** "17.5" is 1750. Without decimals that go wrong: 17.1 * 100 is 1710.0000000000002 for a computer. */
function toCents(text, name) {
  const found = /^\$?(\d{1,6})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!found) throw new Error(`Type ${name} like 17 or 17.50`);
  return Number(found[1]) * 100 + Number((found[2] ?? '').padEnd(2, '0'));
}
const toText = (cents) => (cents / 100).toFixed(2);

/** Makes the photo smaller and saves it again. That also removes the place where it was taken. */
async function prepare(file) {
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} is not a photo this browser can open. Use a JPG or PNG.`);
  }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = h('canvas', { width: Math.max(1, Math.round(picture.width * scale)), height: Math.max(1, Math.round(picture.height * scale)) });
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // behind see-through pictures
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('This photo could not be made smaller.'))), 'image/jpeg', 0.85),
  );
}

/** One form for a new product and for a change. `guard.changed` is true while something is not saved. */
export async function productForm(id, guard) {
  const { items, brands, categories } = await api('/admin/products');
  const product = id === 'new' ? undefined : items.find((item) => item.id === id);
  if (id !== 'new' && !product) return h('p', { class: 'card empty' }, 'We cannot find this product.');

  const photos = (product?.photos ?? []).map((item) => ({ ...item, url: `/v1${item.path}` })); // new ones have a `blob` until saved
  const sizes = (product?.sizes ?? []).map((size) => ({ ...size, stockWas: size.stock }));
  const changed = () => (guard.changed = true);

  const title = h('input', { value: product?.title ?? '', maxlength: 120, required: true });
  const brand = h('input', { value: product?.brand ?? '', maxlength: 60, required: true, list: 'brands', autocomplete: 'off' });
  const description = h('textarea', { value: product?.description ?? '', maxlength: 4000, required: true });
  const price = h('input', { value: product ? toText(product.price) : '', inputmode: 'decimal', required: true });
  const oldPrice = h('input', { value: product && product.originalPrice > product.price ? toText(product.originalPrice) : '', inputmode: 'decimal' });
  const status = h('select', {}, Object.entries(statuses).map(([value, [label]]) => h('option', { value }, label)));
  status.value = product?.status ?? 'DRAFT';
  const trending = h('input', { type: 'checkbox', checked: product?.trending ?? false });
  const check = (value, label, on) => h('label', { class: 'check' }, h('input', { type: 'checkbox', value, checked: on }), label);
  const chosen = (box) => [...box.querySelectorAll('input:checked')].map((input) => input.value);

  const colorBox = h('div', { class: 'row' }, colors.map((name) => check(name, name, product?.colors.includes(name) ?? false)));
  const groups = categories.filter((category) => !category.group);
  const categoryBox = h('div', {}, groups.map((group) =>
    h('div', { class: 'group' }, h('div', { class: 'row' },
      check(group.slug, h('strong', {}, group.name), product?.categories.includes(group.slug) ?? false),
      categories.filter((category) => category.group === group.name).map((category) => check(category.slug, category.name, product?.categories.includes(category.slug) ?? false)),
    )),
  ));

  const photoBox = h('div', { class: 'photos' });
  function drawPhotos() {
    photoBox.replaceChildren(...photos.map((item, index) =>
      h('figure', {},
        h('img', { src: item.url, alt: `Photo ${index + 1}` }),
        h('div', { class: 'row' },
          index > 0 && h('button', { type: 'button', class: 'quiet', onclick: () => { photos.unshift(...photos.splice(index, 1)); changed(); drawPhotos(); } }, 'First'),
          h('button', { type: 'button', class: 'danger', 'aria-label': `Remove photo ${index + 1}`, onclick: () => { photos.splice(index, 1); changed(); drawPhotos(); } }, 'Remove'),
        ),
      ),
    ));
  }
  const file = h('input', {
    type: 'file', accept: 'image/*', multiple: true,
    onchange: () => busy(file, async () => {
      try {
        for (const picked of file.files) {
          if (photos.length >= 8) throw new Error('Use at most 8 photos.');
          const blob = await prepare(picked);
          photos.push({ blob, url: URL.createObjectURL(blob) });
          changed();
        }
      } finally {
        file.value = '';
        drawPhotos();
      }
    }),
  });

  const sizeBody = h('tbody');
  function drawSizes() {
    sizeBody.replaceChildren(...sizes.map((size, index) =>
      h('tr', {},
        h('td', {}, size.id ? (size.size ?? 'One size') : h('input', { value: size.size ?? '', maxlength: 20, placeholder: 'Empty: one size', 'aria-label': 'Size', oninput: (event) => (size.size = event.target.value) })),
        h('td', {}, h('input', { type: 'number', min: 0, max: 1000000, step: 1, required: true, value: size.stock, 'aria-label': `In stock ${size.size ?? ''}`, oninput: (event) => (size.stock = event.target.value === '' ? null : Number(event.target.value)) })),
        h('td', {}, h('button', { type: 'button', class: 'danger', 'aria-label': `Remove size ${size.size ?? ''}`, onclick: () => { sizes.splice(index, 1); changed(); drawSizes(); } }, 'Remove')),
      ),
    ));
  }
  if (!sizes.length) sizes.push({ size: '', stock: 0 });
  drawPhotos();
  drawSizes();

  async function save() {
    const details = {
      title: title.value,
      brand: brand.value,
      description: description.value,
      price: toCents(price.value, 'the price'),
      originalPrice: oldPrice.value.trim() ? toCents(oldPrice.value, 'the old price') : toCents(price.value, 'the price'),
      colors: chosen(colorBox),
      categories: chosen(categoryBox),
      trending: trending.checked,
      status: status.value,
      sizes: sizes.map(({ id: sizeId, size, stock, stockWas }) => ({ id: sizeId, size: size?.trim() || null, stock, stockWas })),
      updatedAt: product?.updatedAt,
    };
    for (const item of photos) {
      if (item.name) continue; // already on the server, also when saving failed the first time
      item.name = (await api('/admin/photos', 'POST', item.blob)).name;
    }
    details.photos = photos.map((item) => item.name);
    await api(product ? `/admin/products/${product.id}` : '/admin/products', product ? 'PUT' : 'POST', details);
    guard.changed = false;
    say('Saved.');
    location.hash = '#products';
  }

  const button = h('button', {}, 'Save');
  return h(
    'section',
    {},
    h('div', { class: 'row top' }, h('h1', {}, product ? product.title : 'New product'), h('a', { href: '#products' }, 'Back to all products')),
    h(
      'form',
      { class: 'card', oninput: changed, onsubmit: (event) => { event.preventDefault(); busy(button, save); } },
      h('div', { class: 'columns' }, h('label', {}, 'Title', title), h('label', {}, 'Brand', brand, h('datalist', { id: 'brands' }, brands.map((name) => h('option', { value: name }))))),
      h('label', {}, 'Description', description),
      h('div', { class: 'columns' }, h('label', {}, 'Price in $', price), h('label', {}, 'Old price in $ (only with a discount)', oldPrice), h('label', {}, 'Status', status)),
      h('fieldset', {}, h('legend', {}, 'Photos'), h('p', { class: 'muted' }, 'The first one is shown in the lists.'), photoBox, h('label', {}, 'Add photos', file)),
      h('fieldset', { class: 'sizes' }, h('legend', {}, 'Sizes and stock'),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Size'), h('th', { scope: 'col' }, 'In stock'), h('th', {}))), sizeBody),
        h('button', { type: 'button', class: 'quiet', onclick: () => { sizes.push({ size: '', stock: 0 }); changed(); drawSizes(); } }, 'Add a size')),
      h('fieldset', {}, h('legend', {}, 'Categories'), categoryBox),
      h('fieldset', {}, h('legend', {}, 'Colours, for the filter in the app'), colorBox),
      h('label', { class: 'check' }, trending, 'Show it under "Trending now"'),
      h('div', { class: 'row' }, button),
    ),
  );
}
