// Korxona serveri: API, sayt va Telegram bot
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Fastify from 'fastify';
import { openDb } from './db.js';
import { seedDemo } from './demo.js';
import { botUsername, createVerification, markVerified, startBot, stopBot } from './bot.js';
import { Bad, LoginGuard, hashPassword, hashToken, maskPhone, normalizePhone, sameSecret, validBarcode, verifyPassword } from './util.js';

// Render o'zining manzilini RENDER_EXTERNAL_URL orqali beradi
process.env.SITE_URL ||= process.env.RENDER_EXTERNAL_URL || '';
const COOKIE = 'korxona_sid';
const SESSION_DAYS = 30;
const DEV_CONFIRM = process.env.DEV_CONFIRM === '1';
const TONE = { olma: 'tn-g', banan: 'tn-b', pomidor: 'tn-g', sut: 'tn-b', tuxum: 'tn-y', non: 'tn-o', guruch: 'tn-s', yog: 'tn-o' };
const ROLE_OUT = { mijoz: 'mijoz', admin: 'admin', rahbar: 'rahbar', yetkazuvchi: 'courier', hisoblovchi: 'counter' };
const VEHICLE_OUT = { mototsikl: 'Mototsikl', velosiped: 'Velosiped', yengil_mashina: 'Yengil mashina', yuk_mashina: 'Yuk mashina' };
const VEHICLE_IN = { 'Yengil mashina': 'yengil_mashina', 'Yuk mashina': 'yuk_mashina' };
const ms = (d) => (d ? +d : undefined);

const db = await openDb();
if (process.env.DEMO_SEED === '1') {
  const n = await seedDemo(db);
  if (n) console.log(`Namunaviy mahsulotlar qo'shildi: ${n} ta`);
}
const app = Fastify({ logger: { level: 'warn' }, bodyLimit: 2 * 1024 * 1024 });

/* ---------- Xavfsizlik: sessiya va urinishlar cheklovi ---------- */
const hits = new Map();
const guard = new LoginGuard(); // bitta raqamga 5 xato -> 15 daqiqa blok
function limit(req, max = 15) {
  if (process.env.PGLITE) return; // sinovda bitta manzildan ko'p kirish bo'ladi
  const now = Date.now();
  const k = req.ip + req.url.split('?')[0];
  const h = hits.get(k);
  if (!h || now - h.t > 60000) { hits.set(k, { t: now, n: 1 }); return; }
  if (++h.n > max) throw new Bad("Juda ko'p urinish. Bir daqiqadan keyin qayta urinib ko'ring.", 429);
}
const cookieOf = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

async function userOf(req) {
  const t = cookieOf(req);
  if (!t) return null;
  const r = await db.q(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.is_active`,
    [hashToken(t)],
  );
  return r[0] || null;
}
async function newSession(reply, userId, q = db.q) {
  const t = randomBytes(32).toString('hex');
  await q(`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`, [userId, hashToken(t)]);
  const secure = (process.env.SITE_URL || '').startsWith('https://') ? '; Secure' : '';
  reply.header('set-cookie', `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}
const need = (u, ...roles) => {
  if (!u) throw new Bad('Avval tizimga kiring', 401);
  if (!roles.includes(u.role)) throw new Bad("Bu amal uchun ruxsat yo'q", 403);
};

/* ---------- Sayt uchun holat ---------- */
const product = (p, u) => {
  const g = p.image_url || 'box';
  return { id: 'p' + p.id, name: p.name, desc: p.description || '', price: p.price, unit: p.unit, stock: u.role === 'mijoz' ? p.sale_stock : p.stock, sale: p.sale_stock, min: p.min_stock, glyph: g, tone: TONE[g] || 'tn-s', sku: p.sku, barcode: p.barcode || '', published: p.is_published };
};
const person = (u) => ({ id: String(u.id), name: u.full_name, phone: u.phone || '', role: ROLE_OUT[u.role], vehicle: VEHICLE_OUT[u.vehicle], active: u.is_active });

async function ordersFor(u) {
  const where = u.role === 'mijoz' ? 'WHERE o.customer_id = $1' : u.role === 'yetkazuvchi' ? 'WHERE o.courier_id = $1' : '';
  const rows = await db.q(
    `SELECT o.*, p.method, p.status AS pay_status, p.receipt_no, p.card_brand, p.card_last4, p.paid_at
     FROM orders o LEFT JOIN payments p ON p.order_id = o.id ${where} ORDER BY o.created_at DESC LIMIT 500`,
    where ? [u.id] : [],
  );
  const ids = rows.map((o) => o.id);
  const items = ids.length ? await db.q(
    `SELECT i.*, p.image_url FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ANY($1::bigint[])`, [ids],
  ) : [];
  return rows.map((o) => ({
    id: o.id, uid: String(o.customer_id), name: o.recipient, phone: o.phone, address: o.address,
    items: items.filter((i) => i.order_id === o.id).map((i) => {
      const g = i.image_url || 'box';
      return { pid: 'p' + i.product_id, name: i.name, price: i.price, qty: i.qty, unit: i.unit, glyph: g, tone: TONE[g] || 'tn-s' };
    }),
    sub: o.subtotal, fee: o.delivery_fee, total: o.total, status: o.status,
    cid: o.courier_id ? String(o.courier_id) : null, step: o.delivery_step ?? -1, at: ms(o.created_at), due: ms(o.delivery_due), geo: o.delivery_lat == null ? null : { lat: Number(o.delivery_lat), lng: Number(o.delivery_lng) },
    log: { paid: ms(o.paid_at) ?? ms(o.created_at), confirmed: ms(o.confirmed_at), assigned: ms(o.assigned_at), accepted: ms(o.accepted_at), onway: ms(o.onway_at), delivered: ms(o.delivered_at), cancelled: ms(o.cancelled_at) },
    pay: { method: o.method, brand: o.card_brand, last4: o.card_last4 || '', receipt: o.receipt_no, status: o.pay_status },
  }));
}

async function stateFor(u) {
  if (!u) return { me: null, products: [], orders: [], users: [], cart: [], support: [] };
  const products = (await db.q(`SELECT * FROM products ${u.role === 'mijoz' ? 'WHERE is_active AND is_published' : ''} ORDER BY id`)).map((p) => product(p, u));
  const orders = u.role === 'hisoblovchi' ? [] : await ordersFor(u);
  let couriers = u.role === 'hisoblovchi' ? [] : (await db.q(`SELECT * FROM users WHERE role IN ('yetkazuvchi', 'hisoblovchi') ORDER BY id`)).map(person);
  if (u.role !== 'admin') couriers = couriers.filter((c) => orders.some((o) => o.cid === c.id));
  const addr = (await db.q('SELECT address FROM addresses WHERE user_id = $1 AND is_default', [u.id]))[0];
  const me = { ...person(u), address: addr?.address || '' };
  const cart = u.role === 'mijoz' ? (await db.q('SELECT product_id, qty FROM cart_items WHERE user_id = $1 ORDER BY added_at', [u.id])).map((c) => ({ pid: 'p' + c.product_id, qty: c.qty })) : [];
  let support = [];
  if (u.role === 'mijoz' || u.role === 'admin') {
    support = (await db.q(
      `SELECT m.id, m.body, m.created_at, t.customer_id, c.full_name, s.role AS sender_role
       FROM support_messages m JOIN support_threads t ON t.id = m.thread_id
       JOIN users c ON c.id = t.customer_id JOIN users s ON s.id = m.sender_id
       ${u.role === 'mijoz' ? 'WHERE t.customer_id = $1' : ''} ORDER BY m.created_at, m.id`,
      u.role === 'mijoz' ? [u.id] : [],
    )).map((m) => ({ id: m.id, uid: String(m.customer_id), name: m.full_name, from: m.sender_role === 'mijoz' ? 'mijoz' : 'admin', text: m.body, at: ms(m.created_at) }));
  }
  const moves = u.role === 'admin' || u.role === 'hisoblovchi' ? (await db.q(
    `SELECT m.id, m.delta, m.note, COALESCE(m.happened_at, m.created_at) AS at, p.name, p.unit, s.full_name
     FROM stock_movements m JOIN products p ON p.id = m.product_id LEFT JOIN users s ON s.id = m.user_id
     WHERE m.reason IN ('receive', 'issue') ${u.role === 'admin' ? '' : 'AND m.user_id = $1'} ORDER BY at DESC, m.id DESC LIMIT 100`,
    u.role === 'admin' ? [] : [u.id],
  )).map((m) => ({ id: m.id, delta: m.delta, note: m.note, at: ms(m.at), name: m.name, unit: m.unit, by: m.full_name })) : [];
  return { me, products, orders, users: [me, ...couriers.filter((c) => c.id !== me.id)], cart, support, moves };
}

const act = (path, fn) => app.post('/api' + path, async (req, reply) => {
  const u = await userOf(req);
  const extra = await fn(u, req.body || {}, req, reply);
  return { ...(await stateFor(u)), ...extra };
});
const newPassword = () => randomBytes(5).toString('hex');
const pid = (p) => { const m = String(p).match(/^p(\d+)$/); if (!m) throw new Bad('Mahsulot topilmadi'); return +m[1]; };
const int = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 0) throw new Bad("Son noto'g'ri"); return n; };

app.setErrorHandler((e, req, reply) => {
  if (e instanceof Bad) return reply.code(e.code).send({ error: e.message });
  req.log.error(e);
  return reply.code(e.statusCode || 500).send({ error: e.statusCode === 413 ? 'Fayl juda katta' : 'Serverda xatolik yuz berdi' });
});

/* ---------- Ro'yxatdan o'tish va kirish ---------- */
const adminPhone = () => normalizePhone(process.env.ADMIN_LOGIN);
async function ensureAdmin() {
  const phone = adminPhone();
  const r = await db.q(`UPDATE users SET phone = $1, login = $1, is_active = true WHERE role = 'admin' RETURNING *`, [phone]);
  if (r[0]) return r[0];
  return (await db.q(`INSERT INTO users (phone, login, password_hash, full_name, role) VALUES ($1, $1, 'env', 'Administrator', 'admin') RETURNING *`, [phone]))[0];
}

app.get('/api/state', async (req) => stateFor(await userOf(req)));

app.post('/api/auth/phone/start', async (req) => {
  limit(req);
  const v = await createVerification(db);
  const bot = botUsername();
  return { code: v.code, botUrl: bot ? `https://t.me/${bot}?start=${v.code}` : null, dev: DEV_CONFIRM };
});
app.get('/api/auth/phone/resume', async (req) => {
  const r = await db.q(
    `SELECT phone FROM phone_verifications WHERE resume_token_hash = $1 AND status = 'verified' AND expires_at > now()`,
    [hashToken(String(req.query.token || ''))],
  );
  if (!r[0]) throw new Bad("Havola eskirgan. Qaytadan boshlang.");
  return { phone: maskPhone(r[0].phone) };
});
app.get('/api/auth/phone/:code', async (req) => {
  const v = (await db.q('SELECT status, phone, expires_at FROM phone_verifications WHERE code = $1', [req.params.code]))[0];
  if (!v || v.expires_at <= new Date()) return { status: 'expired' };
  return { status: v.status, phone: v.phone ? maskPhone(v.phone) : null };
});
if (DEV_CONFIRM) {
  app.post('/api/auth/phone/:code/dev-confirm', async (req) => {
    const phone = normalizePhone(req.body?.phone);
    if (!phone) throw new Bad("Telefon raqami noto'g'ri");
    if ((await db.q('SELECT 1 FROM users WHERE phone = $1', [phone])).length) throw new Bad('Bu raqam bilan akkaunt allaqachon bor');
    const v = (await db.q(`SELECT id FROM phone_verifications WHERE code = $1 AND status = 'pending'`, [req.params.code]))[0];
    if (!v) throw new Bad('Tasdiqlash topilmadi');
    await markVerified(db, v.id, phone);
    return { ok: true };
  });
}

app.post('/api/auth/register', async (req, reply) => {
  limit(req);
  const { code, token, name, password, address } = req.body || {};
  if (String(name || '').trim().length < 2) throw new Bad('Ismingizni kiriting');
  if (String(password || '').length < 8) throw new Bad("Parol kamida 8 ta belgidan iborat bo'lsin");
  if (String(address || '').trim().length < 8) throw new Bad("Yetkazib berish manzilini to'liq kiriting");
  const hash = await hashPassword(password);
  const id = await db.tx(async (q) => {
    const v = (await q(
      `SELECT * FROM phone_verifications WHERE ${token ? 'resume_token_hash' : 'code'} = $1 AND status = 'verified' AND expires_at > now() FOR UPDATE`,
      [token ? hashToken(token) : String(code)],
    ))[0];
    if (!v) throw new Bad('Avval telefon raqamni tasdiqlang');
    if ((await q('SELECT 1 FROM users WHERE phone = $1', [v.phone])).length) throw new Bad('Bu raqam bilan akkaunt allaqachon bor');
    const u = (await q(
      `INSERT INTO users (phone, phone_verified_at, telegram_id, password_hash, full_name) VALUES ($1, now(), $2, $3, $4) RETURNING id`,
      [v.phone, v.telegram_id, hash, name.trim()],
    ))[0];
    await q('INSERT INTO addresses (user_id, address, is_default) VALUES ($1, $2, true)', [u.id, address.trim()]);
    await q(`UPDATE phone_verifications SET status = 'used' WHERE id = $1`, [v.id]);
    return u.id;
  });
  await newSession(reply, id);
  return stateFor((await db.q('SELECT * FROM users WHERE id = $1', [id]))[0]);
});

app.post('/api/auth/login', async (req, reply) => {
  limit(req);
  const phone = normalizePhone(req.body?.phone);
  if (phone && guard.blocked(phone)) throw new Bad("Ko'p marta noto'g'ri parol kiritildi. Hisob 15 daqiqaga bloklandi.", 429);
  const fail = () => {
    if (phone && guard.fail(phone)) return new Bad("Ko'p marta noto'g'ri parol kiritildi. Hisob 15 daqiqaga bloklandi.", 429);
    return new Bad("Telefon raqam yoki parol noto'g'ri", 401);
  };
  const password = String(req.body?.password || '');
  // Admin .env dagi ADMIN_LOGIN (telefon) va ADMIN_PASSWORD bilan kiradi
  if (phone && phone === adminPhone()) {
    const P = process.env.ADMIN_PASSWORD;
    if (!P || !sameSecret(password, P)) throw fail();
    guard.reset(phone);
    const a = await ensureAdmin();
    await newSession(reply, a.id);
    return stateFor(a);
  }
  const u = phone && (await db.q('SELECT * FROM users WHERE phone = $1 AND is_active', [phone]))[0];
  if (!u || !(await verifyPassword(password, u.password_hash))) throw fail();
  guard.reset(phone);
  await newSession(reply, u.id);
  return stateFor(u);
});

app.post('/api/auth/logout', async (req, reply) => {
  const t = cookieOf(req);
  if (t) await db.q('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [hashToken(t)]);
  reply.header('set-cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return stateFor(null);
});

/* ---------- Mijoz ---------- */
act('/cart', async (u, b) => {
  need(u, 'mijoz');
  const id = pid(b.pid), qty = int(b.qty);
  const p = (await db.q('SELECT sale_stock FROM products WHERE id = $1 AND is_active AND is_published', [id]))[0];
  if (!p) throw new Bad('Mahsulot topilmadi');
  const n = Math.min(qty, p.sale_stock);
  if (n <= 0) await db.q('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [u.id, id]);
  else await db.q(`INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, $3) ON CONFLICT (user_id, product_id) DO UPDATE SET qty = $3`, [u.id, id, n]);
});

act('/orders', async (u, b) => {
  need(u, 'mijoz');
  const phone = normalizePhone(b.phone) || u.phone;
  const address = String(b.address || '').trim();
  if (address.length < 8) throw new Bad("Yetkazib berish manzilini to'liq kiriting");
  if (!['card', 'payme', 'click'].includes(b.method)) throw new Bad("To'lov usuli noto'g'ri");
  const lat = b.lat == null ? null : Number(b.lat), lng = b.lng == null ? null : Number(b.lng);
  if (lat !== null && (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180))) throw new Bad("GPS joylashuvi noto'g'ri");
  const id = await db.tx(async (q) => {
    const lines = await q(
      `SELECT c.qty, p.* FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = $1 ORDER BY p.id FOR UPDATE OF p`, [u.id],
    );
    if (!lines.length) throw new Bad("Savat bo'sh");
    for (const l of lines) {
      if (!l.is_published || !l.is_active) throw new Bad(`${l.name} hozir sotuvda emas`);
      if (l.qty > l.sale_stock) throw new Bad(`${l.name}: sotuvda ${l.sale_stock} ${l.unit} qoldi`);
    }
    const sub = lines.reduce((t, l) => t + l.price * l.qty, 0);
    const fee = (await q('SELECT delivery_fee FROM company'))[0]?.delivery_fee ?? 12000;
    const o = (await q(
      `INSERT INTO orders (customer_id, recipient, phone, address, subtotal, delivery_fee, delivery_lat, delivery_lng) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, total`,
      [u.id, u.full_name, phone, address, sub, fee, lat, lng],
    ))[0];
    for (const l of lines) {
      await q('INSERT INTO order_items (order_id, product_id, name, unit, price, qty) VALUES ($1, $2, $3, $4, $5, $6)', [o.id, l.id, l.name, l.unit, l.price, l.qty]);
      await q('UPDATE products SET stock = stock - $2, sale_stock = sale_stock - $2 WHERE id = $1', [l.id, l.qty]);
      await q(`INSERT INTO stock_movements (product_id, delta, reason, order_id, user_id) VALUES ($1, $2, 'order', $3, $4)`, [l.id, -l.qty, o.id, u.id]);
    }
    const last4 = /^\d{4}$/.test(b.last4 || '') ? b.last4 : null;
    // To'lov hozircha namunaviy: Payme va Click ulangach shu yer almashtiriladi
    await q(
      `INSERT INTO payments (order_id, method, status, amount, receipt_no, card_brand, card_last4, paid_at) VALUES ($1, $2, 'paid', $3, $4, $5, $6, now())`,
      [o.id, b.method, o.total, 'CH-' + String(o.id).padStart(6, '0'), b.method === 'card' ? b.brand || null : null, last4],
    );
    await q('DELETE FROM cart_items WHERE user_id = $1', [u.id]);
    return o.id;
  });
  return { id };
});

// GPS koordinatasidan manzil matni: OpenStreetMap Nominatim
app.get('/api/geo/reverse', async (req) => {
  need(await userOf(req), 'mijoz');
  limit(req, 10);
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) throw new Bad("GPS joylashuvi noto'g'ri");
  if (process.env.PGLITE) return { address: 'Andijon sh., sinov manzili ' + lat.toFixed(2) };
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=uz`, {
    headers: { 'user-agent': 'Korxona/1.0 (buyurtma manzili)' }, signal: AbortSignal.timeout(6000),
  }).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => null) : null;
  if (!d?.display_name) throw new Bad('Manzil matni topilmadi. Uni qo\'lda yozing.', 502);
  return { address: d.display_name };
});

act('/orders/:id/cancel', async (u, b, req) => {
  need(u, 'mijoz', 'admin');
  const id = int(req.params.id);
  await db.tx(async (q) => {
    const o = (await q('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]))[0];
    if (!o || (u.role === 'mijoz' && o.customer_id !== u.id)) throw new Bad('Buyurtma topilmadi', 404);
    const can = u.role === 'mijoz' ? ['review', 'confirmed'] : ['review'];
    if (!can.includes(o.status)) throw new Bad('Bu buyurtmani bekor qilib bo\'lmaydi');
    await q(`UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2 WHERE id = $1`, [id, u.id]);
    await q(`UPDATE payments SET status = 'refunded', refunded_at = now() WHERE order_id = $1`, [id]);
    for (const i of await q('SELECT product_id, qty FROM order_items WHERE order_id = $1', [id])) {
      await q('UPDATE products SET stock = stock + $2, sale_stock = sale_stock + CASE WHEN is_published THEN $2 ELSE 0 END WHERE id = $1', [i.product_id, i.qty]);
      await q(`INSERT INTO stock_movements (product_id, delta, reason, order_id, user_id) VALUES ($1, $2, 'cancel', $3, $4)`, [i.product_id, i.qty, id, u.id]);
    }
  });
});

async function sendSupport(customerId, senderId, text) {
  const body = String(text || '').trim();
  if (!body || body.length > 4000) throw new Bad("Xabar bo'sh yoki juda uzun");
  await db.tx(async (q) => {
    const t = (await q(
      `INSERT INTO support_threads (customer_id) VALUES ($1)
       ON CONFLICT (customer_id) DO UPDATE SET last_message_at = now(), status = 'open' RETURNING id`, [customerId],
    ))[0];
    await q('INSERT INTO support_messages (thread_id, sender_id, body) VALUES ($1, $2, $3)', [t.id, senderId, body]);
  });
}
act('/support', async (u, b) => { need(u, 'mijoz'); await sendSupport(u.id, u.id, b.text); });

/* ---------- Admin ---------- */
act('/support/:uid', async (u, b, req) => { need(u, 'admin'); await sendSupport(int(req.params.uid), u.id, b.text); });

act('/orders/:id/confirm', async (u, b, req) => {
  need(u, 'admin');
  const r = await db.q(`UPDATE orders SET status = 'confirmed', confirmed_at = now() WHERE id = $1 AND status = 'review' RETURNING id`, [int(req.params.id)]);
  if (!r.length) throw new Bad('Buyurtmani tasdiqlab bo\'lmaydi');
});
act('/orders/:id/assign', async (u, b, req) => {
  need(u, 'admin');
  const due = new Date(b.due);
  if (Number.isNaN(+due) || due <= new Date()) throw new Bad('Yetkazish muddati kelajakdagi vaqt bo\'lishi kerak');
  const r = await db.q(
    `UPDATE orders o SET courier_id = $2, delivery_step = 0, assigned_at = now(), delivery_due = $3
     FROM payments p
     WHERE o.id = $1 AND p.order_id = o.id AND p.status = 'paid' AND o.status = 'confirmed' AND COALESCE(o.delivery_step, 0) <= 0 RETURNING o.id`,
    [int(req.params.id), int(b.cid), due],
  );
  if (!r.length) throw new Bad('Yetkazuvchi tayinlab bo\'lmaydi');
});
act('/products', async (u, b) => {
  need(u, 'admin');
  const name = String(b.name || '').trim();
  if (name.length < 2) throw new Bad('Mahsulot nomini kiriting');
  if (!(Number(b.price) > 0)) throw new Bad("Narxni so'mda kiriting");
  if ((await db.q('SELECT 1 FROM products WHERE lower(name) = lower($1)', [name])).length) throw new Bad('Bunday mahsulot allaqachon bor');
  const barcode = String(b.barcode || '').trim();
  if (!validBarcode(barcode)) throw new Bad("Shtrix-kod noto'g'ri");
  const same = (await db.q('SELECT name FROM products WHERE barcode = $1', [barcode]))[0];
  if (same) throw new Bad('Bu shtrix-kod bilan mahsulot bor: ' + same.name);
  const next = (await db.q(`SELECT coalesce(max(substring(sku from 3)::int), 0) + 1 AS n FROM products`))[0].n;
  await db.q(
    `INSERT INTO products (sku, name, unit, price, min_stock, barcode) VALUES ($1, $2, $3, $4, $5, $6)`,
    ['P-' + String(next).padStart(3, '0'), name, String(b.unit || 'dona').slice(0, 20), Math.round(b.price), int(b.min), barcode],
  );
});
// Admin ombordagi miqdordan mijozlarga qancha chiqarishni belgilaydi va rasm yuklaydi
act('/products/:id/publish', async (u, b, req) => {
  need(u, 'admin');
  const id = pid(req.params.id);
  if (b.published !== true) {
    await db.q('UPDATE products SET is_published = false, sale_stock = 0 WHERE id = $1', [id]);
    return;
  }
  const qty = int(b.qty);
  const img = String(b.image || '').startsWith('data:image/') ? b.image : null;
  const p = (await db.q('SELECT stock, image_url FROM products WHERE id = $1', [id]))[0];
  if (!p) throw new Bad('Mahsulot topilmadi', 404);
  if (qty < 1 || qty > p.stock) throw new Bad(`Miqdor 1 dan ${p.stock} gacha bo'lishi kerak`);
  if (!img && !p.image_url) throw new Bad('Mahsulot rasmini yuklang');
  await db.q('UPDATE products SET is_published = true, sale_stock = $2, image_url = COALESCE($3, image_url) WHERE id = $1', [id, qty, img]);
});

/* ---------- Hisoblovchi ---------- */
act('/stock', async (u, b) => {
  need(u, 'hisoblovchi');
  const qty = int(b.qty);
  if (!qty) throw new Bad('Miqdorni kiriting');
  if (!['in', 'out'].includes(b.kind)) throw new Bad('Harakat turi noto\'g\'ri');
  const at = new Date(b.at);
  if (Number.isNaN(+at) || +at > Date.now() + 60000) throw new Bad("Sana va vaqt noto'g'ri");
  const note = String(b.note || '').trim().slice(0, 500) || null;
  await db.tx(async (q) => {
    const p = (await q('SELECT id, stock, unit FROM products WHERE barcode = $1 FOR UPDATE', [String(b.barcode || '')]))[0];
    if (!p) throw new Bad("Bu mahsulot bazada yo'q. Admin avval uni e'lon qilishi kerak.");
    const delta = b.kind === 'in' ? qty : -qty;
    if (p.stock + delta < 0) throw new Bad(`Omborda ${p.stock} ${p.unit} bor`);
    await q('UPDATE products SET stock = stock + $2, sale_stock = LEAST(sale_stock, stock + $2) WHERE id = $1', [p.id, delta]);
    await q('INSERT INTO stock_movements (product_id, delta, reason, user_id, note, happened_at) VALUES ($1, $2, $3, $4, $5, $6)', [p.id, delta, b.kind === 'in' ? 'receive' : 'issue', u.id, note, at]);
  });
});

act('/couriers', async (u, b) => {
  need(u, 'admin');
  const phone = normalizePhone(b.phone);
  if (!phone) throw new Bad('Telefon +998 bilan 12 ta raqam bo\'lsin');
  if ((await db.q('SELECT 1 FROM users WHERE phone = $1', [phone])).length) throw new Bad('Bu raqam band');
  // Raqamni admin tasdiqlaydi: Telegram bot kerak emas. Parol bir marta ko'rsatiladi.
  const password = newPassword();
  const counter = b.role === 'counter';
  const vehicle = VEHICLE_IN[b.vehicle];
  if (!counter && !vehicle) throw new Bad('Transport turini tanlang');
  await db.q(
    `INSERT INTO users (phone, phone_verified_at, password_hash, full_name, role, vehicle) VALUES ($1, now(), $2, $3, $4, $5)`,
    [phone, await hashPassword(password), String(b.name || '').trim(), counter ? 'hisoblovchi' : 'yetkazuvchi', counter ? null : vehicle],
  );
  return { credentials: { name: b.name, phone, password } };
});
act('/couriers/:id/password', async (u, b, req) => {
  need(u, 'admin');
  const password = String(b.password || '');
  if (password.length < 8) throw new Bad("Parol kamida 8 ta belgidan iborat bo'lsin");
  const id = int(req.params.id);
  const r = await db.q(`UPDATE users SET password_hash = $2 WHERE id = $1 AND role IN ('yetkazuvchi', 'hisoblovchi') RETURNING id`, [id, await hashPassword(password)]);
  if (!r[0]) throw new Bad('Xodim topilmadi', 404);
  await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
});

// Akkaunt o'chiriladi, lekin buyurtma va ombor tarixida ismi qoladi; raqam bo'shaydi
act('/couriers/:id/delete', async (u, b, req) => {
  need(u, 'admin');
  const id = int(req.params.id);
  await db.tx(async (q) => {
    const busy = await q(`SELECT 1 FROM orders WHERE courier_id = $1 AND status IN ('confirmed', 'onway') LIMIT 1`, [id]);
    if (busy.length) throw new Bad('Bu yetkazuvchida faol yetkazish bor. Avval u tugashi kerak.');
    const r = await q(
      `UPDATE users SET is_active = false, phone = NULL, login = 'deleted-' || id, telegram_id = NULL
       WHERE id = $1 AND role IN ('yetkazuvchi', 'hisoblovchi') AND is_active RETURNING id`, [id],
    );
    if (!r[0]) throw new Bad('Xodim topilmadi', 404);
    await q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
  });
});

// Yetkazuvchi va hisoblovchi o'z parolini almashtiradi
act('/auth/password', async (u, b, req) => {
  need(u, 'yetkazuvchi', 'hisoblovchi');
  limit(req, 8);
  if (!(await verifyPassword(String(b.current || ''), u.password_hash))) throw new Bad("Joriy parol noto'g'ri");
  const next = String(b.next || '');
  if (next.length < 8) throw new Bad("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
  await db.q('UPDATE users SET password_hash = $2 WHERE id = $1', [u.id, await hashPassword(next)]);
  await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND token_hash <> $2 AND revoked_at IS NULL', [u.id, hashToken(cookieOf(req))]);
});

/* ---------- Yetkazuvchi ---------- */
act('/orders/:id/advance', async (u, b, req) => {
  need(u, 'yetkazuvchi');
  const r = await db.q(
    `UPDATE orders SET
       delivery_step = delivery_step + 1,
       accepted_at  = CASE WHEN delivery_step = 0 THEN now() ELSE accepted_at END,
       onway_at     = CASE WHEN delivery_step = 1 THEN now() ELSE onway_at END,
       delivered_at = CASE WHEN delivery_step = 2 THEN now() ELSE delivered_at END,
       status = CASE delivery_step WHEN 1 THEN 'onway'::order_status WHEN 2 THEN 'delivered'::order_status ELSE status END
     WHERE id = $1 AND courier_id = $2 AND delivery_step < 3 AND status <> 'cancelled' RETURNING id`,
    [int(req.params.id), u.id],
  );
  if (!r.length) throw new Bad('Holatni yangilab bo\'lmaydi');
});

/* ---------- Sayt ---------- */
app.get('/health', async () => ({ ok: true }));
app.get('/', async (req, reply) => {
  try {
    return reply.type('text/html; charset=utf-8').send(readFileSync(join(import.meta.dirname, '..', 'dist', 'index.html')));
  } catch {
    return reply.code(503).type('text/plain; charset=utf-8').send('Avval saytni yig\'ing: npm run build');
  }
});

// Admin raqami band bo'lishi uchun darhol yoziladi: bu raqam bilan mijoz ro'yxatdan o'ta olmaydi
if (adminPhone()) await ensureAdmin();
await startBot(db, app.log);
const port = Number(process.env.PORT) || 4000;
await app.listen({ port, host: process.env.HOST || '127.0.0.1' });
console.log(`Korxona ishga tushdi: http://localhost:${port}`);

// Render bepul tarifi 15 daqiqa so'rov bo'lmasa uxlaydi: server o'zini har 10 daqiqada chaqiradi
if (process.env.RENDER_EXTERNAL_URL) {
  setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL + '/health').catch(() => {}), 10 * 60 * 1000).unref();
}

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await stopBot(); process.exit(0); });
