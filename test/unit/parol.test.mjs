// Qora quti testlari: parol maydoni. Talab: parol uzunligi 8..128 belgi.
// Ekvivalent sinflar: [0..7] - xato, [8..128] - to'g'ri, [129..] - xato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword } from '../../server/util.js';

const p = (n) => 'a'.repeat(n);
const cases = [
  ['TC-01', 0, false, 'bo\'sh (xato sinf)'],
  ['TC-02', 7, false, 'chegara: min-1'],
  ['TC-03', 8, true, 'chegara: min'],
  ['TC-04', 9, true, 'chegara: min+1'],
  ['TC-05', 64, true, 'to\'g\'ri sinf o\'rtasi'],
  ['TC-06', 128, true, 'chegara: max'],
  ['TC-07', 129, false, 'chegara: max+1'],
  ['TC-08', 100000, false, 'juda uzun (xato sinf)'],
];
for (const [id, n, ok, note] of cases) {
  test(`${id}: ${n} belgi, ${note} -> ${ok ? 'qabul qilinadi' : 'xato xabari'}`, () => {
    assert.equal(checkPassword(p(n)) === null, ok);
  });
}
test('TC-09: parol berilmagan (undefined) -> xato xabari', () => {
  assert.notEqual(checkPassword(undefined), null);
});
