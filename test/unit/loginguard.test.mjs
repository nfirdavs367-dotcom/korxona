// Oq quti testlari: LoginGuard (server/util.js). Har bir if-tarmoq alohida test bilan qamrab olinadi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LoginGuard } from '../../server/util.js';

const T0 = 1_000_000;
test('1-yo\'l: yozuv yo\'q -> bloklanmagan', () => {
  assert.equal(new LoginGuard().blocked('+998901234567', T0), false);
});
test('2-yo\'l: xatolar max dan kam -> bloklanmagan', () => {
  const g = new LoginGuard(5, 60000);
  for (let i = 0; i < 4; i++) assert.equal(g.fail('k', T0), false);
  assert.equal(g.blocked('k', T0), false);
});
test('3-yo\'l: 5-xato -> bloklanadi', () => {
  const g = new LoginGuard(5, 60000);
  for (let i = 0; i < 4; i++) g.fail('k', T0);
  assert.equal(g.fail('k', T0), true);
  assert.equal(g.blocked('k', T0 + 59999), true);
});
test('4-yo\'l: blok muddati tugadi -> yana ruxsat', () => {
  const g = new LoginGuard(5, 60000);
  for (let i = 0; i < 5; i++) g.fail('k', T0);
  assert.equal(g.blocked('k', T0 + 60000), false);
  assert.equal(g.items.has('k'), false);
});
test('5-yo\'l: muvaffaqiyatli kirish hisobni tozalaydi', () => {
  const g = new LoginGuard(5, 60000);
  for (let i = 0; i < 4; i++) g.fail('k', T0);
  g.reset('k');
  assert.equal(g.fail('k', T0), false);
});
test('Boshqa raqam bloklanmaydi', () => {
  const g = new LoginGuard(2, 60000);
  g.fail('a', T0); g.fail('a', T0);
  assert.equal(g.blocked('a', T0), true);
  assert.equal(g.blocked('b', T0), false);
});
