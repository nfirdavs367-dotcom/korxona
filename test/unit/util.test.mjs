// Oq quti unit testlari: server/util.js dagi funksiyalarning har bir tarmog'i alohida tekshiriladi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, validBarcode, hashPassword, verifyPassword, sameSecret, maskPhone, hashToken, Bad } from '../../server/util.js';

test('normalizePhone: 9 raqam -> +998 qo\'shiladi', () => {
  assert.equal(normalizePhone('90 123 45 67'), '+998901234567');
});
test('normalizePhone: to\'liq raqam belgilar bilan', () => {
  assert.equal(normalizePhone('+998 (90) 123-45-67'), '+998901234567');
});
test('normalizePhone: boshqa davlat kodi -> null', () => {
  assert.equal(normalizePhone('+7 901 234 56 78'), null);
});
test('normalizePhone: bo\'sh va undefined -> null', () => {
  assert.equal(normalizePhone(''), null);
  assert.equal(normalizePhone(undefined), null);
});
test('validBarcode: to\'g\'ri EAN-13', () => {
  assert.equal(validBarcode('4006381333931'), true);
});
test('validBarcode: to\'g\'ri EAN-8', () => {
  assert.equal(validBarcode('96385074'), true);
});
test('validBarcode: nazorat raqami xato', () => {
  assert.equal(validBarcode('4006381333932'), false);
});
test('validBarcode: uzunlik yoki harf xato', () => {
  assert.equal(validBarcode('123456789'), false);
  assert.equal(validBarcode('40063813339A1'), false);
});
test('hashPassword/verifyPassword: to\'g\'ri va noto\'g\'ri parol', async () => {
  const h = await hashPassword('Sinov-parol1');
  assert.ok(!h.includes('Sinov-parol1'), 'parol ochiq saqlanmaydi');
  assert.equal(await verifyPassword('Sinov-parol1', h), true);
  assert.equal(await verifyPassword('boshqa-parol', h), false);
});
test('verifyPassword: buzilgan xesh -> false', async () => {
  assert.equal(await verifyPassword('x', 'tuzsiz'), false);
});
test('verifyPassword: 128 dan uzun parol -> false (scrypt chaqirilmaydi)', async () => {
  const h = await hashPassword('Sinov-parol1');
  assert.equal(await verifyPassword('a'.repeat(129), h), false);
});
test('sameSecret va maskPhone', () => {
  assert.equal(sameSecret('abc', 'abc'), true);
  assert.equal(sameSecret('abc', 'abd'), false);
  assert.equal(maskPhone('+998901234567'), '+99890 *** ** 67');
});
test('Bad: xato kodi', () => {
  assert.equal(new Bad('x').code, 400);
  assert.equal(new Bad('y', 403).code, 403);
});
test("hashToken: sessiya tokeni bazaga SHA-256 xesh ko'rinishida yoziladi", () => {
  const h = hashToken('token-123');
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, hashToken('token-123'));
});
