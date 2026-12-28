import assert from 'node:assert/strict';
import { test } from 'node:test';

import { share } from './share.js';

test('shares by weight, and the parts always add up', () => {
  assert.deepEqual(share(500, [1, 1, 1]), [167, 167, 166]);
  assert.deepEqual(share(500, [2400]), [500]);
  assert.deepEqual(share(0, [100, 300]), [0, 0]);
  assert.deepEqual(share(800, [2500, 7500]), [200, 600]);
  assert.deepEqual(share(5, []), []);
  for (let amount = 0; amount < 300; amount++) {
    const parts = share(amount, [1700, 2400, 14500, 999, 1]);
    assert.equal(parts.reduce((sum, part) => sum + part, 0), amount);
    assert.ok(parts.every((part) => part >= 0));
  }
});
