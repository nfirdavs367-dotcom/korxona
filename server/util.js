import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const sc = promisify(scrypt);

export const hashToken = (t) => createHash('sha256').update(t).digest('hex');

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + (await sc(pw, salt, 64)).toString('hex');
}
export async function verifyPassword(pw, stored) {
  const [salt, key] = String(stored).split(':');
  if (!salt || !key || String(pw).length > 128) return false; // juda uzun parol scrypt'ga berilmaydi
  return timingSafeEqual(await sc(pw, Buffer.from(salt, 'hex'), 64), Buffer.from(key, 'hex'));
}
export function sameSecret(a, b) {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
}

// +998XXXXXXXXX ko'rinishiga keltiradi, noto'g'ri bo'lsa null
export function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  return /^998\d{9}$/.test(d) ? '+' + d : null;
}
// Parol qoidasi: xato bo'lsa xabar, to'g'ri bo'lsa null qaytaradi
export const PW_MIN = 8, PW_MAX = 128;
export function checkPassword(pw, label = 'Parol') {
  const n = String(pw ?? '').length;
  if (n < PW_MIN) return `${label} kamida ${PW_MIN} ta belgidan iborat bo'lsin`;
  if (n > PW_MAX) return `${label} ${PW_MAX} ta belgidan oshmasin`;
  return null;
}
// EAN-13 va EAN-8: oxirgi raqam nazorat raqami
export function validBarcode(c) {
  if (!/^(\d{8}|\d{13})$/.test(c)) return false;
  const d = [...c].map(Number);
  const chk = d.pop();
  const sum = d.reverse().reduce((t, x, i) => t + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === chk;
}
export const maskPhone = (p) => p.slice(0, 6) + ' *** ** ' + p.slice(-2);

export class Bad extends Error {
  constructor(msg, code = 400) { super(msg); this.code = code; }
}

// Bitta telefon raqam bo'yicha ketma-ket xato kirishlarni sanaydi.
// `max` ta xatodan keyin raqam `lockMs` davomida bloklanadi (IP almashtirib parol tanlashdan himoya).
export class LoginGuard {
  constructor(max = 5, lockMs = 15 * 60 * 1000) {
    this.max = max;
    this.lockMs = lockMs;
    this.items = new Map();
  }
  blocked(key, now = Date.now()) {
    const e = this.items.get(key);
    if (!e || !e.until) return false;
    if (now >= e.until) { this.items.delete(key); return false; }
    return true;
  }
  fail(key, now = Date.now()) {
    const e = this.items.get(key) || { n: 0, until: 0 };
    e.n += 1;
    if (e.n >= this.max) { e.until = now + this.lockMs; e.n = 0; }
    this.items.set(key, e);
    return e.until > now;
  }
  reset(key) { this.items.delete(key); }
}
