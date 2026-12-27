import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
let kyle: string;
let other: string;

before(async () => {
  server = await startTestServer('addresses');
  kyle = await register('kyle@email.com');
  other = await register('other@email.com');
});
after(() => server?.stop());
beforeEach(() => server.db.query('DELETE FROM addresses'));

async function register(email: string): Promise<string> {
  const { body } = await server.post('/auth/signup', {
    fullName: 'Kyle Garrick',
    email,
    password: 'S3cure!pass',
    termsAccepted: true,
  });
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  return verified.body.accessToken;
}

const home = {
  label: 'Home',
  recipient: 'Kyle Garrick',
  phone: '+919876543210',
  street: '550 Hickpoochee Ave',
  city: 'LaBelle',
  state: 'Florida',
  postalCode: '33935',
  country: 'United States',
};

const add = (changes: object = {}, token = kyle) => server.post('/addresses', { ...home, ...changes }, token);
const edit = (id: string, changes: object, token = kyle) =>
  server.post(`/addresses/${id}`, { ...home, ...changes }, token, 'PUT');
const select = (id: string, token = kyle) => server.post(`/addresses/${id}/select`, {}, token);
const remove = (id: string, token = kyle) => server.post(`/addresses/${id}`, {}, token, 'DELETE');
const read = async (token = kyle) => (await server.get('/addresses', token)).body.items;

type Item = { id: string; label: string; selected: boolean };
const short = (items: Item[]) => items.map(({ label, selected }) => (selected ? `${label}*` : label));

test('needs a login', async () => {
  assert.equal((await server.get('/addresses')).status, 401);
  assert.equal((await server.post('/addresses', home)).status, 401);
});

test('saves an address and selects it', async () => {
  assert.deepEqual(await read(), []);
  const { status, body } = await add();
  assert.equal(status, 201);
  const { id, ...saved } = body.items[0];
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(saved, { ...home, selected: true });
  assert.deepEqual(short((await add({ label: 'Work' })).body.items), ['Home', 'Work*']);
  assert.deepEqual(short(await read()), ['Home', 'Work*']);
});

test('selects another one', async () => {
  await add();
  const { items } = (await add({ label: 'Work' })).body;
  assert.deepEqual(short((await select(items[0].id)).body.items), ['Home*', 'Work']);
  assert.equal((await select(items[0].id)).status, 200); // twice is fine
});

test('edits an address without changing which one is selected', async () => {
  await add();
  const { items } = (await add({ label: 'Work' })).body;
  const { body } = await edit(items[0].id, { label: 'Parents', city: 'Pune' });
  assert.deepEqual(short(body.items), ['Parents', 'Work*']);
  assert.equal(body.items[0].city, 'Pune');
});

test('deleting the selected address selects nothing', async () => {
  await add();
  const { items } = (await add({ label: 'Work' })).body;
  assert.deepEqual(short((await remove(items[1].id)).body.items), ['Home']);
  assert.equal((await remove(items[1].id)).status, 200); // twice is fine
});

test('nobody can see, change, select or delete the address of someone else', async () => {
  const { items } = (await add()).body;
  const { id } = items[0];
  await add({ label: 'Mine' }, other);
  assert.equal((await edit(id, { city: 'Pune' }, other)).body.error.code, 'ADDRESS_NOT_FOUND');
  assert.equal((await select(id, other)).body.error.code, 'ADDRESS_NOT_FOUND');
  await remove(id, other);
  assert.deepEqual(await read(), items);
  assert.deepEqual(short(await read(other)), ['Mine*']); // trying did not change their own selection
});

test('at most 10, also when many are added at once', async () => {
  const answers = await Promise.all(Array.from({ length: 12 }, (_, index) => add({ label: `Place ${index}` })));
  assert.equal(answers.filter((answer) => answer.status === 201).length, 10);
  assert.equal((await add()).body.error.code, 'TOO_MANY_ADDRESSES');
  const items = await read();
  assert.equal(items.length, 10);
  assert.equal(items.filter((item: Item) => item.selected).length, 1);
});

test('tidies up spaces and the postal code', async () => {
  const { items } = (await add({ street: '  1 Main Road ', postalCode: ' sw1a 1aa ' })).body;
  assert.deepEqual([items[0].street, items[0].postalCode], ['1 Main Road', 'SW1A 1AA']);
});

test('refuses details that cannot be right', async () => {
  const wrong = [
    { label: ' ' },
    { recipient: 'K' },
    { phone: '9876543210' },
    { phone: '+911234567890' },
    { street: '' },
    { street: 'x'.repeat(121) },
    { city: 'La\nBelle' },
    { state: 5 },
    { postalCode: '1' },
    { postalCode: '<b>12</b>' },
    { country: undefined },
  ];
  for (const changes of wrong) {
    const { status, body } = await add(changes);
    assert.equal(status, 400, JSON.stringify(changes));
    assert.equal(body.error.details.fields[0].field, Object.keys(changes)[0]);
  }
  assert.equal((await edit('x', {})).status, 400);
  assert.deepEqual(await read(), []);
});
