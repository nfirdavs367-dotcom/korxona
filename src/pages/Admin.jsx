import { useRef, useState } from 'react';
import { Glyph, Icon, vehicleIcon } from '../icons.jsx';
import { useStore } from '../store.jsx';
import { AdminShell, BackLink, Badge, DueText, Empty, Field, Link, MapLinks, Modal, PhoneInput } from '../ui.jsx';
import { CameraScanner } from '../scanner.jsx';
import { STATUS, STEPS, UNITS, VEHICLES, fdate, fday, flong, pack, payLabel, pname, sku, som, stockState, validBarcode } from '../data.js';
import { MovesTable } from './Counter.jsx';
import { PdfButton } from './Customer.jsx';
import { go } from '../router.js';

const isLow = (p) => stockState(p) !== 'ok';
const stockBadge = (p) => (isLow(p) ? <span className="bdg b-err">Zaxira kam</span> : <span className="bdg b-ok">Yetarli</span>);
const pubBadge = (p) => (p.published ? <span className="bdg b-ok">Mijozlarda</span> : <span className="bdg b-gray">Yashirin</span>);
const payBadge = (o) => <span className={'bdg ' + (o.pay.status === 'paid' ? 'b-ok' : 'b-err')}>{o.pay.status === 'paid' ? "To'langan" : 'Qaytarilgan'}</span>;
const pct = (p) => Math.min(100, Math.round((p.stock / Math.max(1, p.min * 3)) * 100));
const barCls = (p) => (stockState(p) === 'out' || stockState(p) === 'low' ? 'low' : 'ok');

/* ---------- Boshqaruv paneli ---------- */
export function Dashboard() {
  const { s } = useStore();
  const now = Date.now();
  const pend = s.orders.filter((o) => o.status === 'review').length;
  const onway = s.orders.filter((o) => o.status === 'onway').length;
  const week = s.orders.filter((o) => now - o.at < 7 * 864e5).length;
  const low = s.products.filter(isLow).length;
  const recent = [...s.orders].sort((x, y) => y.at - x.at).slice(0, 5);
  const stats = [
    ['Jami buyurtmalar', s.orders.length, 'list', 't-blue', <div className="xs muted">Shu hafta: {week} ta yangi</div>],
    ['Yangi buyurtmalar', pend, 'clock', 't-warn', <Link to="admin-orders" className="xs lnk">Tasdiqlash kutilmoqda</Link>],
    ['Zaxirasi kam mahsulotlar', low, 'alert', 't-err', <Link to="admin-inventory" className="xs lnk">Ombor nazoratiga o'tish</Link>],
    ['Faol yetkazuvchilar', s.users.filter((u) => u.role === 'courier').length, 'truck', 't-ok', <div className="xs muted">Hozir yo'lda: {onway} ta</div>],
  ];
  return (
    <AdminShell active="admin">
      <div className="pg-h wrapm">
        <div className="col" style={{ gap: 4 }}><h1 className="h1">Boshqaruv paneli</h1><p className="muted p0">{flong(now)} — bugungi umumiy holat</p></div>
        <Link to="admin-products-new" className="btn btn-p"><Icon n="plus" sm />Yangi mahsulot</Link>
      </div>
      <div className="g4 stats">
        {stats.map(([t, v, ic, tone, foot]) => (
          <div key={t} className="card stat"><div className="row"><span className="muted b sm">{t}</span><span className="sp" /><span className={'ico ' + tone}><Icon n={ic} /></span></div><div className="n">{v}</div>{foot}</div>
        ))}
      </div>
      <section className="card tw">
        <div className="ch"><h2 className="h3 p0">Oxirgi buyurtmalar</h2><Link to="admin-orders" className="btn btn-s btn-sm">Barchasini ko'rish</Link></div>
        <div className="scrollx">
          <table className="tbl">
            <thead><tr><th>ID</th><th>Mijoz</th><th className="hm">Sana</th><th>Holat</th><th className="r">Jami summa</th></tr></thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}><td><Link to={'admin-order-' + o.id} className="lnk">#{o.id}</Link></td><td>{o.name}</td><td className="hm">{fday(o.at)}</td><td><Badge status={o.status} /></td><td className="r b nowrap">{som(o.total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}

function OrdersTable({ list }) {
  const { s } = useStore();
  return (
    <table className="tbl">
      <thead><tr><th>Buyurtma</th><th>Mijoz</th><th className="hm">Sana</th><th className="r">Summa</th><th>Holat</th><th>To'lov</th><th className="hm">Yetkazuvchi</th><th /></tr></thead>
      <tbody>
        {list.map((o) => {
          const c = o.cid && s.users.find((u) => u.id === o.cid);
          return (
            <tr key={o.id}>
              <td className="b">#{o.id}</td><td>{o.name}</td><td className="hm muted nowrap">{fdate(o.at)}</td>
              <td className="r nowrap b">{som(o.total)}</td><td><Badge status={o.status} /></td><td>{payBadge(o)}</td>
              <td className="hm">{c ? c.name : <span className="muted">—</span>}</td>
              <td><div className="act"><Link to={'admin-order-' + o.id} className="btn btn-s btn-sm">Ochish</Link></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------- Mahsulotlar ---------- */
export function Products({ children }) {
  const { s } = useStore();
  const [q, setQ] = useState('');
  const list = s.products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <AdminShell active="admin-products">
      <div className="pg-h wrapm"><div className="col" style={{ gap: 4 }}><h1 className="h1">Mahsulotlar</h1><p className="muted p0">Katalogdagi barcha mahsulotlar va ombordagi miqdori.</p></div><Link to="admin-products-new" className="btn btn-p"><Icon n="plus" sm />Yangi mahsulot e'lon qilish</Link></div>
      <section className="card tw">
        <div className="ch" style={{ padding: '12px 24px' }}><div className="srch" style={{ maxWidth: 360 }}><span className="lead-ic"><Icon n="search" /></span><input className="inp" type="search" aria-label="Mahsulot qidirish" placeholder="Mahsulot qidirish" value={q} onChange={(e) => setQ(e.target.value)} /></div><span className="muted sm nowrap">{s.products.length} ta mahsulot</span></div>
        <div className="scrollx">
          <table className="tbl">
            <thead><tr><th className="hm">ID</th><th className="hm">Shtrix-kod</th><th>Nomi</th><th className="r">Narxi</th><th className="r">Ombordagi miqdor</th><th className="r">Mijozlarga</th><th className="r hm">Minimal miqdor</th><th>Holat</th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td className="muted hm">{sku(p)}</td>
                  <td className="muted hm nowrap">{p.barcode || '—'}</td>
                  <td><div className="row" style={{ gap: 12 }}><span className={'th s ' + p.tone} style={{ width: 32, height: 32 }}><Glyph g={p.glyph} /></span><span className="b nowrap">{pname(p)}</span></div></td>
                  <td className="r nowrap">{som(p.price)}</td>
                  <td className="r b" style={isLow(p) ? { color: 'var(--err-t)' } : null}>{p.stock}</td>
                  <td className="r">{p.sale}</td>
                  <td className="r muted hm">{p.min}</td>
                  <td>{pubBadge(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="muted pad p0 center">{s.products.length ? 'Mahsulot topilmadi.' : "Hali mahsulot yo'q. Birinchi mahsulotni qo'shing."}</p>}
        </div>
      </section>
      {children}
    </AdminShell>
  );
}

// Rasm bazada data URL sifatida saqlanadi: kartochkani to'ldirishga yetadigan, lekin yengil o'lchamda
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

export function ProductNew() {
  const { s, a } = useStore();
  const [f, setF] = useState({ barcode: '', name: '', price: '', unit: 'dona', min: '' });
  const [er, setEr] = useState({});
  const [cam, setCam] = useState(false);
  const [check, setCheck] = useState(false);
  const nameRef = useRef(null);
  const close = () => go('admin-products');
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };
  const num = (v) => +String(v).replace(/\s/g, '');
  const codeError = (c) => {
    if (!c) return 'Shtrix-kodni kiriting';
    if (!validBarcode(c)) return "Shtrix-kod noto'g'ri. Qayta skanerlang.";
    const same = s.products.find((p) => p.barcode === c);
    return same ? 'Bu kod bilan mahsulot bor: ' + same.name : '';
  };
  // Skaner kodni yozib Enter bosadi: keyingi maydonga o'tamiz
  const scanned = (code) => {
    const c = code.trim();
    setF((x) => ({ ...x, barcode: c }));
    setCam(false);
    const e = codeError(c);
    setEr((x) => ({ ...x, barcode: e }));
    if (!e) nameRef.current?.focus();
  };
  const review = () => {
    const x = {};
    const ce = codeError(f.barcode.trim());
    if (ce) x.barcode = ce;
    if (f.name.trim().length < 2) x.name = 'Mahsulot nomini kiriting';
    else if (s.products.some((p) => p.name.toLowerCase() === f.name.trim().toLowerCase())) x.name = 'Bunday mahsulot allaqachon bor';
    if (!(num(f.price) > 0)) x.price = "Narxni so'mda kiriting";
    if (f.min === '' || !(num(f.min) >= 0)) x.min = 'Minimal miqdorni kiriting';
    if (Object.keys(x).length) { setEr(x); return; }
    setCheck(true);
  };
  const save = async () => {
    const ok = await a.addProduct({ barcode: f.barcode.trim(), name: f.name.trim(), price: Math.round(num(f.price)), unit: f.unit, min: Math.round(num(f.min)) });
    if (!ok) { setCheck(false); return; }
    a.notify('ok', "Mahsulot bazaga qo'shildi", 'Endi hisoblovchi uni skanerlab miqdorini kiritadi');
    close();
  };
  if (check) {
    return (
      <Products>
        <Modal title="Ma'lumotni tasdiqlang" onClose={close} foot={<><button type="button" className="btn btn-s" onClick={() => setCheck(false)}>Orqaga</button><button type="button" className="btn btn-p" onClick={save}><Icon n="check" sm />Tasdiqlash</button></>}>
          <div className="creds">
            <div className="kv sm"><span className="k">Shtrix-kod</span><span className="b">{f.barcode.trim()}</span></div>
            <div className="kv sm"><span className="k">Nomi</span><span className="b">{f.name.trim()}</span></div>
            <div className="kv sm"><span className="k">Narxi</span><span className="b">{som(num(f.price))} / {pack(f.unit)}</span></div>
            <div className="kv sm"><span className="k">Minimal miqdor</span><span className="b">{num(f.min)} {f.unit}</span></div>
          </div>
          <p className="muted sm p0">Tasdiqlagach mahsulot bazaga yoziladi. Miqdorni hisoblovchi kiritadi, mijozlarga esa Ombor nazoratidan chiqarasiz.</p>
        </Modal>
      </Products>
    );
  }
  return (
    <Products>
      <Modal title="Yangi mahsulot e'lon qilish" onClose={close} foot={<><button type="button" className="btn btn-s" onClick={close}>Bekor qilish</button><button type="button" className="btn btn-p" onClick={review}>E'lon qilish</button></>}>
        <Field id="np-code" label="Shtrix-kod" help="Skaner bilan o'qiting, kamerani oching yoki qo'lda yozing" error={er.barcode}>
          <div className="code-row">
            <input id="np-code" className={'inp' + (er.barcode ? ' err' : '')} value={f.barcode} onChange={set('barcode')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scanned(f.barcode); } }} inputMode="numeric" placeholder="4780000000000" autoComplete="off" autoFocus />
            <button type="button" className="btn btn-s" onClick={() => setCam(!cam)} aria-pressed={cam}><Icon n="camera" sm />Kamera</button>
          </div>
        </Field>
        {cam && <CameraScanner onResult={scanned} onClose={() => setCam(false)} />}
        <Field id="np-name" label="Nomi" error={er.name}><input id="np-name" ref={nameRef} className={'inp' + (er.name ? ' err' : '')} value={f.name} onChange={set('name')} placeholder="Mahsulot nomi" /></Field>
        <div className="two">
          <Field id="np-price" label="Narxi (so'm)" error={er.price}><input id="np-price" className={'inp' + (er.price ? ' err' : '')} value={f.price} onChange={set('price')} inputMode="numeric" placeholder="0" /></Field>
          <Field id="np-unit" label="O'lchov birligi"><select id="np-unit" className="inp" value={f.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
        </div>
        <Field id="np-min" label="Minimal miqdori" help={'Ombordagi miqdor shu qiymatga yetganda "Zaxira kam" belgisi chiqadi.'} error={er.min}><input id="np-min" className={'inp' + (er.min ? ' err' : '')} value={f.min} onChange={set('min')} inputMode="numeric" placeholder="0" /></Field>
      </Modal>
    </Products>
  );
}

/* ---------- Ombor ---------- */
function PublishModal({ p, onClose }) {
  const { a } = useStore();
  const [qty, setQty] = useState(String(p.sale || p.stock));
  const [img, setImg] = useState('');
  const [er, setEr] = useState({});
  const has = p.glyph !== 'box' || !!img;
  const take = async (file) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) { setEr({ ...er, img: 'Faqat PNG yoki JPG rasm tanlang' }); return; }
    if (file.size > 2 * 1024 * 1024) { setEr({ ...er, img: 'Rasm hajmi 2 MB dan oshmasin' }); return; }
    try { setImg(await shrink(file)); setEr({ ...er, img: '' }); } catch (e) { setEr({ ...er, img: "Rasmni o'qib bo'lmadi" }); }
  };
  const save = async () => {
    const n = Number(qty);
    const x = {};
    if (!Number.isInteger(n) || n < 1 || n > p.stock) x.qty = '1 dan ' + p.stock + ' gacha kiriting';
    if (!has) x.img = 'Mijozlarga chiqarish uchun rasm yuklang';
    if (Object.keys(x).length) { setEr(x); return; }
    if (!(await a.publish(p.id, { published: true, qty: n, image: img }))) return;
    a.notify('ok', 'Mijozlarga chiqarildi', p.name + ' · ' + n + ' ' + p.unit);
    onClose();
  };
  return (
    <Modal title="Mijozlarga chiqarish" onClose={onClose} foot={<><button type="button" className="btn btn-s" onClick={onClose}>Bekor qilish</button><button type="button" className="btn btn-p" onClick={save}>Chiqarish</button></>}>
      <div className="kv sm"><span className="k">Nomi</span><span className="b">{p.name}</span></div>
      <div className="kv sm"><span className="k">Omborda bor</span><span className="b">{p.stock} {p.unit}</span></div>
      <div className="kv sm"><span className="k">Narxi</span><span className="b">{som(p.price)} / {pack(p.unit)}</span></div>
      <Field id="pb-qty" label={'Mijozlarga taqdim qilinadigan miqdor (' + p.unit + ')'} error={er.qty}><input id="pb-qty" className={'inp' + (er.qty ? ' err' : '')} value={qty} onChange={(e) => { setQty(e.target.value); setEr({ ...er, qty: '' }); }} inputMode="numeric" autoFocus /></Field>
      <div className="fld"><span className="lbl">Mahsulot rasmi</span>
        <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files[0]); }}>
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => take(e.target.files[0])} />
          {img || p.glyph.startsWith('data:') ? <img src={img || p.glyph} alt="Mahsulot rasmi" className="drop-img" /> : <Icon n="upload" />}
          <div><span className="lnk">Rasmni tanlang</span> yoki shu yerga tashlang</div>
          <span className="xs">PNG yoki JPG, 2 MB gacha</span>
        </label>
        {er.img && <span className="help err" role="alert"><Icon n="alert" sm />{er.img}</span>}
      </div>
    </Modal>
  );
}

export function Inventory() {
  const { s, a } = useStore();
  const [pub, setPub] = useState(null);
  const list = [...s.products].sort((x, y) => isLow(y) - isLow(x) || x.stock - y.stock);
  const low = s.products.filter(isLow).length;
  const stats = [['Jami mahsulotlar', s.products.length, 'box', 't-blue'], ['Zaxira kam', low, 'alert', 't-err'], ['Yetarli zaxira', s.products.length - low, 'check', 't-ok']];
  const hide = async (p) => {
    if (!window.confirm(p.name + ' mijozlardan yashirilsinmi?')) return;
    if (await a.publish(p.id, { published: false })) a.notify('ok', 'Mijozlardan yashirildi', p.name);
  };
  const cur = pub && s.products.find((p) => p.id === pub);
  return (
    <AdminShell active="admin-inventory">
      <div className="pg-h"><div className="col" style={{ gap: 4 }}><h1 className="h1">Ombor nazorati</h1><p className="muted p0">Hisoblovchi kiritgan miqdorlar shu yerga keladi. Mijozlarga qancha chiqarishni siz belgilaysiz.</p></div></div>
      <div className="g3 stats3" style={{ gap: 16 }}>
        {stats.map(([t, v, ic, tone], i) => (
          <div key={t} className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}><span className={'ico ' + tone}><Icon n={ic} /></span><div className="col" style={{ gap: 0 }}><span className="muted sm b">{t}</span><span className="b" style={{ fontSize: 24, lineHeight: '32px', color: i === 1 ? 'var(--err-t)' : undefined }}>{v}</span></div></div>
        ))}
      </div>
      <section className="card tw"><div className="scrollx">
        <table className="tbl">
          <thead><tr><th>Mahsulot</th><th>Ombordagi miqdor</th><th className="r hm">Minimal miqdor</th><th className="r">Mijozlarga</th><th>Holat</th><th className="r"><span className="sr-only">Amal</span></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className={isLow(p) ? 'low' : ''}>
                <td><div className="row" style={{ gap: 12 }}><span className={'th s ' + p.tone} style={{ width: 32, height: 32 }}><Glyph g={p.glyph} /></span><span className="b nowrap">{pname(p)}</span></div></td>
                <td><div className="row" style={{ gap: 12, minWidth: 110 }}><span className="b" style={{ width: 32, color: isLow(p) ? 'var(--err-t)' : undefined }}>{p.stock}</span><div className={'bar ' + barCls(p)} style={{ flex: 1 }}><span style={{ width: pct(p) + '%' }} /></div></div></td>
                <td className="r muted hm">{p.min}</td>
                <td className="r b">{p.sale}</td>
                <td>{pubBadge(p)}</td>
                <td><div className="act">
                  <button type="button" className={'btn btn-sm ' + (p.published ? 'btn-s' : p.stock <= 0 ? 'btn-off' : 'btn-p')} disabled={p.stock <= 0} title={p.stock <= 0 ? 'Hisoblovchi miqdor kiritishi kerak' : undefined} onClick={() => setPub(p.id)}>{p.published ? "Miqdorni o'zgartirish" : 'Mijozlarga chiqarish'}</button>
                  {p.published && <button type="button" className="btn btn-sm btn-s" onClick={() => hide(p)}>Yashirish</button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="muted pad p0 center">Hali mahsulot yo'q.</p>}
      </div></section>
      <section className="card tw">
        <div className="ch"><h2 className="h3 p0">Kirim va chiqim</h2><span className="muted sm">Hisoblovchi yozuvlari</span></div>
        <MovesTable moves={s.moves} showUser />
      </section>
      {cur && <PublishModal p={cur} onClose={() => setPub(null)} />}
    </AdminShell>
  );
}

/* ---------- Buyurtmalar ---------- */
export function AdminOrders() {
  const { s } = useStore();
  const [fk, setFk] = useState('all');
  const [q, setQ] = useState('');
  const F = [['all', 'Hammasi'], ...Object.entries(STATUS).map(([k, v]) => [k, v.t])];
  const base = [...s.orders].sort((x, y) => y.at - x.at);
  const list = base.filter((o) => (fk === 'all' || o.status === fk) && (`#${o.id} ${o.name}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <AdminShell active="admin-orders">
      <div className="pg-h"><div className="col" style={{ gap: 4 }}><h1 className="h1">Buyurtmalar</h1><p className="muted p0">{s.orders.length} ta buyurtma</p></div></div>
      <div className="srch"><Icon n="search" style={{ position: 'absolute', left: 14, top: 12, color: 'var(--mute)', pointerEvents: 'none' }} /><input className="inp" aria-label="Buyurtma qidirish" placeholder="Buyurtma raqami yoki mijoz" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="chips scroll">{F.map(([k, t]) => <button key={k} type="button" className={'chip' + (fk === k ? ' on' : '')} onClick={() => setFk(k)}>{t} <span style={{ opacity: 0.7 }}>{k === 'all' ? base.length : base.filter((o) => o.status === k).length}</span></button>)}</div>
      <section className="card tw"><div className="scrollx">
        {list.length ? <OrdersTable list={list} /> : <p className="muted pad p0 center">Buyurtma topilmadi.</p>}
      </div></section>
    </AdminShell>
  );
}

export function AdminOrderDetail({ id }) {
  const { s, a } = useStore();
  const o = s.orders.find((x) => x.id === id);
  if (!o) return <AdminShell active="admin-orders"><Empty icon="list" title="Buyurtma topilmadi"><Link to="admin-orders" className="btn btn-p">Buyurtmalar</Link></Empty></AdminShell>;
  const c = o.cid && s.users.find((u) => u.id === o.cid);
  return (
    <AdminShell active="admin-orders">
      <BackLink to="admin-orders">Buyurtmalar</BackLink>
      <div className="row wrapm" style={{ gap: 12 }}><h1 className="h1">Buyurtma #{o.id}</h1><Badge status={o.status} /></div>
      <div className="split">
        <div className="col" style={{ gap: 24 }}>
          <section className="card pad col" style={{ gap: 12 }}>
            <h2 className="h3">Amallar</h2>
            {o.status === 'review' && (<>
              <p className="muted sm p0">To'lov qabul qilingan. Buyurtmani tasdiqlang, keyin yetkazuvchi tayinlanadi.</p>
              <div className="row wrapm" style={{ gap: 12 }}>
                <button type="button" className="btn btn-p" onClick={() => { a.confirm(o.id); a.notify('ok', 'Buyurtma tasdiqlandi', '#' + o.id); }}><Icon n="check" sm />Tasdiqlash</button>
                <button type="button" className="btn btn-dl" onClick={() => { a.cancel(o.id); a.notify('warn', 'Buyurtma bekor qilindi', "To'lov mijozga qaytariladi"); }}><Icon n="x" sm />Bekor qilish</button>
              </div>
            </>)}
            {o.status === 'confirmed' && !o.cid && (<>
              <div className="okbox"><Icon n="check" />Buyurtma tasdiqlandi</div>
              <p className="muted sm p0">Endi buyurtmani yetkazib beruvchiga yo'naltiring.</p>
              <div><Link to={'admin-assign-' + o.id} className="btn btn-p">Yetkazuvchi tayinlash<Icon n="arrow" sm /></Link></div>
            </>)}
            {c && o.status !== 'cancelled' && (
              <div className="col" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 12 }}><span className="av"><Icon n={vehicleIcon(c.vehicle)} sm /></span><div className="col" style={{ gap: 0 }}><span className="b">{c.name}</span><span className="muted xs">{c.vehicle} · {c.phone}</span></div></div>
                {o.due && <div className="kv sm"><span className="k">Yetkazish muddati</span><DueText o={o} /></div>}
                <div className="row wrapm" style={{ gap: 8 }}>{STEPS.map((t, i) => <span key={t} className={'bdg ' + (i < o.step ? 'b-ok' : i === o.step ? (o.step === 3 ? 'b-ok' : 'b-blue') : 'b-gray')}>{t}</span>)}</div>
              </div>
            )}
            {o.status === 'cancelled' && (<>
              <div className="alert" role="alert"><Icon n="x" /><span>Buyurtma bekor qilindi. To'lov mijozga qaytariladi.</span></div>
              <div><Link to="admin-orders" className="btn btn-s">Buyurtmalar ro'yxatiga qaytish</Link></div>
            </>)}
          </section>
          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="ch"><h2 className="h3 p0">Buyurtma tarkibi</h2><span className="muted sm">{o.items.reduce((t, i) => t + i.qty, 0)} ta</span></div>
            {o.items.map((i) => <div key={i.pid} className="li"><div className={'th s ' + i.tone}><Glyph g={i.glyph} /></div><div className="col grow" style={{ gap: 0 }}><span className="b">{i.name}</span><span className="muted xs">{i.qty} × {som(i.price)}</span></div><span className="b nowrap">{som(i.price * i.qty)}</span></div>)}
            <div className="pad col" style={{ gap: 8 }}>
              <div className="sr sm"><span>Mahsulotlar</span><span className="nowrap">{som(o.sub)}</span></div>
              <div className="sr sm"><span>Yetkazib berish</span><span className="nowrap">{som(o.fee)}</span></div>
              <div className="sr tot"><span>Jami</span><span className="nowrap">{som(o.total)}</span></div>
            </div>
          </section>
        </div>
        <div className="col" style={{ gap: 24 }}>
          <section className="card pad col" style={{ gap: 12 }}>
            <h2 className="h3">Mijoz</h2>
            <div className="kv sm"><span className="k">Ism</span><span className="b">{o.name}</span></div>
            <div className="kv sm"><span className="k">Telefon</span><span className="b">{o.phone}</span></div>
            <div className="kv sm"><span className="k">Sana</span><span className="b">{fdate(o.at)}</span></div>
            <div className="row" style={{ alignItems: 'flex-start', gap: 8 }}><Icon n="pin" sm style={{ color: 'var(--p)', marginTop: 2 }} /><span className="sm">{o.address}</span></div>
            <MapLinks o={o} />
          </section>
          <section className="card pad col" style={{ gap: 12 }}>
            <div className="row"><h2 className="h3">To'lov</h2><span className="sp" /><span className={'bdg ' + (o.pay.status === 'paid' ? 'b-ok' : 'b-err')}>{o.pay.status === 'paid' ? "To'langan" : 'Qaytarilgan'}</span></div>
            <div className="kv sm"><span className="k">Usul</span><span className="b">{payLabel(o.pay)}</span></div>
            <div className="kv sm"><span className="k">Chek raqami</span><span className="b">{o.pay.receipt}</span></div>
            <div className="kv sm"><span className="k">Summa</span><span className="b">{som(o.total)}</span></div>
            <PdfButton o={o} kind="btn-s" label="Chekni ko'rish (PDF)" />
          </section>
        </div>
      </div>
    </AdminShell>
  );
}

/* ---------- Qo'llab-quvvatlash ---------- */
export function AdminSupport() {
  const { s, a } = useStore();
  const threads = [...new Map(s.support.map((m) => [m.uid, m.name])).entries()].reverse();
  const [uid, setUid] = useState(null);
  const [text, setText] = useState('');
  const cur = uid || threads[0]?.[0];
  const msgs = s.support.filter((m) => m.uid === cur);
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || !(await a.replySupport(cur, text.trim()))) return;
    setText('');
  };
  return (
    <AdminShell active="admin-support">
      <div className="col" style={{ gap: 4 }}><h1 className="h1">Qo'llab-quvvatlash</h1><p className="muted p0">Mijozlar bilan suhbat.</p></div>
      {threads.length === 0 ? <Empty icon="chat" title="Hozircha xabar yo'q" text="Mijoz yozganda shu yerda ko'rinadi." /> : (
        <div className="sup">
          <section className="col" style={{ gap: 8 }}>
            {threads.map(([id, name]) => <button key={id} type="button" className={'pick' + (cur === id ? ' on' : '')} onClick={() => setUid(id)} aria-pressed={cur === id}><span className="b">{name}</span></button>)}
          </section>
          <section className="card chat">
            <div className="chat-b" aria-live="polite">
              {msgs.map((m) => <div key={m.id} className={'msg' + (m.from === 'admin' ? ' me' : '')}>{m.text}<span className="tm">{fdate(m.at)}</span></div>)}
            </div>
            <form className="chat-f" onSubmit={send}>
              <input className="inp" aria-label="Javob" placeholder="Javobingizni yozing" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
              <button type="submit" className="btn btn-p" aria-label="Yuborish"><Icon n="send" sm /></button>
            </form>
          </section>
        </div>
      )}
    </AdminShell>
  );
}

/* ---------- Yetkazib beruvchilar ---------- */
const load = (s, cid) => s.orders.filter((o) => o.cid === cid && ['confirmed', 'onway'].includes(o.status)).length;
const done = (s, cid) => s.orders.filter((o) => o.cid === cid && o.status === 'delivered').length;

function Staff({ counter }) {
  const { s, a } = useStore();
  const couriers = s.users.filter((u) => u.role === (counter ? 'counter' : 'courier') && u.active);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', vehicle: 'Yengil mashina' });
  const [er, setEr] = useState({});
  const [creds, setCreds] = useState(null);
  const [pwFor, setPwFor] = useState(null);
  const [pw, setPw] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [delFor, setDelFor] = useState(null);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };
  const save = async () => {
    const x = {};
    if (f.name.trim().split(/\s+/).length < 2) x.name = 'Ism va familiyani kiriting';
    if (f.phone.length !== 9) x.phone = "Telefon raqamini to'liq kiriting";
    if (Object.keys(x).length) { setEr(x); return; }
    const st = await a.addCourier({ name: f.name.trim(), phone: '+998' + f.phone, vehicle: f.vehicle, role: counter ? 'counter' : 'courier' });
    if (!st) return;
    setOpen(false); setF({ name: '', phone: '', vehicle: 'Yengil mashina' });
    setCreds(st.credentials);
  };
  const remove = async () => {
    if (!(await a.deleteStaff(delFor.id))) return;
    a.notify('ok', "Akkaunt o'chirildi", delFor.name);
    setDelFor(null);
  };
  const openPw = (c) => { setPwFor(c); setPw(''); setPwErr(''); };
  const genPw = () => { setPw(Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')); setPwErr(''); };
  const savePw = async () => {
    if (pw.length < 8) { setPwErr('Parol kamida 8 ta belgi'); return; }
    if (pw.length > 128) { setPwErr('Parol 128 ta belgidan oshmasin'); return; }
    if (!(await a.resetCourier(pwFor.id, pw))) return;
    a.notify('ok', 'Parol yangilandi', pwFor.name);
    setPwFor(null);
  };
  return (
    <AdminShell active={counter ? 'admin-counters' : 'admin-couriers'}>
      <div className="pg-h wrapm"><div className="col" style={{ gap: 4 }}><h1 className="h1">{counter ? 'Hisoblovchilar' : 'Yetkazib beruvchilar'}</h1><p className="muted p0">{counter ? 'Omborga kelgan va ketgan mahsulotni yozadigan xodimlar.' : 'Yetkazib beruvchi akkauntlarini boshqaring.'}</p></div><button type="button" className="btn btn-p" onClick={() => setOpen(true)}><Icon n="plus" sm />Yangi akkaunt yaratish</button></div>
      <section className="card tw">
        <div className="ch"><h2 className="h3 p0">{counter ? 'Barcha hisoblovchilar' : 'Barcha yetkazuvchilar'}</h2><span className="muted sm">{couriers.length} ta akkaunt</span></div>
        <div className="scrollx">
          <table className="tbl">
            <thead><tr><th>{counter ? 'Hisoblovchi' : 'Yetkazib beruvchi'}</th><th className="hm">Telefon</th>{!counter && <><th>Transport</th><th className="r">Faol</th><th className="r hm">Yetkazgan</th><th>Holat</th></>}<th className="r"><span className="sr-only">Amal</span></th></tr></thead>
            <tbody>
              {couriers.map((c) => { const n = load(s, c.id); return (
                <tr key={c.id}>
                  <td><div className="row" style={{ gap: 12 }}><span className="av">{c.name.split(' ').map((w) => w[0]).join('')}</span><span className="b">{c.name}</span></div></td>
                  <td className="hm nowrap">{c.phone}</td>
                  {!counter && <>
                    <td><span className="tag"><Icon n={vehicleIcon(c.vehicle)} sm />{c.vehicle}</span></td>
                    <td className="r b">{n}</td><td className="r hm">{done(s, c.id)}</td>
                    <td>{n > 0 ? <span className="bdg b-warn">Band</span> : <span className="bdg b-ok">Bo'sh</span>}</td>
                  </>}
                  <td><div className="act"><button type="button" className="btn btn-s btn-sm" onClick={() => openPw(c)}><Icon n="key" sm />Parolni tahrirlash</button><button type="button" className="btn btn-dl btn-sm" onClick={() => setDelFor(c)}><Icon n="trash" sm />O'chirish</button></div></td>
                </tr>
              ); })}
            </tbody>
          </table>
          {couriers.length === 0 && <p className="muted pad p0 center">Hali akkaunt yo'q.</p>}
        </div>
      </section>
      {open && (
        <Modal title="Yangi akkaunt yaratish" onClose={() => setOpen(false)} foot={<><button type="button" className="btn btn-s" onClick={() => setOpen(false)}>Bekor qilish</button><button type="button" className="btn btn-p" onClick={save}>Akkaunt yaratish</button></>}>
          <Field id="nc-name" label="Ism va familiya" error={er.name}><input id="nc-name" className={'inp' + (er.name ? ' err' : '')} value={f.name} onChange={set('name')} placeholder="Ism Familiya" /></Field>
          <Field id="nc-phone" label="Telefon" error={er.phone}><PhoneInput id="nc-phone" value={f.phone} error={!!er.phone} onChange={(v) => { setF({ ...f, phone: v }); setEr({ ...er, phone: '' }); }} /></Field>
          {!counter && <div className="fld"><span className="lbl">Transport turi</span>
            <div className="seg" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>{VEHICLES.map((v) => <button key={v} type="button" aria-pressed={f.vehicle === v} className={'opt' + (f.vehicle === v ? ' on' : '')} onClick={() => setF({ ...f, vehicle: v })}><Icon n={vehicleIcon(v)} />{v}</button>)}</div>
          </div>}
          <p className="muted sm p0">Raqamni siz tasdiqlaysiz, Telegram bot kerak emas. Parol avtomatik yaratiladi.</p>
        </Modal>
      )}
      {delFor && (
        <Modal title="Akkauntni o'chirish" onClose={() => setDelFor(null)} foot={<><button type="button" className="btn btn-s" onClick={() => setDelFor(null)}>Bekor qilish</button><button type="button" className="btn btn-d" onClick={remove}>O'chirish</button></>}>
          <div className="kv sm"><span className="k">Xodim</span><span className="b">{delFor.name}</span></div>
          <div className="kv sm"><span className="k">Telefon</span><span className="b">{delFor.phone}</span></div>
          <p className="muted sm p0">Xodim tizimga kira olmaydi va ro'yxatdan yo'qoladi. Eski buyurtma va ombor yozuvlarida ismi saqlanib qoladi. Bu amalni qaytarib bo'lmaydi.</p>
        </Modal>
      )}
      {pwFor && (
        <Modal title="Parolni tahrirlash" onClose={() => setPwFor(null)} foot={<><button type="button" className="btn btn-s" onClick={() => setPwFor(null)}>Bekor qilish</button><button type="button" className="btn btn-p" onClick={savePw}>Saqlash</button></>}>
          <div className="kv sm"><span className="k">Xodim</span><span className="b">{pwFor.name}</span></div>
          <div className="kv sm"><span className="k">Telefon (login)</span><span className="b">{pwFor.phone}</span></div>
          <Field id="st-pw" label="Yangi parol" help="8 tadan 128 tagacha belgi" error={pwErr}>
            <div className="code-row">
              <input id="st-pw" className={'inp' + (pwErr ? ' err' : '')} value={pw} onChange={(e) => { setPw(e.target.value); setPwErr(''); }} autoComplete="off" autoFocus />
              <button type="button" className="btn btn-s" onClick={genPw}>Avtomatik</button>
            </div>
          </Field>
          <p className="muted sm p0">Saqlangach eski parol ishlamaydi va xodim tizimdan chiqariladi. Yangi parolni unga bering.</p>
        </Modal>
      )}
      {creds && (
        <Modal title="Kirish ma'lumotlari" onClose={() => setCreds(null)} foot={<button type="button" className="btn btn-p" onClick={() => setCreds(null)}>Yozib oldim</button>}>
          <div className="creds">
            <div className="kv sm"><span className="k">Xodim</span><span className="b">{creds.name}</span></div>
            <div className="kv sm"><span className="k">Telefon (login)</span><span className="b">{creds.phone}</span></div>
            <div className="kv sm"><span className="k">Parol</span><span id="cr-pw" className="b">{creds.password}</span></div>
          </div>
          <p className="muted sm p0">Parol faqat hozir ko'rinadi. Uni xodimga bering. Unutilsa, "Parolni tahrirlash" tugmasi bilan almashtirasiz.</p>
        </Modal>
      )}
    </AdminShell>
  );
}

export const Couriers = () => <Staff />;
export const Counters = () => <Staff counter />;

export function Assign({ id }) {
  const { s, a } = useStore();
  const pending = s.orders.filter((o) => o.status === 'confirmed' && o.pay.status === 'paid' && o.step <= 0 && (!o.cid || o.id === id)).sort((x, y) => y.at - x.at);
  const couriers = s.users.filter((u) => u.role === 'courier' && u.active);
  const [oid, setOid] = useState(id || pending[0]?.id || null);
  const o = s.orders.find((x) => x.id === oid);
  const [sel, setSel] = useState(o?.cid || null);
  const c = couriers.find((x) => x.id === sel);
  const [due, setDue] = useState(() => {
    const d = new Date(Date.now() + 3 * 3600000);
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const dueOk = !!due && new Date(due) > new Date();
  if (id && !o) return <AdminShell active="admin-assign"><Empty icon="list" title="Buyurtma topilmadi"><Link to="admin-orders" className="btn btn-p">Buyurtmalar</Link></Empty></AdminShell>;
  if (id && (o.status !== 'confirmed' || o.step > 0)) return <AdminShell active="admin-assign"><BackLink to={'admin-order-' + o.id}>Buyurtma #{o.id}</BackLink><Empty icon="alert" title="Yetkazuvchi tayinlab bo'lmaydi" text="Faqat tasdiqlangan va hali qabul qilinmagan buyurtmaga yetkazuvchi tayinlanadi."><Link to={'admin-order-' + o.id} className="btn btn-p">Buyurtmaga qaytish</Link></Empty></AdminShell>;
  const ok = async () => {
    if (!(await a.assign(o.id, sel, new Date(due).toISOString()))) return;
    a.notify('ok', 'Yetkazuvchi tayinlandi', c.name + ' · #' + o.id);
    go('admin-order-' + o.id);
  };
  return (
    <AdminShell active="admin-assign">
      <div className="pg-h"><div className="col" style={{ gap: 4 }}><h1 className="h1">Yetkazuvchi tayinlash</h1><p className="muted p0">Tasdiqlangan buyurtmani tanlang va yetkazuvchini biriktiring.</p></div></div>
      <div className="as3">
        <section className="col" style={{ gap: 12 }}>
          <h2 className="h3 p0">1. Buyurtmani tanlang</h2>
          {pending.length === 0 ? <p className="muted p0">To'langan va tasdiqlangan buyurtma yo'q.</p> : pending.map((x) => (
            <button key={x.id} type="button" className={'pick' + (oid === x.id ? ' on' : '')} onClick={() => setOid(x.id)} aria-pressed={oid === x.id}>
              <span className="radio" />
              <div className="col grow" style={{ gap: 2 }}><div className="row" style={{ gap: 8 }}><span className="b">#{x.id}</span><Badge status={x.status} /></div><span className="sm">{x.name}</span><span className="muted xs">{x.address}</span></div>
              <span className="b nowrap">{som(x.total)}</span>
            </button>
          ))}
        </section>
        <section className="col" style={{ gap: 12 }}>
          <h2 className="h3 p0">2. Yetkazuvchini tanlang</h2>
          {couriers.map((u) => { const n = load(s, u.id); return (
            <button key={u.id} type="button" className={'pick' + (sel === u.id ? ' on' : '')} onClick={() => setSel(u.id)} aria-pressed={sel === u.id}>
              <span className="radio" /><span className="av">{u.name.split(' ').map((w) => w[0]).join('')}</span>
              <div className="col grow" style={{ gap: 0 }}><span className="b">{u.name}</span><span className="muted xs">{u.vehicle} · {n > 0 ? n + ' ta faol yetkazish' : "bo'sh"}</span></div>
              <Icon n={vehicleIcon(u.vehicle)} style={{ color: 'var(--mute)' }} />
            </button>
          ); })}
        </section>
        <section className="card col" style={{ padding: 24, gap: 16 }}>
          <h2 className="h3 p0">3. Tasdiqlash</h2>
          <Field id="as-due" label="Shu vaqtgacha yetkazilsin" error={dueOk ? '' : 'Kelajakdagi vaqtni tanlang'}><input id="as-due" type="datetime-local" className={'inp' + (dueOk ? '' : ' err')} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
          <div className="col" style={{ gap: 8 }}>
            <div className="sr"><span className="muted">Buyurtma</span><span className="b">{o ? '#' + o.id : '—'}</span></div>
            <div className="sr"><span className="muted">Mijoz</span><span className="b">{o ? o.name : '—'}</span></div>
            <div className="sr"><span className="muted">Yetkazuvchi</span><span className="b">{c ? c.name : '—'}</span></div>
            <div className="sr tot"><span>Jami</span><span className="nowrap">{o ? som(o.total) : '—'}</span></div>
          </div>
          <button type="button" className={'btn btn-block ' + (o && c && dueOk ? 'btn-p' : 'btn-off')} disabled={!o || !c || !dueOk} onClick={ok}><Icon n="check" sm />Tayinlash</button>
        </section>
      </div>
    </AdminShell>
  );
}
