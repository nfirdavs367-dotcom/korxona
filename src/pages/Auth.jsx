import { useEffect, useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, useStore } from '../store.jsx';
import { Field, Link, Logo, PassInput, PhoneInput, ThemeToggle } from '../ui.jsx';
import { go, homeFor } from '../router.js';

function AuthFrame({ hero, mhero, points, foot, title, sub, children, after }) {
  return (
    <div className="app lg">
      <ThemeToggle fab />
      <aside className="lg-l only-d">
        <Logo to="login" wh />
        <div className="col" style={{ gap: 32, maxWidth: 520 }}>
          <h1 className="hero">{hero}</h1>
          <div className="col" style={{ gap: 16 }}>
            {points.map((t) => <div key={t} className="bul"><span className="ck"><Icon n="check" sm /></span>{t}</div>)}
          </div>
        </div>
        {foot}
      </aside>
      <section className="lg-r">
        <div className="lg-mh only-m"><Logo to="login" wh /><h1 className="lg-mt">{mhero}</h1></div>
        <div className="lg-box">
          <div className="lg-card">
            <div className="col" style={{ gap: 8 }}><h2 className="h1">{title}</h2>{sub && <p className="muted p0">{sub}</p>}</div>
            {children}
          </div>
          {after}
        </div>
      </section>
    </div>
  );
}

const LOGIN_FRAME = {
  hero: 'Buyurtma va yetkazib berishni bitta joyda boshqaring',
  mhero: 'Buyurtma va yetkazib berishni boshqaring',
  points: ['Buyurtmalarni real vaqtda kuzating', 'Ombor zaxirasini nazorat qiling', 'Yetkazuvchilarni tez tayinlang'],
  foot: <div className="sm" style={{ color: '#fff' }}>Korxona — mahsulotlarni onlayn sotish va yetkazib berish tizimi</div>,
};

export function Login() {
  const { a } = useStore();
  const [phone, setPhone] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await a.login('+998' + phone, pw);
      go(homeFor(u.role));
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <AuthFrame {...LOGIN_FRAME} title="Tizimga kirish" sub="Hisobingizga kirish uchun telefon raqam va parolni kiriting.">
      <form className="frm" onSubmit={submit} noValidate>
        {err && <div className="alert" role="alert"><Icon n="alert" /><span>{err}</span></div>}
        <Field id="lg-login" label="Telefon raqam">
          <PhoneInput id="lg-login" value={phone} error={!!err} onChange={(v) => { setPhone(v); setErr(''); }} />
        </Field>
        <Field id="lg-pw" label="Parol">
          <PassInput id="lg-pw" value={pw} error={!!err} onChange={(e) => { setPw(e.target.value); setErr(''); }} placeholder="Parolni kiriting" autoComplete="current-password" />
        </Field>
        <button type="submit" className="btn btn-p btn-block" disabled={busy}>Kirish</button>
      </form>
      <p className="center muted p0">Hisobingiz yo'qmi? <Link to="register" className="lnk">Ro'yxatdan o'tish</Link></p>
    </AuthFrame>
  );
}

export function Register({ token }) {
  const { a } = useStore();
  const [v, setV] = useState(null);
  const [phone, setPhone] = useState(null);
  const [startErr, setStartErr] = useState('');
  const [devPhone, setDevPhone] = useState('');
  const [f, setF] = useState({ name: '', pw: '', address: '' });
  const [er, setEr] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setEr({ ...er, [k]: '' }); };

  useEffect(() => {
    if (token) {
      api('/auth/phone/resume?token=' + token).then((r) => setPhone(r.phone)).catch((e) => setStartErr(e.message));
    } else {
      api('/auth/phone/start', {}).then(setV).catch((e) => setStartErr(e.message));
    }
  }, [token]);

  // Bot raqamni tasdiqlaguncha holatni tekshirib turamiz
  useEffect(() => {
    if (!v || phone) return undefined;
    const t = setInterval(async () => {
      try {
        const r = await api('/auth/phone/' + v.code);
        if (r.status === 'verified') setPhone(r.phone);
        if (r.status === 'expired') setStartErr('Tasdiqlash muddati tugadi. Sahifani yangilang.');
      } catch (e) { /* keyingi urinishda tekshiriladi */ }
    }, 2000);
    return () => clearInterval(t);
  }, [v, phone]);

  const devConfirm = async () => {
    try { await api('/auth/phone/' + v.code + '/dev-confirm', { phone: '+998' + devPhone }); setEr({}); setPhone('+998 ' + devPhone); }
    catch (e) { setEr({ dev: e.message }); }
  };
  const submit = async (e) => {
    e.preventDefault();
    const x = {};
    if (f.name.trim().length < 2) x.name = "To'liq ismingizni kiriting";
    if (f.pw.length < 8) x.pw = "Parol kamida 8 ta belgidan iborat bo'lsin";
    else if (f.pw.length > 128) x.pw = "Parol 128 ta belgidan oshmasin";
    if (f.address.trim().length < 8) x.address = "Yetkazib berish manzilini to'liq kiriting";
    if (Object.keys(x).length) { setEr(x); return; }
    setBusy(true);
    try {
      const u = await a.register({ code: v?.code, token, name: f.name, password: f.pw, address: f.address });
      a.notify('ok', "Ro'yxatdan o'tdingiz", 'Xush kelibsiz, ' + u.name.split(' ')[0] + '!');
      go('catalog');
    } catch (y) { setEr({ form: y.message }); setBusy(false); }
  };
  return (
    <AuthFrame
      hero="Bir necha daqiqada ro'yxatdan o'ting" mhero="Ro'yxatdan o'ting"
      points={['Telefon raqamingizni Telegram botda tasdiqlang', 'Mahsulotlar haqida ma\'lumot oling', 'Buyurtmani manzilingizga yetkazamiz']}
      foot={<div className="sm" style={{ color: '#fff' }}>Korxona — mahsulotlarni onlayn sotish va yetkazib berish tizimi</div>}
      title="Ro'yxatdan o'tish"
    >
      <div className="col" style={{ gap: 12 }}>
        <span className="b">1. Telefon raqamni Telegram botda tasdiqlang</span>
        {startErr && <div className="alert" role="alert"><Icon n="alert" /><span>{startErr}</span></div>}
        {phone ? <div className="okbox"><Icon n="check" />Raqam tasdiqlandi: {phone}</div> : v && (<>
          {v.botUrl
            ? <a className="btn btn-tg btn-block" href={v.botUrl} target="_blank" rel="noreferrer"><Icon n="send" />Telegram botga o'tish</a>
            : !v.dev && <div className="alert" role="alert"><Icon n="alert" /><span>Telegram bot hozir ishlamayapti. Keyinroq urinib ko'ring.</span></div>}
          <p className="muted sm p0">Raqam Telegram bot orqali tasdiqlanadi — SMS kerak emas.</p>
          {v.dev && (<>
            <Field id="rg-phone" label="Sinov rejimi: telefon raqam" error={er.dev}><PhoneInput id="rg-phone" value={devPhone} error={!!er.dev} onChange={(v) => { setDevPhone(v); setEr({}); }} /></Field>
            <button type="button" className="btn btn-s btn-block" onClick={devConfirm}>Raqamni tasdiqlash (sinov)</button>
          </>)}
        </>)}
      </div>
      <div className="col" style={{ gap: 12, opacity: phone ? 1 : 0.5 }}>
        <span className="b">2. Ma'lumotlaringiz</span>
        {phone ? (
          <form className="frm" onSubmit={submit} noValidate>
            {er.form && <div className="alert" role="alert"><Icon n="alert" /><span>{er.form}</span></div>}
            <Field id="rg-name" label="Ism" error={er.name}><input id="rg-name" className={'inp' + (er.name ? ' err' : '')} value={f.name} onChange={set('name')} placeholder="To'liq ismingiz" autoComplete="name" autoFocus /></Field>
            <Field id="rg-pw" label="Parol" help="8 tadan 128 tagacha belgi" error={er.pw}><PassInput id="rg-pw" value={f.pw} onChange={set('pw')} error={!!er.pw} placeholder="Parol o'ylab toping" autoComplete="new-password" /></Field>
            <Field id="rg-addr" label="Manzil" error={er.address}>
              <div className="inw lead"><span className="lead-ic"><Icon n="pin" /></span><input id="rg-addr" className={'inp' + (er.address ? ' err' : '')} value={f.address} onChange={set('address')} placeholder="Yetkazib berish manzili" autoComplete="street-address" /></div>
            </Field>
            <button type="submit" className="btn btn-p btn-block" disabled={busy}>Hisob yaratish</button>
          </form>
        ) : <p className="muted sm p0">Raqam tasdiqlangach, shu yerda forma ochiladi.</p>}
      </div>
      <p className="center p0">Akkauntingiz bormi? <Link to="login" className="lnk">Kirish</Link></p>
    </AuthFrame>
  );
}
