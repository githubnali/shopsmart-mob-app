import assert from 'node:assert/strict';
import { test } from 'node:test';

import { makeBill, NO_COUPON } from './bill.js';

const short = (itemTotal: number, choice: string | null = null, hasOrdered = false) => {
  const { coupon, shipping, discount, tax, total } = makeBill(itemTotal, choice, hasOrdered);
  return [coupon?.code, shipping, discount, tax, total];
};

test('adds shipping and tax, and picks the offer that saves most', () => {
  assert.deepEqual(short(6500), ['FIRSTPURCHASE', 1500, 500, 520, 8020]);
  assert.deepEqual(short(10_000), ['STYLE10', 1500, 1000, 800, 11_300]);
  assert.deepEqual(short(15_000), ['STYLE10', 1500, 1500, 1200, 16_200]);
  assert.deepEqual(short(100_000), ['STYLE10', 1500, 2000, 8000, 107_500]);
});

test('uses the chosen offer, no offer, or the best one when the chosen one does not fit', () => {
  assert.equal(short(20_000, 'FREESHIP')[0], 'FREESHIP');
  assert.deepEqual(short(6500, NO_COUPON), [undefined, 1500, 0, 520, 8520]);
  assert.equal(short(6500, 'STYLE10')[0], 'FIRSTPURCHASE');
  assert.equal(short(6500, 'GONE')[0], 'FIRSTPURCHASE');
});

test('the first-order offer works only once', () => {
  assert.equal(short(6500, 'FIRSTPURCHASE', true)[0], undefined);
  assert.equal(makeBill(6500, null, true).offers[0]?.reason, 'Only for your first order');
});

test('says how much is missing for an offer', () => {
  assert.equal(makeBill(6500, null, false).offers[1]?.reason, 'Add $35 more to use this offer');
  assert.equal(makeBill(6550, null, false).offers[1]?.reason, 'Add $34.50 more to use this offer');
});

test('an empty cart costs nothing', () => {
  assert.deepEqual(short(0), [undefined, 0, 0, 0, 0]);
});
