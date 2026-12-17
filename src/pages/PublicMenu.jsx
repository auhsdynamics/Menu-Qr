import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, getDocs, increment, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bike, Clock, Flame, MapPin, Minus, Plus, Receipt, Search, Send, ShoppingBag, Star, ShoppingBasket, Store, Tag, Utensils, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { useRestaurantPlan } from '../context/useRestaurantPlan';
import { FullLoader, Spinner } from '../components/ui';
import { ORDER_TYPES, calcTotals, checkCoupon, openStatus, orderTypesOf, shortCode } from '../lib/orders';
import { brandVars, cn, formatPrice, normalizePhone } from '../lib/utils';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const MINE_KEY = 'menuqr-my-orders';
const readMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); } catch { return []; } };
const typeIcon = { dinein: Utensils, takeaway: ShoppingBag, delivery: Bike };

export default function PublicMenu() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const tableParam = sp.get('t') || '';
  const { settings } = usePlatform();

  const [rest, setRest] = useState(null);
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading'); // loading | ok | missing
  const [lang, setLang] = useState('en');
  const [q, setQ] = useState('');
  const [activeCat, setActiveCat] = useState('');
  const [sel, setSel] = useState({});
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [type, setType] = useState('');
  const [f, setF] = useState({ name: '', phone: '', address: '', table: tableParam, note: '' });
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [placing, setPlacing] = useState(false);
  const [err, setErr] = useState('');
  const navRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const rs = await getDocs(query(collection(db, 'restaurants'), where('slug', '==', slug), limit(1)));
        if (rs.empty) return setState('missing');
        const r = { id: rs.docs[0].id, ...rs.docs[0].data() };
        const [cs, is] = await Promise.all([
          getDocs(collection(db, 'restaurants', r.id, 'categories')),
          getDocs(collection(db, 'restaurants', r.id, 'items')),
        ]);
        setRest(r);
        setCats(cs.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder));
        setItems(is.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder));
        setState('ok');
        const key = `viewed-${r.id}`;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          updateDoc(doc(db, 'restaurants', r.id), { views: increment(1) }).catch(() => {});
        }
      } catch { setState('missing'); }
    })();
  }, [slug]);

  const P = useRestaurantPlan(rest);
  const online = P.has('liveOrders');
  const waOnly = !online && P.has('whatsappOrder') && Boolean(rest?.phone);
  const hours = openStatus(rest);
  const accepting = rest?.acceptingOrders !== false;
  const canOrder = online || waOnly;
  const orderingOpen = canOrder && hours.open && accepting;
  const bilingual = P.has('bilingual') && rest?.languageMode === 'both';
  const cur = rest?.currency || settings.currency;
  const tr = (en, ur) => (lang === 'ur' && ur ? ur : en);
  const isUr = lang === 'ur';
  const dark = Boolean(rest) && P.has('customTheme') && rest.menuTheme === 'dark';
  const vars = useMemo(() => (rest && P.has('customTheme') && rest.brandColor ? brandVars(rest.brandColor) : {}), [rest, P]);

  // order types this restaurant offers (delivery needs the plan feature)
  const allowed = useMemo(() => {
    const o = orderTypesOf(rest);
    return ['dinein', 'takeaway', 'delivery'].filter((k) => o[k] && (k !== 'delivery' || P.has('delivery')));
  }, [rest, P]);

  useEffect(() => {
    if (!allowed.length) return;
    setType((t) => (allowed.includes(t) ? t : tableParam && allowed.includes('dinein') ? 'dinein' : allowed[0]));
  }, [allowed, tableParam]);

  useEffect(() => { if (rest) document.title = `${rest.name} | Menu`; }, [rest]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return items.filter((i) => !term || `${i.name} ${i.nameUr || ''} ${i.description || ''}`.toLowerCase().includes(term));
  }, [items, q]);

  const deals = P.has('deals') ? filtered.filter((i) => i.isDeal) : [];
  const sections = cats.map((c) => ({ ...c, list: filtered.filter((i) => i.categoryId === c.id && !(P.has('deals') && i.isDeal)) })).filter((c) => c.list.length);

  useEffect(() => {
    if (!sections.length) return;
    const obs = new IntersectionObserver((es) => {
      const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) setActiveCat(v.target.dataset.cat);
    }, { rootMargin: '-120px 0px -65% 0px' });
    document.querySelectorAll('[data-cat]').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [sections.length, q, lang]);

  useEffect(() => {
    navRef.current?.querySelector(`[data-chip="${activeCat}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeCat]);

  const goTo = (id) => document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const variantOf = (it) => {
    const vs = P.has('variants') ? it.variants || [] : [];
    return vs.length ? vs[sel[it.id] ?? 0] || vs[0] : { name: '', price: it.price };
  };

  const add = (it) => {
    const v = variantOf(it);
    const key = `${it.id}|${v.name}`;
    setCart((c) => ({ ...c, [key]: { key, id: it.id, name: it.name, variant: v.name, price: Number(v.price), qty: (c[key]?.qty || 0) + 1 } }));
  };
  const dec = (key) => setCart((c) => { const n = { ...c }; if (n[key].qty <= 1) delete n[key]; else n[key] = { ...n[key], qty: n[key].qty - 1 }; return n; });
  const inc = (key) => setCart((c) => ({ ...c, [key]: { ...c[key], qty: c[key].qty + 1 } }));

  const lines = Object.values(cart);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const effType = online ? type : 'dinein';
  const totals = calcTotals({ lines, rest, type: effType, coupon });
  const mine = useMemo(() => (rest ? readMine().filter((o) => o.rid === rest.id && Date.now() - o.at < 6 * 36e5).slice(-1)[0] : null), [rest, cartOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyCoupon = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setCouponMsg('');
    try {
      const s = await getDoc(doc(db, 'restaurants', rest.id, 'coupons', c));
      if (!s.exists()) { setCoupon(null); return setCouponMsg('This coupon code was not found.'); }
      const data = { id: s.id, ...s.data() };
      const res = checkCoupon(data, totals.subtotal);
      if (!res.ok) { setCoupon(null); return setCouponMsg(res.error); }
      setCoupon(data);
      setCouponMsg(`Coupon applied. You save ${formatPrice(cur, res.discount)}.`);
    } catch { setCouponMsg('Could not check the coupon. Try again.'); }
  };

  const sendWhatsApp = async () => {
    setErr('');
    if (!lines.length) return setErr('Your cart is empty.');
    if (!rest?.phone) return setErr('This restaurant has not added a WhatsApp number.');
    setPlacing(true);
    const number = shortCode();
    const data = {
      number, type: 'dinein', table: f.table.trim(), customerName: f.name.trim(), phone: f.phone.trim(), address: '',
      note: f.note.trim(), items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })),
      subtotal: totals.subtotal, discount: 0, couponCode: '', service: 0, tax: 0, deliveryFee: 0,
      total: totals.subtotal, currency: cur, status: 'new', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), source: 'whatsapp',
    };
    try {
      await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1), orderClicks: increment(1) }).catch(() => {});
    } catch {
      setErr('Could not save the order. Please check your connection and try again.');
      setPlacing(false);
      return;
    }
    const msg = [
      `*New order*${f.table ? ` (Table ${f.table})` : ''}`,
      ...(f.name.trim() ? [`Name: ${f.name.trim()}`] : []),
      '',
      ...lines.map((l) => `${l.qty} x ${l.name}${l.variant ? ` (${l.variant})` : ''} - ${formatPrice(cur, l.price * l.qty)}`),
      '', `*Total: ${formatPrice(cur, totals.subtotal)}*`,
      ...(f.note.trim() ? [`Note: ${f.note.trim()}`] : []),
    ].join('\n');
    updateDoc(doc(db, 'restaurants', rest.id), { orderClicks: increment(1) }).catch(() => {});
    window.open(`https://wa.me/${normalizePhone(rest.phone)}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const placeOrder = async () => {
    setErr('');
    const phoneOk = normalizePhone(f.phone).length >= 10;
    if (!lines.length) return setErr('Your cart is empty.');
    if (!f.name.trim()) return setErr('Please enter your name.');
    if (effType === 'dinein' && !f.table.trim()) return setErr('Please enter your table number.');
    if ((effType === 'takeaway' || effType === 'delivery') && !phoneOk) return setErr('Please enter a phone number we can reach you on.');
    if (effType === 'delivery' && f.address.trim().length < 8) return setErr('Please enter your full delivery address.');
    if (rest.minOrder > 0 && totals.subtotal < rest.minOrder) return setErr(`The minimum order is ${formatPrice(cur, rest.minOrder)}.`);
    if (coupon && totals.couponError) return setErr(totals.couponError);
    setPlacing(true);
    try {
      const number = shortCode();
      const data = {
        number, type: effType, table: effType === 'dinein' ? f.table.trim() : '', customerName: f.name.trim(),
        phone: f.phone.trim(), address: effType === 'delivery' ? f.address.trim() : '', note: f.note.trim(),
        items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })),
        subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon && !totals.couponError ? coupon.id : '',
        service: totals.service, tax: totals.tax, deliveryFee: totals.deliveryFee, total: totals.total, currency: cur,
        status: 'new', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1) }).catch(() => {});
      if (data.couponCode) updateDoc(doc(db, 'restaurants', rest.id, 'coupons', data.couponCode), { used: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch { /* ignore */ }
      setCart({});
      setCartOpen(false);
      setPlacing(false);
      window.location.assign(`https://wa.me/${normalizePhone(rest.phone)}?text=${encodeURIComponent(msg)}`);
    } catch {
      setErr('We could not send your order. Please check your connection and try again.');
    } finally { setPlacing(false); }
  };

  if (state === 'loading') return <FullLoader />;
  if (state === 'missing')
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6 text-center"><div><p className="font-display text-2xl font-extrabold">Menu not found</p><p className="mt-2 text-sm text-slate-500">Check the link or scan the QR code again.</p></div></div>
    );
  if (!P.usable)
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6 text-center"><div><p className="font-display text-2xl font-extrabold">{rest.name}</p><p className="mt-2 text-sm text-slate-500">This menu is not available right now. Please ask the staff for a printed menu.</p></div></div>
    );

  const renderItem = (it) => {
    const vs = P.has('variants') ? it.variants || [] : [];
    const v = variantOf(it);
    const out = it.available === false;
    return (
      <article key={it.id} className={cn('group flex gap-3.5 rounded-2xl bg-white p-3 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_8px_22px_-14px_rgba(12,31,30,.35)] ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(12,31,30,.45)]', out && 'opacity-60')} dir={isUr ? 'rtl' : 'ltr'}>
        {it.image && <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-28 sm:w-28"><img src={it.image} alt={it.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /></div>}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <h3 className={cn('flex-1 text-[15px] font-bold leading-snug', isUr && 'font-urdu leading-loose')}>{tr(it.name, it.nameUr)}</h3>
            {it.popular && <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand"><Flame size={12} />{isUr ? 'مقبول' : 'Popular'}</span>}
          </div>
          {(it.description || it.descriptionUr) && <p className={cn('mt-0.5 line-clamp-2 text-[13px] text-slate-500', isUr && 'font-urdu leading-loose')}>{tr(it.description, it.descriptionUr)}</p>}
          {vs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {vs.map((x, i) => (
                <button key={i} onClick={() => setSel((s) => ({ ...s, [it.id]: i }))} className={cn('rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition', (sel[it.id] ?? 0) === i ? 'bg-ink text-white ring-ink' : 'bg-white text-slate-600 ring-slate-200')}>{x.name}</button>
              ))}
            </div>
          )}
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            <p className="font-display text-base font-extrabold">{formatPrice(cur, v.price)}</p>
            {out ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">{isUr ? 'ختم' : 'Sold out'}</span> : (
              canOrder && <button onClick={() => add(it)} disabled={!orderingOpen} aria-label={`Add ${it.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-brand text-white shadow-[0_3px_0_0_rgba(0,0,0,.22)] transition active:translate-y-[2px] active:shadow-none disabled:opacity-40"><Plus size={18} /></button>
            )}
          </div>
        </div>
      </article>
    );
  };

  const TI = typeIcon[effType];

  return (
    <div className={cn('min-h-screen pb-28', dark ? 'menu-dark' : 'bg-[#faf7f2]')} style={vars}>
      <header className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand/30 blur-3xl" />
        <div className="relative mx-auto max-w-2xl px-5 pb-6 pt-7">
          {sp.get('src') === 'explore' && <Link to="/explore" className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 hover:bg-white/20"><ArrowLeft size={13} /> All restaurants</Link>}
          <div className="flex items-start gap-4">
            {rest.logo ? <img src={rest.logo} alt="" className="h-16 w-16 rounded-2xl bg-white object-cover ring-2 ring-white/20 shadow-[0_8px_0_-4px_rgba(0,0,0,.25)]" /> : <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand font-display text-2xl font-extrabold shadow-[0_6px_0_0_rgba(0,0,0,.25)]">{rest.name?.[0]}</span>}
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight">{rest.name}</h1>
              {rest.ratingCount > 0 && <p className="mt-1 flex items-center gap-1 text-xs font-bold text-amber-300"><Star size={12} fill="currentColor" /> {(rest.ratingSum / rest.ratingCount).toFixed(1)} <span className="font-medium text-white/50">({rest.ratingCount} ratings)</span></p>}
              {rest.description && <p className="mt-1 text-sm text-white/65">{rest.description}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/70">
                {rest.address && <span className="flex items-center gap-1"><MapPin size={12} />{rest.address}</span>}
                {tableParam && <span className="rounded-full bg-brand px-2.5 py-0.5 font-bold text-white">Table {tableParam}</span>}
                {hours.enabled && <span className={cn('flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold', hours.open ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300')}><Clock size={12} />{hours.open ? 'Open' : 'Closed'}: {hours.text}</span>}
              </div>
            </div>
            {bilingual && (
              <div className="flex shrink-0 rounded-full bg-white/10 p-0.5 text-xs font-bold">
                {[['en', 'EN'], ['ur', 'اردو']].map(([k, l]) => <button key={k} onClick={() => setLang(k)} className={cn('rounded-full px-3 py-1.5', lang === k ? 'bg-white text-ink' : 'text-white/70')}>{l}</button>)}
              </div>
            )}
          </div>
          {online && (
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5"><Clock size={13} /> About {rest.prepTime || 20} min</span>
              {allowed.includes('delivery') && <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5"><Bike size={13} /> {rest.deliveryFee > 0 ? `Delivery ${formatPrice(cur, rest.deliveryFee)}` : 'Free delivery'}</span>}
              {rest.minOrder > 0 && <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5"><Receipt size={13} /> Min {formatPrice(cur, rest.minOrder)}</span>}
            </div>
          )}
        </div>
      </header>

      {canOrder && !orderingOpen && (
        <div className="bg-amber-100 px-5 py-2.5 text-center text-sm font-semibold text-amber-900">{!accepting ? 'We are not taking orders right now. You can still look at the menu.' : `We are closed. ${hours.text}.`}</div>
      )}
      {mine && (
        <Link to={`/track/${mine.rid}/${mine.oid}`} className="flex items-center justify-center gap-2 bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white"><Store size={15} /> Track your order #{mine.number}</Link>
      )}

      <div className="sticky top-0 z-30 border-b border-slate-200/70 bg-[#faf7f2]/90 backdrop-blur">
        <div className="mx-auto max-w-2xl px-5 pt-3">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={isUr ? 'تلاش کریں' : 'Search the menu'} className="input rounded-full pl-10" />
          </div>
          <div ref={navRef} className="scroll-hide -mx-5 flex gap-2 overflow-x-auto px-5 py-3">
            {deals.length > 0 && <button data-chip="deals" onClick={() => goTo('deals')} className={cn('shrink-0 rounded-full px-4 py-1.5 text-[13px] font-bold ring-1', activeCat === 'deals' ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-700 ring-slate-200')}>{isUr ? 'ڈیلز' : 'Deals'}</button>}
            {sections.map((c) => (
              <button key={c.id} data-chip={c.id} onClick={() => goTo(c.id)} className={cn('shrink-0 rounded-full px-4 py-1.5 text-[13px] font-bold ring-1 transition', activeCat === c.id ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-700 ring-slate-200', isUr && 'font-urdu')}>{c.emoji} {tr(c.name, c.nameUr)}</button>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-2xl space-y-9 px-5 pt-6">
        {deals.length > 0 && (
          <section id="cat-deals" data-cat="deals" className="scroll-mt-32">
            <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-extrabold"><Tag size={18} className="text-brand" />{isUr ? 'ڈیلز اور آفرز' : 'Deals and offers'}</h2>
            <div className="space-y-3">{deals.map(renderItem)}</div>
          </section>
        )}
        {sections.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} data-cat={c.id} className="scroll-mt-32" dir={isUr ? 'rtl' : 'ltr'}>
            <h2 className={cn('mb-3 font-display text-xl font-extrabold', isUr && 'font-urdu leading-loose')}>{c.emoji} {tr(c.name, c.nameUr)}</h2>
            <div className="space-y-3">{c.list.map(renderItem)}</div>
          </section>
        ))}
        {!sections.length && !deals.length && <p className="py-20 text-center text-slate-500">{q ? 'No items match your search.' : 'This menu is empty for now.'}</p>}
        {!P.has('removeBranding') && <p className="pt-4 text-center text-xs text-slate-400">Powered by {settings.appName}{settings.companyName ? ` · ${settings.companyName}` : ''}</p>}
      </main>

      <AnimatePresence>
        {canOrder && count > 0 && !cartOpen && (
          <motion.button initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} onClick={() => setCartOpen(true)} className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-2xl items-center justify-between rounded-2xl bg-ink px-5 py-4 text-white shadow-[0_6px_0_0_rgba(0,0,0,.35),0_20px_40px_-12px_rgba(0,0,0,.5)]">
            <span className="flex items-center gap-2.5 font-bold"><ShoppingBasket size={20} /> {count} {count === 1 ? 'item' : 'items'}</span>
            <span className="font-display text-lg font-extrabold">View order {formatPrice(cur, totals.subtotal)}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cartOpen && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}>
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl bg-white text-ink">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="font-display text-lg font-extrabold">Your order</h2>
                <button onClick={() => setCartOpen(false)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-slate-100"><X size={20} /></button>
              </div>
              <div className="overflow-y-auto px-5 py-4">
                {lines.length === 0 ? <p className="py-10 text-center text-slate-500">Your cart is empty.</p> : (
                  <ul className="divide-y divide-slate-100">
                    {lines.map((l) => (
                      <li key={l.key} className="flex items-center gap-3 py-3">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{l.name}</p><p className="text-xs text-slate-500">{l.variant && `${l.variant} · `}{formatPrice(cur, l.price)}</p></div>
                        <div className="flex items-center gap-2.5 rounded-full bg-slate-100 px-1.5 py-1">
                          <button onClick={() => dec(l.key)} aria-label="Remove one" className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-sm"><Minus size={14} /></button>
                          <span className="w-4 text-center text-sm font-bold">{l.qty}</span>
                          <button onClick={() => inc(l.key)} aria-label="Add one" className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-sm"><Plus size={14} /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 space-y-3">
                  {online && allowed.length > 1 && !tableParam && (
                    <div className={cn('grid gap-2', allowed.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
                      {allowed.map((k) => { const I = typeIcon[k]; return (
                        <button key={k} onClick={() => setType(k)} className={cn('flex flex-col items-center gap-1 rounded-xl border-2 py-2.5 text-xs font-bold', type === k ? 'border-brand bg-brand/5 text-brand' : 'border-slate-200 text-slate-600')}><I size={18} />{ORDER_TYPES[k]}</button>
                      ); })}
                    </div>
                  )}
                  <input className="input" placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                  {online && effType === 'dinein' && <input className="input" placeholder="Table number" inputMode="numeric" value={f.table} disabled={Boolean(tableParam)} onChange={(e) => setF({ ...f, table: e.target.value })} />}
                  {online && effType !== 'dinein' && <input className="input" placeholder="Phone number" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}
                  {online && effType === 'delivery' && <textarea className="input" rows={2} placeholder="Full delivery address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}
                  <textarea className="input" rows={2} placeholder="Note for the kitchen (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />

                  {online && P.has('coupons') && (
                    <div>
                      <div className="flex gap-2">
                        <input className="input font-mono uppercase" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} />
                        <button type="button" className="btn-dark" onClick={applyCoupon}>Apply</button>
                      </div>
                      {(couponMsg || totals.couponError) && <p className={cn('mt-1.5 text-xs font-semibold', coupon && !totals.couponError ? 'text-emerald-600' : 'text-red-600')}>{totals.couponError || couponMsg}</p>}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 p-5">
                {online && (
                  <dl className="mb-3 space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd>{formatPrice(cur, totals.subtotal)}</dd></div>
                    {totals.discount > 0 && <div className="flex justify-between text-emerald-600"><dt>Coupon discount</dt><dd>- {formatPrice(cur, totals.discount)}</dd></div>}
                    {totals.service > 0 && <div className="flex justify-between"><dt className="text-slate-500">Service charge</dt><dd>{formatPrice(cur, totals.service)}</dd></div>}
                    {totals.tax > 0 && <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{formatPrice(cur, totals.tax)}</dd></div>}
                    {effType === 'delivery' && <div className="flex justify-between"><dt className="text-slate-500">Delivery</dt><dd>{totals.deliveryFee > 0 ? formatPrice(cur, totals.deliveryFee) : 'Free'}</dd></div>}
                  </dl>
                )}
                <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold text-slate-500">Total</span><span className="font-display text-2xl font-extrabold">{formatPrice(cur, online ? totals.total : totals.subtotal)}</span></div>
                {err && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{err}</p>}
                {online ? (
                  <button disabled={!lines.length || placing} onClick={placeOrder} className="btn-primary w-full py-3.5 text-base">{placing ? <Spinner /> : TI && <TI size={18} />} Place order</button>
                ) : (
                  <button disabled={!lines.length} onClick={sendWhatsApp} className="btn w-full bg-[#25d366] py-3.5 text-base text-white shadow-[0_4px_0_0_rgba(0,0,0,.2)] hover:brightness-105"><Send size={18} /> Send order on WhatsApp</button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
