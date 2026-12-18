import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, getDocs, increment, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bike, Clock, MapPin, Minus, Plus, Search, Send, ShoppingBag, Star, Store, Utensils, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { useRestaurantPlan } from '../context/useRestaurantPlan';
import { FullLoader, Spinner } from '../components/ui';
import { ORDER_TYPES, calcTotals, checkCoupon, openStatus, orderTypesOf, shortCode } from '../lib/orders';
import { cn, formatPrice, friendlyError, normalizePhone } from '../lib/utils';

const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
const MINE_KEY = 'menuqr-my-orders';
const readMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); } catch { return []; } };

export default function PublicMenuSafe() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const tableParam = sp.get('table') || sp.get('t') || '';
  const { settings } = usePlatform();
  const [rest, setRest] = useState(null);
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [lang, setLang] = useState('en');
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeCat, setActiveCat] = useState('');
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [type, setType] = useState('');
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '', table: tableParam, note: '' });
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [payment, setPayment] = useState('pay_at_counter');
  const [placing, setPlacing] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const rs = await getDocs(query(collection(db, 'restaurants'), where('slug', '==', slug), limit(1)));
        if (rs.empty) return setState('missing');
        const r = { id: rs.docs[0].id, ...rs.docs[0].data() };
        const [cs, is] = await Promise.all([getDocs(collection(db, 'restaurants', r.id, 'categories')), getDocs(collection(db, 'restaurants', r.id, 'items'))]);
        setRest(r); setCats(cs.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder)); setItems(is.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder)); setState('ok');
        const key = `viewed-${r.id}`; if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); updateDoc(doc(db, 'restaurants', r.id), { views: increment(1) }).catch(() => {}); }
      } catch { setState('missing'); }
    })();
  }, [slug]);

  const P = useRestaurantPlan(rest);
  const online = P.has('liveOrders');
  const waOnly = !online && P.has('whatsappOrder') && Boolean(rest?.phone);
  const canOrder = online || waOnly;
  const hours = openStatus(rest);
  const accepting = rest?.acceptingOrders !== false;
  const orderingOpen = canOrder && hours.open && accepting;
  const bilingual = P.has('bilingual') && rest?.languageMode === 'both';
  const cur = rest?.currency || settings.currency;
  const tr = (en, ur) => (lang === 'ur' && ur ? ur : en);
  const isUr = lang === 'ur';

  const allowed = useMemo(() => {
    const o = orderTypesOf(rest);
    return ['dinein', 'takeaway', 'delivery'].filter((k) => o[k] && (k !== 'delivery' || P.has('delivery')));
  }, [rest, P]);

  useEffect(() => {
    if (!allowed.length) return;
    setType((t) => allowed.includes(t) ? t : tableParam && allowed.includes('dinein') ? 'dinein' : allowed[0]);
  }, [allowed, tableParam]);

  useEffect(() => { if (rest) document.title = `${rest.name} | Menu`; }, [rest]);

  const filtered = useMemo(() => { const term = q.trim().toLowerCase(); return items.filter((i) => !term || `${i.name} ${i.nameUr || ''} ${i.description || ''}`.toLowerCase().includes(term)); }, [items, q]);
  const popular = filtered.filter((i) => i.popular).slice(0, 10);
  const sections = cats.map((c) => ({ ...c, list: filtered.filter((i) => i.categoryId === c.id) })).filter((c) => c.list.length);

  useEffect(() => {
    if (!sections.length) return;
    const obs = new IntersectionObserver((entries) => { const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (visible) setActiveCat(visible.target.dataset.cat); }, { rootMargin: '-130px 0px -65% 0px' });
    document.querySelectorAll('[data-cat]').forEach((el) => obs.observe(el)); return () => obs.disconnect();
  }, [sections.length, q, lang]);

  const lines = Object.values(cart);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const effType = type || allowed[0] || 'dinein';
  const totals = calcTotals({ lines, rest, type: effType, coupon });
  const rating = rest?.ratingCount > 0 ? rest.ratingSum / rest.ratingCount : 0;

  const inc = (key) => setCart((c) => ({ ...c, [key]: { ...c[key], qty: c[key].qty + 1 } }));
  const dec = (key) => setCart((c) => { const n = { ...c }; if (n[key].qty <= 1) delete n[key]; else n[key] = { ...n[key], qty: n[key].qty - 1 }; return n; });
  const goTo = (id) => document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const addDirect = (it) => {
    const variants = P.has('variants') ? it.variants || [] : [];
    const selected = variants[0]; const price = selected ? Number(selected.price) : Number(it.price || 0);
    const key = `${it.id}|${selected?.name || ''}`;
    setCart((c) => ({ ...c, [key]: { key, id: it.id, name: tr(it.name, it.nameUr), variant: selected?.name || '', price, qty: (c[key]?.qty || 0) + 1 } }));
  };

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponMsg('');
    try {
      const s = await getDoc(doc(db, 'restaurants', rest.id, 'coupons', couponCode.trim().toUpperCase()));
      if (!s.exists()) { setCoupon(null); setCouponMsg('Coupon not found.'); return; }
      const data = { id: s.id, ...s.data() }; const res = checkCoupon(data, totals.subtotal);
      if (!res.ok) { setCoupon(null); setCouponMsg(res.error); return; }
      setCoupon(data); setCouponMsg(`Coupon applied. You save ${formatPrice(cur, res.discount)}.`);
    } catch { setCouponMsg('Could not check the coupon.'); }
  };

  const validateCustomer = () => {
    if (!lines.length) return 'Your cart is empty.';
    if (!customer.name.trim()) return 'Please enter your name.';
    if (effType === 'dinein' && !customer.table.trim()) return 'Please enter your table number.';
    if (effType !== 'dinein' && normalizePhone(customer.phone).length < 10) return 'Please enter a valid phone number.';
    if (effType === 'delivery' && customer.address.trim().length < 8) return 'Please enter your full delivery address.';
    if (rest.minOrder > 0 && totals.subtotal < rest.minOrder) return `The minimum order is ${formatPrice(cur, rest.minOrder)}.`;
    if (coupon && totals.couponError) return totals.couponError;
    return '';
  };

  const orderData = (number) => ({
    number, type: effType, table: effType === 'dinein' ? customer.table.trim() : '',
    customerName: customer.name.trim(), phone: customer.phone.trim(), address: effType === 'delivery' ? customer.address.trim() : '', note: customer.note.trim(),
    items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })),
    subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon?.id || '', service: totals.service,
    tax: totals.tax, deliveryFee: totals.deliveryFee, total: totals.total, currency: cur, status: 'new',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });

  const placeOrder = async () => {
    const error = validateCustomer(); if (error) { setErr(error); return; }
    setErr(''); setPlacing(true);
    try {
      const number = shortCode(); const data = orderData(number);
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1) }).catch(() => {});
      if (data.couponCode) updateDoc(doc(db, 'restaurants', rest.id, 'coupons', data.couponCode), { used: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch {}
      setCart({}); setCartOpen(false); nav(`/track/${rest.id}/${ref.id}`);
    } catch (e) { console.error('Order placement failed:', e); setErr(`Could not place order: ${friendlyError(e)}`); } finally { setPlacing(false); }
  };

  const sendWhatsApp = async () => {
    const error = validateCustomer(); if (error) { setErr(error); return; }
    if (!rest.phone) { setErr('This restaurant has not added a WhatsApp number.'); return; }
    setErr(''); setPlacing(true);
    try {
      const number = shortCode(); const data = orderData(number);
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1), orderClicks: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch {}
      const message = [`*NEW ORDER #${number}*`, `Restaurant: ${rest.name}`, `Order type: ${ORDER_TYPES[effType]}`, effType === 'dinein' ? `Table: ${customer.table}` : '', `Customer: ${customer.name}`, effType !== 'dinein' ? `Phone: ${customer.phone}` : '', effType === 'delivery' ? `Address: ${customer.address}` : '', '', '*Order items:*', ...lines.map((l) => `• ${l.qty} × ${l.name}${l.variant ? ` (${l.variant})` : ''} - ${formatPrice(cur, l.price * l.qty)}`), '', `Subtotal: ${formatPrice(cur, totals.subtotal)}`, totals.discount ? `Discount: -${formatPrice(cur, totals.discount)}` : '', effType === 'delivery' ? `Delivery: ${totals.deliveryFee ? formatPrice(cur, totals.deliveryFee) : 'Free'}` : '', `*Grand Total: ${formatPrice(cur, totals.total)}*`, customer.note ? `Note: ${customer.note}` : ''].filter(Boolean).join('\n');
      setCart({}); setCartOpen(false); window.location.assign(`https://wa.me/${normalizePhone(rest.phone)}?text=${encodeURIComponent(message)}`);
    } catch (e) { console.error('WhatsApp order failed:', e); setErr(`Could not save the order: ${friendlyError(e)}`); } finally { setPlacing(false); }
  };

  if (state === 'loading') return <FullLoader />;
  if (state === 'missing') return <div className="grid min-h-screen place-items-center bg-[#f7f4ee] p-6 text-center"><div><p className="text-2xl font-extrabold">Menu not found</p></div></div>;
  if (!P.usable) return <div className="grid min-h-screen place-items-center bg-[#f7f4ee] p-6 text-center"><div><p className="text-2xl font-extrabold">{rest.name}</p><p className="mt-2 text-sm text-slate-500">This menu is not available right now.</p></div></div>;

  const renderItem = (it) => {
    const variants = P.has('variants') ? it.variants || [] : [];
    const soldOut = it.available === false; const name = tr(it.name, it.nameUr);
    return <article key={it.id} className={cn('flex min-h-[108px] items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]', soldOut && 'opacity-55')}>
      <div className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-[#f8b34b] to-[#e4572e]">{it.image ? <img src={it.image} alt={name} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-3xl">🍽️</span>}</div>
      <div className="min-w-0 flex-1"><div className="flex gap-2"><h3 className="flex-1 text-[15px] font-bold">{name}</h3>{it.popular && <span className="rounded-full bg-[#fff0e9] px-2 py-1 text-[10px] font-bold text-[#e4572e]">Bestseller</span>}</div>{(it.description || it.descriptionUr) && <p className="mt-1 line-clamp-2 text-xs text-[#6b7a78]">{tr(it.description, it.descriptionUr)}</p>}<p className="mt-2 text-[15px] font-extrabold">{variants.length ? 'from ' : ''}{formatPrice(cur, variants[0]?.price ?? it.price)}</p>{soldOut && <p className="text-xs font-bold text-slate-500">Sold out</p>}</div>
      <button type="button" disabled={soldOut || !orderingOpen} onClick={() => addDirect(it)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#e4572e] text-white disabled:opacity-40" aria-label={`Add ${name}`}><Plus size={20} /></button>
    </article>;
  };

  return <div className="mx-auto min-h-screen max-w-[480px] bg-[#f7f4ee] pb-28" dir={isUr ? 'rtl' : 'ltr'}>
    <section className="relative h-[190px] overflow-hidden bg-gradient-to-br from-[#f5a33a] to-[#e4572e]">{rest.coverImage ? <img src={rest.coverImage} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-6xl text-white/70">{rest.name?.[0] || '🍽️'}</div>}<div className="absolute inset-0 bg-gradient-to-b from-black/20 to-black/55" />{sp.get('src') === 'explore' && <Link to="/" className="absolute start-4 top-4 flex h-11 items-center gap-2 rounded-[14px] bg-black/35 px-3 text-xs font-bold text-white"><ArrowLeft size={15} /> All restaurants</Link>} {bilingual && <div className="absolute end-4 top-4 flex rounded-[14px] bg-black/35 p-1 text-xs font-bold text-white"><button type="button" onClick={() => setLang('en')} className={cn('h-9 rounded-[10px] px-3', lang === 'en' && 'bg-white text-ink')}>EN</button><button type="button" onClick={() => setLang('ur')} className={cn('h-9 rounded-[10px] px-3', lang === 'ur' && 'bg-white text-ink')}>اردو</button></div>}</section>

    <section className="relative z-10 -mt-[34px] mx-3 rounded-[18px] bg-white p-4 shadow-lg"><div className="flex items-start gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#e4572e]">{rest.logo ? <img src={rest.logo} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-2xl font-extrabold text-white">{rest.name?.[0]}</span>}</div><div className="min-w-0 flex-1"><h1 className="text-xl font-extrabold">{rest.name}</h1>{rest.description && <p className="mt-1 truncate text-xs text-[#6b7a78]">{tr(rest.description, rest.descriptionUr)}</p>}{rest.address && <p className="mt-1 flex items-center gap-1 text-xs text-[#6b7a78]"><MapPin size={12} />{rest.address}</p>}</div>{rating > 0 && <div className="text-end"><p className="flex items-center gap-1 text-sm font-extrabold"><Star size={14} fill="#e4572e" className="text-[#e4572e]" />{rating.toFixed(1)}</p><p className="text-[10px] text-[#6b7a78]">{rest.ratingCount} ratings</p></div>}</div><p className={cn('mt-3 flex items-center gap-2 text-xs font-bold', hours.open ? 'text-[#0a9d5c]' : 'text-slate-500')}><span className={cn('h-2 w-2 rounded-full', hours.open ? 'bg-[#0a9d5c]' : 'bg-slate-400')} />{hours.open ? `Open now · ${hours.text || 'until 11:30 PM'}` : 'Closed'}</p><div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-[#6b7a78]">{rest.prepTime > 0 && <span className="rounded-full bg-[#f7f4ee] px-3 py-2"><Clock size={12} className="inline" /> {rest.prepTime} min</span>}{allowed.includes('delivery') && <span className="rounded-full bg-[#f7f4ee] px-3 py-2"><Bike size={12} className="inline" /> {rest.deliveryFee > 0 ? formatPrice(cur, rest.deliveryFee) : 'Free delivery'}</span>}{rest.minOrder > 0 && <span className="rounded-full bg-[#f7f4ee] px-3 py-2">Min {formatPrice(cur, rest.minOrder)}</span>}</div></section>

    {allowed.length > 0 && <div className="mx-3 mt-4 grid grid-cols-3 rounded-[14px] bg-white p-1 ring-1 ring-[#ece7dd]">{allowed.map((k) => <button type="button" key={k} onClick={() => setType(k)} className={cn('min-h-11 rounded-[11px] text-xs font-bold', effType === k ? 'bg-[#e4572e] text-white' : 'text-[#6b7a78]')}>{k === 'dinein' ? (tableParam ? `Dine in · T${tableParam}` : 'Dine in') : ORDER_TYPES[k]}</button>)}</div>}

    <div className="sticky top-0 z-30 mt-4 border-y border-[#ece7dd] bg-[#f7f4ee]/95 backdrop-blur"><div className="flex gap-2 px-3 py-2"><button type="button" onClick={() => setSearchOpen((v) => !v)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white ring-1 ring-[#ece7dd]" aria-label="Search"><Search size={18} /></button>{searchOpen && <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search menu" className="h-11 min-w-0 flex-1 rounded-[14px] border-0 bg-white px-3 text-sm ring-1 ring-[#ece7dd]" />}<div className="scroll-hide flex min-w-0 flex-1 gap-2 overflow-x-auto">{popular.length > 0 && <button type="button" onClick={() => document.getElementById('popular')?.scrollIntoView({ behavior: 'smooth' })} className="h-11 shrink-0 px-3 text-xs font-bold text-[#e4572e]">Popular</button>}{sections.map((c) => <button type="button" key={c.id} onClick={() => goTo(c.id)} className={cn('h-11 shrink-0 px-3 text-xs font-bold', activeCat === c.id ? 'text-[#e4572e]' : 'text-[#6b7a78]')}>{tr(c.name, c.nameUr)}</button>)}</div></div></div>

    <main className="space-y-7 px-3 pt-5">{popular.length > 0 && <section id="popular" className="scroll-mt-28"><h2 className="mb-3 text-[17px] font-extrabold">Popular right now</h2><div className="scroll-hide flex gap-3 overflow-x-auto">{popular.map((it) => <button type="button" key={it.id} onClick={() => addDirect(it)} disabled={!orderingOpen} className="w-[138px] shrink-0 overflow-hidden rounded-[18px] bg-white text-start ring-1 ring-[#ece7dd]"><div className="h-[92px] bg-gradient-to-br from-[#f8b34b] to-[#e4572e]">{it.image ? <img src={it.image} alt={it.name} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-3xl">🍽️</span>}</div><div className="p-3"><p className="truncate text-[13px] font-bold">{tr(it.name, it.nameUr)}</p><p className="mt-1 text-sm font-extrabold text-[#e4572e]">{formatPrice(cur, it.price)}</p></div></button>)}</div></section>} {sections.map((c) => <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-28"><h2 className="mb-3 text-[17px] font-extrabold">{tr(c.name, c.nameUr)}</h2><div className="space-y-3">{c.list.map(renderItem)}</div></section>)}</main>

    <AnimatePresence>{canOrder && count > 0 && !cartOpen && <motion.button initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} type="button" onClick={() => setCartOpen(true)} className="fixed bottom-4 left-1/2 z-40 flex h-[62px] w-[calc(100%-24px)] max-w-[456px] -translate-x-1/2 items-center rounded-[18px] bg-[#10201f] px-3 text-white"><span className="grid h-9 w-9 place-items-center rounded-[12px] bg-[#e4572e] font-extrabold">{count}</span><span className="ms-3 flex-1 text-start text-sm font-bold">Your order · {formatPrice(cur, totals.subtotal)}</span><span className="text-sm font-bold">View cart ›</span></motion.button>}</AnimatePresence>

    <AnimatePresence>{cartOpen && <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}><motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="flex h-[100vh] w-full max-w-[480px] flex-col bg-[#f7f4ee]"><header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-[#ece7dd] px-4"><button type="button" onClick={() => setCartOpen(false)} className="grid h-11 w-11 place-items-center rounded-[14px] bg-white" aria-label="Back"><ArrowLeft size={20} /></button><div className="flex-1"><p className="font-extrabold">Your order</p><p className="text-xs text-[#6b7a78]">{rest.name}</p></div><span className="rounded-full bg-[#fff0e9] px-3 py-2 text-xs font-bold text-[#e4572e]">{effType === 'dinein' && tableParam ? `Dine in · T${tableParam}` : ORDER_TYPES[effType]}</span></header>
      <div className="flex-1 overflow-y-auto px-3 py-4 pb-28">{lines.length === 0 ? <p className="py-16 text-center text-sm text-[#6b7a78]">Your cart is empty.</p> : <div className="space-y-3">{lines.map((l) => <div key={l.key} className="flex items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{l.name}</p>{l.variant && <p className="text-xs text-[#6b7a78]">{l.variant}</p>}<p className="mt-1 text-sm font-extrabold text-[#e4572e]">{formatPrice(cur, l.price * l.qty)}</p></div><div className="flex h-11 items-center rounded-[14px] bg-[#f7f4ee]"><button type="button" onClick={() => dec(l.key)} className="grid h-11 w-9 place-items-center" aria-label="Decrease"><Minus size={15} /></button><span className="w-6 text-center text-sm font-bold">{l.qty}</span><button type="button" onClick={() => inc(l.key)} className="grid h-11 w-9 place-items-center" aria-label="Increase"><Plus size={15} /></button></div></div>)}</div>}
      {allowed.length > 1 && !tableParam && <div className="mt-4 grid grid-cols-3 gap-2">{allowed.map((k) => <button type="button" key={k} onClick={() => setType(k)} className={cn('min-h-12 rounded-[14px] bg-white text-xs font-bold ring-1 ring-[#ece7dd]', effType === k && 'ring-2 ring-[#e4572e] text-[#e4572e]')}>{k === 'dinein' ? 'Dine in' : k === 'takeaway' ? 'Takeaway' : 'Delivery'}</button>)}</div>}
      {online && <div className="mt-4 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]"><div className="flex gap-2"><input className="h-11 min-w-0 flex-1 rounded-[14px] bg-[#f7f4ee] px-3 text-sm" placeholder="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} /><button type="button" onClick={applyCoupon} className="h-11 rounded-[14px] bg-[#10201f] px-4 text-sm font-bold text-white">Apply</button></div>{couponMsg && <p className={cn('mt-2 text-xs font-bold', coupon ? 'text-[#0a9d5c]' : 'text-red-600')}>{couponMsg}</p>}</div>}
      <div className="mt-4 rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><p className="mb-3 text-sm font-extrabold">Customer details</p><div className="space-y-3"><input className="h-12 w-full rounded-[14px] bg-[#f7f4ee] px-3 text-sm" placeholder="Your name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />{effType === 'dinein' && <input className="h-12 w-full rounded-[14px] bg-[#f7f4ee] px-3 text-sm" placeholder="Table number" value={customer.table} disabled={Boolean(tableParam)} onChange={(e) => setCustomer({ ...customer, table: e.target.value })} />}{effType !== 'dinein' && <input className="h-12 w-full rounded-[14px] bg-[#f7f4ee] px-3 text-sm" placeholder="Phone number (required)" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} />}{effType === 'delivery' && <textarea className="w-full rounded-[14px] bg-[#f7f4ee] p-3 text-sm" rows={2} placeholder="Full delivery address (required)" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} />}<textarea className="w-full rounded-[14px] bg-[#f7f4ee] p-3 text-sm" rows={2} placeholder="Note for the kitchen" value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} /></div></div>
      <div className="mt-4 rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt className="text-[#6b7a78]">Subtotal</dt><dd className="font-bold">{formatPrice(cur, totals.subtotal)}</dd></div>{totals.discount > 0 && <div className="flex justify-between text-[#0a9d5c]"><dt>Discount</dt><dd>-{formatPrice(cur, totals.discount)}</dd></div>}{effType === 'delivery' && <div className="flex justify-between"><dt className="text-[#6b7a78]">Delivery</dt><dd>{totals.deliveryFee ? formatPrice(cur, totals.deliveryFee) : 'Free'}</dd></div>}<div className="flex justify-between border-t border-[#ece7dd] pt-3 text-base"><dt className="font-extrabold">Total</dt><dd className="font-extrabold">{formatPrice(cur, totals.total)}</dd></div></dl></div>
      <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={() => setPayment('pay_at_counter')} className={cn('h-12 rounded-[14px] bg-white text-xs font-bold ring-1 ring-[#ece7dd]', payment === 'pay_at_counter' && 'ring-2 ring-[#e4572e] text-[#e4572e]')}>Pay at counter</button><button type="button" onClick={() => effType === 'delivery' && setPayment('cash_on_delivery')} className={cn('h-12 rounded-[14px] bg-white text-xs font-bold ring-1 ring-[#ece7dd]', effType !== 'delivery' && 'opacity-40', payment === 'cash_on_delivery' && 'ring-2 ring-[#e4572e] text-[#e4572e]')}>Cash on delivery</button></div></div>
      <div className="border-t border-[#ece7dd] bg-white p-3">{err && <p className="mb-2 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{err}</p>}<button type="button" disabled={!lines.length || placing} onClick={online ? placeOrder : sendWhatsApp} className="h-14 w-full rounded-[14px] bg-[#e4572e] text-base font-extrabold text-white disabled:opacity-50">{placing ? <span className="inline-flex items-center gap-2"><Spinner /> Processing</span> : online ? `Place order · ${formatPrice(cur, totals.total)}` : `Send order on WhatsApp · ${formatPrice(cur, totals.subtotal)}`}</button></div>
    </motion.div></motion.div>}</AnimatePresence>
  </div>;
}
