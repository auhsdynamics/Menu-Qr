import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, getDocs, increment, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bike, ChevronRight, Clock, Flame, MapPin, Minus, Plus, Receipt, Search, Send, ShoppingBag, Star, ShoppingBasket, Store, Tag, Utensils, X } from 'lucide-react';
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
  const [itemSheet, setItemSheet] = useState(null);
  const [itemQty, setItemQty] = useState(1);
  const [itemExtra, setItemExtra] = useState([]);
  const [itemVariant, setItemVariant] = useState(0);
  const [itemNote, setItemNote] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [payment, setPayment] = useState('counter');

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
    setCart((c) => ({ ...c, [key]: { key, id: it.id, name: it.name, variant: v.name, price: Number(v.price), qty: (c[key]?.qty || 0) + 1, image: it.image || '' } }));
  };
  const dec = (key) => setCart((c) => { const n = { ...c }; if (n[key].qty <= 1) delete n[key]; else n[key] = { ...n[key], qty: n[key].qty - 1 }; return n; });
  const inc = (key) => setCart((c) => ({ ...c, [key]: { ...c[key], qty: c[key].qty + 1 } }));

  const lines = Object.values(cart);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const effType = type || (allowed[0] || 'dinein');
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
    if (!f.name.trim()) return setErr('Please enter your name.');
    if (effType === 'dinein' && !f.table.trim()) return setErr('Please enter your table number.');
    if (effType !== 'dinein' && normalizePhone(f.phone).length < 10) return setErr('Please enter a valid phone number.');
    if (effType === 'delivery' && f.address.trim().length < 8) return setErr('Please enter your full delivery address.');

    setPlacing(true);
    const number = shortCode();
    const data = {
      number, type: effType, table: effType === 'dinein' ? f.table.trim() : '',
      customerName: f.name.trim(), phone: f.phone.trim(), address: effType === 'delivery' ? f.address.trim() : '',
      note: f.note.trim(), items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })),
      subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon && !totals.couponError ? coupon.id : '',
      service: totals.service, tax: totals.tax, deliveryFee: totals.deliveryFee, total: totals.total,
      currency: cur, status: 'new', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), source: 'whatsapp',
    };

    try {
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1), orderClicks: increment(1) }).catch(() => {});
      if (data.couponCode) updateDoc(doc(db, 'restaurants', rest.id, 'coupons', data.couponCode), { used: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch { /* ignore */ }
    } catch {
      setErr('Could not save the order. Please check your connection and try again.');
      setPlacing(false);
      return;
    }

    const msg = [
      `*NEW ORDER #${number}*`, `Restaurant: ${rest.name}`, `Order type: ${ORDER_TYPES[effType]}`,
      ...(effType === 'dinein' ? [`Table: ${f.table.trim()}`] : []),
      `Customer: ${f.name.trim()}`,
      ...(effType !== 'dinein' ? [`Phone: ${f.phone.trim()}`] : []),
      ...(effType === 'delivery' ? [`Address: ${f.address.trim()}`] : []),
      '', '*Order items:*',
      ...lines.map((l) => `• ${l.qty} x ${l.name}${l.variant ? ` (${l.variant})` : ''} - ${formatPrice(cur, l.price * l.qty)}`),
      '', `Subtotal: ${formatPrice(cur, totals.subtotal)}`,
      ...(totals.discount > 0 ? [`Discount: -${formatPrice(cur, totals.discount)}`] : []),
      ...(totals.deliveryFee > 0 ? [`Delivery: ${formatPrice(cur, totals.deliveryFee)}`] : effType === 'delivery' ? ['Delivery: Free'] : []),
      `*Grand Total: ${formatPrice(cur, totals.total)}*`,
      ...(f.note.trim() ? ['', `Note: ${f.note.trim()}`] : []),
    ].join('\n');

    setCart({}); setCartOpen(false); setPlacing(false);
    window.location.assign(`https://wa.me/${normalizePhone(rest.phone)}?text=${encodeURIComponent(msg)}`);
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

  const openItem = (it) => {
    setItemSheet(it);
    setItemQty(1);
    setItemVariant(0);
    setItemExtra([]);
    setItemNote('');
  };

  const addFromSheet = () => {
    if (!itemSheet) return;
    const vs = P.has('variants') ? itemSheet.variants || [] : [];
    const v = vs.length ? vs[itemVariant] || vs[0] : { name: '', price: itemSheet.price };
    const extraNames = itemExtra.map((e) => e.name).join(', ');
    const extraTotal = itemExtra.reduce((s, e) => s + Number(e.price || 0), 0);
    const name = itemSheet.name;
    const key = `${itemSheet.id}|${v.name}|${extraNames}`;
    setCart((c) => ({ ...c, [key]: { key, id: itemSheet.id, name, variant: v.name, extras: extraNames, note: itemNote.trim(), price: Number(v.price) + extraTotal, qty: (c[key]?.qty || 0) + itemQty, image: itemSheet.image || '' } }));
    setItemSheet(null);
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
    const openSheet = () => !out && orderingOpen && openItem(it);
    return (
      <article key={it.id} className={cn('flex min-h-[112px] gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]', out && 'opacity-55')} dir={isUr ? 'rtl' : 'ltr'}>
        <button type="button" onClick={openSheet} className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-[#fff0df] to-[#f4b56a]" aria-label={tr(it.name, it.nameUr)}>
          {it.image ? <img src={it.image} alt={tr(it.name, it.nameUr)} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-3xl">🍽️</span>}
        </button>
        <button type="button" onClick={openSheet} className="flex min-w-0 flex-1 text-start">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-start gap-2">
              <span className={cn('min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink', isUr && 'font-urdu')}>{tr(it.name, it.nameUr)}</span>
              {it.popular && <span className="shrink-0 rounded-full bg-[#fff1e8] px-2 py-1 text-[10px] font-extrabold text-brand"><Flame size={10} className="inline me-0.5" /> Bestseller</span>}
            </span>
            {(it.description || it.descriptionUr) && <span className={cn('mt-1 line-clamp-2 text-[12px] leading-4 text-[#6b7a78]', isUr && 'font-urdu')}>{tr(it.description, it.descriptionUr)}</span>}
            <span className="mt-auto flex items-end justify-between pt-2">
              <span className="font-display text-[15px] font-extrabold text-ink">{vs.length > 0 && <span className="me-1 text-[11px] text-[#6b7a78]">from</span>}{formatPrice(cur, vs.length ? Math.min(...vs.map((x) => Number(x.price))) : v.price)}</span>
              {out ? <span className="rounded-full bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-500">Sold out</span> : <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-brand text-white"><Plus size={20} /></span>}
            </span>
          </span>
        </button>
      </article>
    );
  };

  const TI = typeIcon[effType];

  return (
    <div className={cn('min-h-screen pb-28', dark ? 'menu-dark' : 'bg-[#faf7f2]')} style={vars}>
      <header className="relative">
        <div className="relative h-[190px] overflow-hidden bg-gradient-to-br from-brand to-[#f4a24a]">
          {rest.coverImage && <img src={rest.coverImage} alt="" className="h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-b from-ink/20 via-ink/10 to-ink/75" />
          <div className="absolute inset-x-0 top-0 mx-auto flex max-w-[480px] items-center justify-between px-4 pt-4">
            {sp.get('src') === 'explore' ? <Link to="/explore" className="flex h-11 items-center gap-1.5 rounded-[14px] bg-ink/55 px-3 text-xs font-bold text-white backdrop-blur-md"><ArrowLeft size={14} /> All restaurants</Link> : <span />}
            {bilingual && <div className="flex rounded-[14px] bg-ink/45 p-1 text-xs font-bold text-white backdrop-blur-md" dir="ltr">{[['en','EN'],['ur','اردو']].map(([k,l]) => <button key={k} onClick={() => setLang(k)} className={cn('h-9 rounded-[10px] px-3', lang === k ? 'bg-white text-ink' : 'text-white/80')}>{l}</button>)}</div>}
          </div>
        </div>
        <div className="mx-auto max-w-[480px] px-4">
          <section className="relative -mt-[34px] rounded-[18px] bg-white px-4 py-4 shadow-[0_14px_34px_-24px_rgba(16,32,31,.45)] ring-1 ring-[#ece7dd]">
            <div className="flex items-start gap-3">
              {rest.logo ? <img src={rest.logo} alt="" className="h-14 w-14 shrink-0 rounded-[14px] object-cover ring-1 ring-[#ece7dd]" /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] bg-brand text-xl font-extrabold text-white">{rest.name?.[0] || 'R'}</span>}
              <div className="min-w-0 flex-1">
                <h1 className="text-[20px] font-extrabold leading-tight text-ink">{rest.name}</h1>
                {rest.description && <p className="mt-1 line-clamp-1 text-xs text-[#6b7a78]">{rest.description}</p>}
                {rest.address && <p className="mt-1 flex items-center gap-1 text-[11px] text-[#6b7a78]"><MapPin size={12} /> {rest.address}</p>}
              </div>
              {rest.ratingCount > 0 && <div className="shrink-0 text-end"><p className="flex items-center justify-end gap-1 text-sm font-extrabold"><Star size={14} fill="#e4572e" className="text-brand" /> {(rest.ratingSum / rest.ratingCount).toFixed(1)}</p><p className="text-[10px] text-[#6b7a78]">{rest.ratingCount} ratings</p></div>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={cn('flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold', hours.open ? 'bg-[#eaf8f1] text-[#0a9d5c]' : 'bg-slate-100 text-slate-500')}><span className={cn('h-2 w-2 rounded-full', hours.open ? 'bg-[#0a9d5c]' : 'bg-slate-400')} />{hours.open ? `Open now${hours.text ? ` · ${hours.text}` : ''}` : 'Closed'}</span>
              {rest.prepTime > 0 && <span className="flex h-8 items-center gap-1 rounded-full bg-[#f7f4ee] px-2.5 text-[11px] font-semibold"><Clock size={12} /> {rest.prepTime} min</span>}
              {allowed.includes('delivery') && (rest.deliveryFee > 0 || rest.deliveryFee === 0) && <span className="flex h-8 items-center gap-1 rounded-full bg-[#f7f4ee] px-2.5 text-[11px] font-semibold"><Bike size={12} /> {rest.deliveryFee > 0 ? formatPrice(cur, rest.deliveryFee) : 'Free delivery'}</span>}
              {rest.minOrder > 0 && <span className="flex h-8 items-center gap-1 rounded-full bg-[#f7f4ee] px-2.5 text-[11px] font-semibold"><Receipt size={12} /> Min {formatPrice(cur, rest.minOrder)}</span>}
            </div>
          </section>
        </div>
      </header>

      {canOrder && !orderingOpen && (
        <div className="bg-amber-100 px-5 py-2.5 text-center text-sm font-semibold text-amber-900">{!accepting ? 'We are not taking orders right now. You can still look at the menu.' : `We are closed. ${hours.text}.`}</div>
      )}
      {mine && (
        <Link to={`/track/${mine.rid}/${mine.oid}`} className="flex items-center justify-center gap-2 bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white"><Store size={15} /> Track your order #{mine.number}</Link>
      )}

      <div className="mx-auto max-w-[480px] px-4 pt-4">
        {allowed.length > 0 && <div className="grid rounded-[14px] bg-[#eee9df] p-1" style={{ gridTemplateColumns: `repeat(${allowed.length}, minmax(0,1fr))` }}>{allowed.map((k) => { const I = typeIcon[k]; return <button key={k} onClick={() => setType(k)} className={cn('flex h-11 items-center justify-center gap-1 rounded-[11px] text-xs font-bold', effType === k ? 'bg-white text-brand shadow-sm' : 'text-[#6b7a78]')}><I size={15} />{k === 'dinein' && tableParam ? `Dine in · ${tableParam}` : ORDER_TYPES[k]}</button>; })}</div>}
      </div>

      <div className="sticky top-0 z-30 border-b border-[#ece7dd] bg-[#f7f4ee]/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] px-4">
          <div className="flex items-center gap-2 py-2">
            {searchOpen && <div className="relative min-w-0 flex-1"><Search size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[#6b7a78]" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={isUr ? 'تلاش کریں' : 'Search menu'} className="h-11 w-full rounded-[14px] border-0 bg-white ps-10 pe-3 text-sm ring-1 ring-[#ece7dd] outline-none focus:ring-brand" /></div>}
            <button type="button" onClick={() => setSearchOpen((v) => !v)} aria-label="Search" className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-[14px] ring-1 ring-[#ece7dd]', searchOpen ? 'bg-brand text-white ring-brand' : 'bg-white text-ink')}><Search size={18} /></button>
            <div ref={navRef} className="scroll-hide flex min-w-0 flex-1 gap-5 overflow-x-auto">
              {filtered.some((i) => i.popular) && <button data-chip="popular" onClick={() => goTo('popular')} className={cn('relative h-11 shrink-0 text-xs font-bold', activeCat === 'popular' ? 'text-brand' : 'text-[#6b7a78'])}>Popular{activeCat === 'popular' && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand" />}</button>}
              {deals.length > 0 && <button data-chip="deals" onClick={() => goTo('deals')} className={cn('relative h-11 shrink-0 text-xs font-bold', activeCat === 'deals' ? 'text-brand' : 'text-[#6b7a78'])}>Deals{activeCat === 'deals' && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand" />}</button>}
              {sections.map((c) => <button key={c.id} data-chip={c.id} onClick={() => goTo(c.id)} className={cn('relative h-11 shrink-0 text-xs font-bold', activeCat === c.id ? 'text-brand' : 'text-[#6b7a78]', isUr && 'font-urdu')}>{tr(c.name,c.nameUr)}{activeCat === c.id && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand" />}</button>)}
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[480px] space-y-8 px-4 pt-5">
        {filtered.some((i) => i.popular) && (
          <section id="cat-popular" data-cat="popular" className="scroll-mt-32">
            <h2 className="mb-3 text-xl font-extrabold text-ink">Popular right now</h2>
            <div className="scroll-hide -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
              {filtered.filter((i) => i.popular).map((it) => (
                <button key={it.id} type="button" disabled={it.available === false || !orderingOpen} onClick={() => openItem(it)} className="w-[150px] shrink-0 overflow-hidden rounded-[18px] bg-white text-start ring-1 ring-[#ece7dd]">
                  <div className="h-[92px] bg-gradient-to-br from-[#fff0df] to-[#f4b56a]">{it.image ? <img src={it.image} alt={it.name} className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-3xl">🍽️</span>}</div>
                  <div className="p-3"><p className="truncate text-sm font-bold">{tr(it.name,it.nameUr)}</p><p className="mt-1 text-sm font-extrabold text-brand">{formatPrice(cur, it.price)}</p></div>
                </button>
              ))}
            </div>
          </section>
        )}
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
          <motion.button initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }} transition={{ duration: 0.22 }} onClick={() => setCartOpen(true)} className="fixed inset-x-4 bottom-4 z-40 mx-auto flex h-16 max-w-[448px] items-center gap-3 rounded-[18px] bg-ink px-3.5 text-white shadow-[0_16px_35px_-12px_rgba(16,32,31,.55)]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-brand text-sm font-extrabold">{count}</span>
            <span className="min-w-0 flex-1 text-start"><span className="block text-xs text-white/60">Your order</span><span className="block truncate text-sm font-extrabold">{formatPrice(cur, totals.subtotal)}</span></span>
            <span className="flex h-11 items-center gap-1 rounded-[14px] bg-white/10 px-3 text-sm font-bold">View cart <ChevronRight size={17} /></span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cartOpen && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}>
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} className="flex max-h-[92vh] w-full max-w-[480px] flex-col rounded-t-[28px] bg-[#f7f4ee] text-ink">
              <div className="flex h-16 items-center gap-3 border-b border-[#ece7dd] px-4">
                <button type="button" onClick={() => setCartOpen(false)} aria-label="Back" className="grid h-11 w-11 place-items-center rounded-[14px] bg-white ring-1 ring-[#ece7dd]"><ArrowLeft size={19} /></button>
                <div className="min-w-0 flex-1"><h2 className="font-extrabold">Your order</h2><p className="truncate text-xs text-[#6b7a78]">{rest.name}</p></div>
                <span className="rounded-full bg-white px-3 py-2 text-[11px] font-bold ring-1 ring-[#ece7dd]">{effType === 'dinein' && tableParam ? `Dine in · T${tableParam}` : ORDER_TYPES[effType]}</span>
              </div>
              <div className="overflow-y-auto px-4 py-5">
                {lines.length === 0 ? <p className="py-10 text-center text-slate-500">Your cart is empty.</p> : (
                  <ul className="divide-y divide-slate-100">
                    {lines.map((l) => (
                      <li key={l.key} className="flex items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[12px] bg-gradient-to-br from-[#fff0df] to-[#f4b56a]">{l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center">🍽️</span>}</div>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{l.name}</p><p className="mt-1 text-xs text-[#6b7a78]">{l.variant && `${l.variant} · `}{l.extras && `${l.extras} · `}{formatPrice(cur, l.price)}</p></div>
                        <div className="flex h-11 items-center rounded-[14px] bg-[#f7f4ee] px-1">
                          <button onClick={() => dec(l.key)} aria-label="Remove one" className="grid h-10 w-10 place-items-center rounded-[10px]"><Minus size={15} /></button>
                          <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                          <button onClick={() => inc(l.key)} aria-label="Add one" className="grid h-10 w-10 place-items-center rounded-[10px]"><Plus size={15} /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 space-y-3">
                  {allowed.length > 1 && !tableParam && (
                    <div className="grid gap-2 rounded-[14px] bg-[#eee9df] p-1" style={{ gridTemplateColumns: `repeat(${allowed.length}, minmax(0,1fr))` }}>
                      {allowed.map((k) => { const I = typeIcon[k]; return (
                        <button key={k} onClick={() => setType(k)} className={cn('flex h-11 items-center justify-center gap-1 rounded-[11px] text-xs font-bold', type === k ? 'bg-white text-brand shadow-sm' : 'text-[#6b7a78]')}><I size={15} />{ORDER_TYPES[k]}</button>
                      ); })}
                    </div>
                  )}
                  <input className="h-12 rounded-[14px] border-0 bg-white px-3 text-sm ring-1 ring-[#ece7dd] outline-none focus:ring-brand" placeholder="Your name"
                    value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                  {effType === 'dinein' && <input className="h-12 rounded-[14px] border-0 bg-white px-3 text-sm ring-1 ring-[#ece7dd] outline-none focus:ring-brand" placeholder="Table number" inputMode="numeric"
                    value={f.table} disabled={Boolean(tableParam)} onChange={(e) => setF({ ...f, table: e.target.value })} />}
                  {effType !== 'dinein' && <input className="h-12 rounded-[14px] border-0 bg-white px-3 text-sm ring-1 ring-[#ece7dd] outline-none focus:ring-brand" placeholder="Phone number (required)" inputMode="tel"
                    value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}
                  {effType === 'delivery' && <textarea className="input" rows={2} placeholder="Full delivery address (required)" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}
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

      <AnimatePresence>
        {itemSheet && (
          <motion.div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/55 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setItemSheet(null)}>
            <motion.div drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0.12} onDragEnd={(_, info) => info.offset.y > 120 && setItemSheet(null)} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} className="flex max-h-[92vh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-[#f7f4ee]">
              <div className="relative h-[300px] shrink-0 bg-gradient-to-br from-[#fff0df] to-[#f4b56a]">
                {itemSheet.image ? <img src={itemSheet.image} alt={itemSheet.name} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-7xl">🍽️</span>}
                <button type="button" onClick={() => setItemSheet(null)} aria-label="Close" className="absolute end-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-ink/65 text-white backdrop-blur-md"><X size={20} /></button>
              </div>
              <div className="overflow-y-auto px-5 py-5">
                <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-extrabold text-ink">{tr(itemSheet.name, itemSheet.nameUr)}</h2>{itemSheet.popular && <span className="mt-2 inline-flex rounded-full bg-[#fff1e8] px-2.5 py-1 text-[11px] font-bold text-brand"><Flame size={12} className="me-1" /> Bestseller</span>}</div></div>
                {(itemSheet.description || itemSheet.descriptionUr) && <p className="mt-3 text-sm leading-6 text-[#6b7a78]">{tr(itemSheet.description, itemSheet.descriptionUr)}</p>}
                {P.has('variants') && itemSheet.variants?.length > 0 && <div className="mt-5"><p className="mb-2 text-sm font-extrabold">Size <span className="text-[11px] font-bold text-brand">Required</span></p><div className="space-y-2">{itemSheet.variants.map((v,i) => <label key={i} className={cn('flex min-h-11 items-center rounded-[14px] bg-white px-3 ring-1 ring-[#ece7dd]', itemVariant === i && 'ring-brand')}><input type="radio" name="size" checked={itemVariant === i} onChange={() => setItemVariant(i)} className="accent-[#e4572e]" /><span className="ms-3 flex-1 text-sm font-bold">{v.name}</span><span className="text-sm font-extrabold">{formatPrice(cur,v.price)}</span></label>)}</div></div>}
                {(itemSheet.extras || itemSheet.modifiers)?.length > 0 && <div className="mt-5"><p className="mb-2 text-sm font-extrabold">Add extras <span className="text-[11px] font-bold text-[#6b7a78]">Optional</span></p><div className="space-y-2">{(itemSheet.extras || itemSheet.modifiers).map((x,i) => <label key={i} className="flex min-h-11 items-center rounded-[14px] bg-white px-3 ring-1 ring-[#ece7dd]"><input type="checkbox" checked={itemExtra.some((e) => e.name === x.name)} onChange={(e) => setItemExtra((old) => e.target.checked ? [...old,x] : old.filter((v) => v.name !== x.name))} className="accent-[#e4572e]" /><span className="ms-3 flex-1 text-sm font-bold">{x.name}</span><span className="text-sm font-extrabold">+ {formatPrice(cur,x.price || 0)}</span></label>)}</div></div>}
                <div className="mt-5"><label className="mb-2 block text-sm font-extrabold">Special request</label><textarea rows={3} value={itemNote} onChange={(e) => setItemNote(e.target.value)} className="w-full rounded-[14px] border-0 bg-white p-3 text-sm ring-1 ring-[#ece7dd] outline-none focus:ring-brand" placeholder="Less spicy, no onions..." /></div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#ece7dd] bg-white p-4">
                <div className="flex h-12 items-center rounded-[14px] bg-[#f7f4ee] px-1"><button type="button" onClick={() => setItemQty((v) => Math.max(1,v-1))} className="grid h-10 w-10 place-items-center"><Minus size={18} /></button><span className="w-8 text-center text-sm font-extrabold">{itemQty}</span><button type="button" onClick={() => setItemQty((v) => v+1)} className="grid h-10 w-10 place-items-center"><Plus size={18} /></button></div>
                <button type="button" onClick={addFromSheet} className="h-12 flex-1 rounded-[14px] bg-brand text-sm font-extrabold text-white">Add to cart · {formatPrice(cur, (() => { const vs=P.has('variants')?itemSheet.variants||[]:[]; const base=vs.length?Number(vs[itemVariant]?.price||vs[0].price):Number(itemSheet.price||0); return (base+itemExtra.reduce((s,e)=>s+Number(e.price||0),0))*itemQty; })())}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
