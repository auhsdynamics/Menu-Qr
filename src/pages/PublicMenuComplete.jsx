import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, getDocs, increment, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bike, ChevronRight, Clock, MapPin, Minus, Plus, Search, Send, ShoppingBag, ShoppingBasket, Star, Store, Utensils, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { useRestaurantPlan } from '../context/useRestaurantPlan';
import { Spinner } from '../components/ui';
import { ORDER_TYPES, calcTotals, checkCoupon, openStatus, orderTypesOf, shortCode } from '../lib/orders';
import { cn, formatPrice, normalizePhone, brandVars } from '../lib/utils';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const MINE_KEY = 'menuqr-my-orders';
const readMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); } catch { return []; } };
const typeIcon = { dinein: Utensils, takeaway: ShoppingBag, delivery: Bike };

export default function PublicMenuComplete() {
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
  const [activeCat, setActiveCat] = useState('popular');
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [itemSheet, setItemSheet] = useState(null);
  const [itemVariant, setItemVariant] = useState(0);
  const [itemQty, setItemQty] = useState(1);
  const [itemExtras, setItemExtras] = useState([]);
  const [itemRequest, setItemRequest] = useState('');
  const [type, setType] = useState('');
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '', table: tableParam, note: '' });
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [payment, setPayment] = useState('pay_at_counter');
  const [placing, setPlacing] = useState(false);
  const [err, setErr] = useState('');
  const navRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const rs = await getDocs(query(collection(db, 'restaurants'), where('slug', '==', slug), limit(1)));
        if (rs.empty) return setState('missing');
        const r = { id: rs.docs[0].id, ...rs.docs[0].data() };
        const [cs, is] = await Promise.all([getDocs(collection(db, 'restaurants', r.id, 'categories')), getDocs(collection(db, 'restaurants', r.id, 'items'))]);
        setRest(r);
        setCats(cs.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder));
        setItems(is.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder));
        setState('ok');
        const key = `viewed-${r.id}`;
        if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); updateDoc(doc(db, 'restaurants', r.id), { views: increment(1) }).catch(() => {}); }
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
  const vars = useMemo(() => (rest && P.has('customTheme') && rest.brandColor ? brandVars(rest.brandColor) : {}), [rest, P]);

  const allowed = useMemo(() => {
    const o = orderTypesOf(rest);
    return ['dinein', 'takeaway', 'delivery'].filter((k) => o[k] && (k !== 'delivery' || P.has('delivery')));
  }, [rest, P]);

  useEffect(() => {
    if (!allowed.length) return;
    setType((t) => allowed.includes(t) ? t : tableParam && allowed.includes('dinein') ? 'dinein' : allowed[0]);
  }, [allowed, tableParam]);

  useEffect(() => { if (rest) document.title = `${rest.name} | Menu`; }, [rest]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return items.filter((i) => !term || `${i.name} ${i.nameUr || ''} ${i.description || ''}`.toLowerCase().includes(term));
  }, [items, q]);
  const popular = filtered.filter((i) => i.popular).slice(0, 10);
  const deals = P.has('deals') ? filtered.filter((i) => i.isDeal) : [];
  const sections = cats.map((c) => ({ ...c, list: filtered.filter((i) => i.categoryId === c.id && !(P.has('deals') && i.isDeal)) })).filter((c) => c.list.length);

  useEffect(() => {
    if (!sections.length) return;
    const obs = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActiveCat(visible.target.dataset.cat);
    }, { rootMargin: '-130px 0px -65% 0px' });
    document.querySelectorAll('[data-cat]').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [sections.length, q, lang]);

  useEffect(() => { navRef.current?.querySelector(`[data-chip="${activeCat}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [activeCat]);
  const goTo = (id) => document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const lines = Object.values(cart);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const effType = type || allowed[0] || 'dinein';
  const totals = calcTotals({ lines, rest, type: effType, coupon });
  const rating = rest?.ratingCount > 0 ? rest.ratingSum / rest.ratingCount : 0;
  const mine = useMemo(() => rest ? readMine().filter((o) => o.rid === rest.id && Date.now() - o.at < 6 * 36e5).slice(-1)[0] : null, [rest, cartOpen]);

  const inc = (key) => setCart((c) => ({ ...c, [key]: { ...c[key], qty: c[key].qty + 1 } }));
  const dec = (key) => setCart((c) => { const n = { ...c }; if (n[key].qty <= 1) delete n[key]; else n[key] = { ...n[key], qty: n[key].qty - 1 }; return n; });

  const openItem = (it) => { setItemSheet(it); setItemVariant(0); setItemQty(1); setItemExtras([]); setItemRequest(''); };
  const extrasOf = (it) => Array.isArray(it?.extras || it?.modifiers || it?.addOns) ? (it.extras || it.modifiers || it.addOns) : [];
  const itemExtrasCost = () => extrasOf(itemSheet).reduce((sum, x) => sum + (itemExtras.includes(typeof x === 'string' ? x : x.name) && typeof x === 'object' ? Number(x.price || 0) : 0), 0);
  const itemBasePrice = () => {
    if (!itemSheet) return 0;
    const variants = P.has('variants') ? itemSheet.variants || [] : [];
    return variants.length ? Number(variants[itemVariant]?.price || 0) : Number(itemSheet.price || 0);
  };
  const addSheet = () => {
    if (!itemSheet) return;
    const variants = P.has('variants') ? itemSheet.variants || [] : [];
    const selected = variants[itemVariant];
    const base = selected ? Number(selected.price) : Number(itemSheet.price || 0);
    const extrasNames = itemExtras.map((name) => { const x = extrasOf(itemSheet).find((v) => (typeof v === 'string' ? v : v.name) === name); return typeof x === 'object' ? `${name} (+${formatPrice(cur, x.price || 0)})` : name; });
    const option = [selected?.name, extrasNames.join(', ')].filter(Boolean).join(' · ');
    const price = base + itemExtrasCost();
    const key = `${itemSheet.id}|${option}|${itemRequest.trim()}`;
    setCart((c) => ({ ...c, [key]: { key, id: itemSheet.id, name: tr(itemSheet.name, itemSheet.nameUr), variant: option, note: itemRequest.trim(), price, qty: (c[key]?.qty || 0) + itemQty } }));
    setItemSheet(null);
  };
  const addDirect = (it) => {
    const variants = P.has('variants') ? it.variants || [] : [];
    const selected = variants[0];
    const price = selected ? Number(selected.price) : Number(it.price || 0);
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

  const placeOrder = async () => {
    const error = validateCustomer(); if (error) { setErr(error); return; }
    setErr(''); setPlacing(true);
    try {
      const number = shortCode();
      const data = { number, type: effType, table: effType === 'dinein' ? customer.table.trim() : '', customerName: customer.name.trim(), phone: customer.phone.trim(), address: effType === 'delivery' ? customer.address.trim() : '', note: customer.note.trim(), items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })), subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon?.id || '', service: totals.service, tax: totals.tax, deliveryFee: totals.deliveryFee, total: totals.total, currency: cur, status: 'new', paymentMethod: payment, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1) }).catch(() => {});
      if (data.couponCode) updateDoc(doc(db, 'restaurants', rest.id, 'coupons', data.couponCode), { used: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch {}
      setCart({}); setCartOpen(false); nav(`/track/${rest.id}/${ref.id}`);
    } catch { setErr('We could not send your order. Please try again.'); } finally { setPlacing(false); }
  };

  const sendWhatsApp = async () => {
    const error = validateCustomer(); if (error) { setErr(error); return; }
    if (!rest.phone) { setErr('This restaurant has not added a WhatsApp number.'); return; }
    setErr(''); setPlacing(true);
    try {
      const number = shortCode();
      const data = { number, type: effType, table: effType === 'dinein' ? customer.table.trim() : '', customerName: customer.name.trim(), phone: customer.phone.trim(), address: effType === 'delivery' ? customer.address.trim() : '', note: customer.note.trim(), items: lines.map((l) => ({ name: l.name, variant: l.variant, price: l.price, qty: l.qty })), subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon?.id || '', service: totals.service, tax: totals.tax, deliveryFee: totals.deliveryFee, total: totals.total, currency: cur, status: 'new', paymentMethod: payment, source: 'whatsapp', createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
      const ref = await addDoc(collection(db, 'restaurants', rest.id, 'orders'), data);
      updateDoc(doc(db, 'restaurants', rest.id), { orderCount: increment(1), orderClicks: increment(1) }).catch(() => {});
      try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine().slice(-9), { rid: rest.id, oid: ref.id, number, at: Date.now() }])); } catch {}
      const message = [`*NEW ORDER #${number}*`, `Restaurant: ${rest.name}`, `Order type: ${ORDER_TYPES[effType]}`, effType === 'dinein' ? `Table: ${customer.table}` : '', `Customer: ${customer.name}`, effType !== 'dinein' ? `Phone: ${customer.phone}` : '', effType === 'delivery' ? `Address: ${customer.address}` : '', '', '*Order items:*', ...lines.map((l) => `• ${l.qty} × ${l.name}${l.variant ? ` (${l.variant})` : ''} - ${formatPrice(cur, l.price * l.qty)}`), '', `Subtotal: ${formatPrice(cur, totals.subtotal)}`, totals.discount ? `Discount: -${formatPrice(cur, totals.discount)}` : '', effType === 'delivery' ? `Delivery: ${totals.deliveryFee ? formatPrice(cur, totals.deliveryFee) : 'Free'}` : '', `*Grand Total: ${formatPrice(cur, totals.total)}*`, customer.note ? `Note: ${customer.note}` : ''].filter(Boolean).join('\n');
      setCart({}); setCartOpen(false); window.location.assign(`https://wa.me/${normalizePhone(rest.phone)}?text=${encodeURIComponent(message)}`);
    } catch { setErr('Could not save the order. Please try again.'); } finally { setPlacing(false); }
  };

  if (state === 'loading') return <div className="mx-auto min-h-screen max-w-[480px] bg-[#f7f4ee] p-3"><div className="h-[190px] animate-pulse rounded-[18px] bg-slate-200" /><div className="-mt-8 mx-3 h-24 animate-pulse rounded-[18px] bg-white" /><div className="mt-6 flex gap-2">{[1,2,3].map((n) => <div key={n} className="h-10 w-24 animate-pulse rounded-full bg-slate-200" />)}</div><div className="mt-5 space-y-3">{[1,2,3].map((n) => <div key={n} className="h-24 animate-pulse rounded-[18px] bg-white" />)}</div></div>;
  if (state === 'missing') return <div className="grid min-h-screen place-items-center bg-[#f7f4ee] p-6 text-center"><div><p className="text-2xl font-extrabold">Menu not found</p><p className="mt-2 text-sm text-slate-500">Check the link or scan the QR code again.</p></div></div>;
  if (!P.usable) return <div className="grid min-h-screen place-items-center bg-[#f7f4ee] p-6 text-center"><div><p className="text-2xl font-extrabold">{rest.name}</p><p className="mt-2 text-sm text-slate-500">This menu is not available right now.</p></div></div>;

  const renderItem = (it) => {
    const variants = P.has('variants') ? it.variants || [] : [];
    const soldOut = it.available === false;
    const name = tr(it.name, it.nameUr);
    return <article key={it.id} dir={isUr ? 'rtl' : 'ltr'} className={cn('flex min-h-[108px] items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]', soldOut && 'opacity-55')}>
      <button type="button" disabled={soldOut || !orderingOpen} onClick={() => openItem(it)} className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-[#f8b34b] to-[#e4572e]">{it.image ? <img src={it.image} alt={name} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-3xl">🍽️</span>}</button>
      <button type="button" disabled={soldOut || !orderingOpen} onClick={() => openItem(it)} className="min-w-0 flex-1 self-stretch text-start"><div className="flex gap-2"><h3 className="flex-1 text-[15px] font-bold leading-snug">{name}</h3>{it.popular && <span className="rounded-full bg-[#fff0e9] px-2 py-1 text-[10px] font-bold text-[#e4572e]">Bestseller</span>}</div>{(it.description || it.descriptionUr) && <p className="mt-1 line-clamp-2 text-xs leading-4 text-[#6b7a78]">{tr(it.description, it.descriptionUr)}</p>}<p className="mt-2 text-[15px] font-extrabold">{variants.length ? 'from ' : ''}{formatPrice(cur, variants[0]?.price ?? it.price)}</p>{soldOut && <p className="mt-1 text-[11px] font-bold text-slate-500">Sold out</p>}</button>
      <button type="button" disabled={soldOut || !orderingOpen} onClick={() => variants.length || extrasOf(it).length ? openItem(it) : addDirect(it)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#e4572e] text-white disabled:opacity-40" aria-label={`Add ${name}`}><Plus size={20} /></button>
    </article>;
  };

  return <div className="mx-auto min-h-screen max-w-[480px] bg-[#f7f4ee] pb-28" style={vars} dir={isUr ? 'rtl' : 'ltr'}>
    <section className="relative h-[190px] overflow-hidden bg-gradient-to-br from-[#f5a33a] to-[#e4572e]">{rest.coverImage ? <img src={rest.coverImage} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-6xl text-white/70">{rest.name?.[0] || '🍽️'}</div>}<div className="absolute inset-0 bg-gradient-to-b from-black/20 to-black/55" />{sp.get('src') === 'explore' && <Link to="/explore" className="absolute start-4 top-4 flex h-11 items-center gap-2 rounded-[14px] bg-black/35 px-3 text-xs font-bold text-white backdrop-blur"><ArrowLeft size={15} /> All restaurants</Link>}<div className="absolute end-4 top-4 flex h-11 items-center rounded-[14px] bg-black/35 p-1 text-xs font-bold text-white backdrop-blur">{bilingual ? <><button type="button" onClick={() => setLang('en')} className={cn('h-9 rounded-[10px] px-3', lang === 'en' && 'bg-white text-ink')}>EN</button><button type="button" onClick={() => setLang('ur')} className={cn('h-9 rounded-[10px] px-3', lang === 'ur' && 'bg-white text-ink')}>اردو</button></> : null}</div></section>

    <section className="relative z-10 -mt-[34px] mx-3 rounded-[18px] bg-white p-4 shadow-lg"><div className="flex items-start gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#e4572e] ring-4 ring-white">{rest.logo ? <img src={rest.logo} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-2xl font-extrabold text-white">{rest.name?.[0] || 'R'}</span>}</div><div className="min-w-0 flex-1"><h1 className="text-xl font-extrabold">{rest.name}</h1>{rest.description && <p className="mt-1 truncate text-xs text-[#6b7a78]">{tr(rest.description, rest.descriptionUr)}</p>}{rest.address && <p className="mt-1 flex items-center gap-1 text-xs text-[#6b7a78]"><MapPin size={12} />{rest.address}</p>}</div>{rating > 0 && <div className="text-end"><p className="flex items-center gap-1 text-sm font-extrabold"><Star size={14} fill="#e4572e" className="text-[#e4572e]" />{rating.toFixed(1)}</p><p className="text-[10px] text-[#6b7a78]">{rest.ratingCount} ratings</p></div>}</div><p className={cn('mt-3 flex items-center gap-2 text-xs font-bold', hours.open ? 'text-[#0a9d5c]' : 'text-slate-500')}><span className={cn('h-2 w-2 rounded-full', hours.open ? 'bg-[#0a9d5c]' : 'bg-slate-400')} />{hours.open ? `Open now · ${hours.text || 'until 11:30 PM'}` : 'Closed'}</p><div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-[#6b7a78]">{rest.prepTime > 0 && <span className="rounded-full bg-[#f7f4ee] px-3 py-2">{rest.prepTime} min</span>}{allowed.includes('delivery') && <span className="rounded-full bg-[#f7f4ee] px-3 py-2">{rest.deliveryFee > 0 ? `${formatPrice(cur, rest.deliveryFee)} delivery` : 'Free delivery'}</span>}{rest.minOrder > 0 && <span className="rounded-full bg-[#f7f4ee] px-3 py-2">Min {formatPrice(cur, rest.minOrder)}</span>}</div></section>

    {canOrder && !orderingOpen && <div className="mx-3 mt-3 rounded-[14px] bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-900">{accepting ? `Closed. ${hours.text}` : 'We are not taking orders right now.'}</div>}
    {allowed.length > 0 && <div className="mx-3 mt-4 grid grid-cols-3 rounded-[14px] bg-white p-1 ring-1 ring-[#ece7dd]">{allowed.map((k) => <button type="button" key={k} onClick={() => setType(k)} className={cn('min-h-11 rounded-[11px] text-xs font-bold', effType === k ? 'bg-[#e4572e] text-white' : 'text-[#6b7a78]')}>{k === 'dinein' ? (tableParam ? `Dine in · T${tableParam}` : 'Dine in') : ORDER_TYPES[k]}</button>)}</div>}
    {mine && <Link to={`/track/${mine.rid}/${mine.oid}`} className="mx-3 mt-3 flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#0a9d5c] text-sm font-bold text-white"><Store size={15} /> Track order #{mine.number}</Link>}

    <div className="sticky top-0 z-30 mt-4 border-y border-[#ece7dd] bg-[#f7f4ee]/95 backdrop-blur"><div className="flex gap-2 px-3 py-2"><button type="button" onClick={() => setSearchOpen((v) => !v)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white ring-1 ring-[#ece7dd]" aria-label="Search"><Search size={18} /></button>{searchOpen && <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={isUr ? 'تلاش کریں' : 'Search menu'} className="h-11 min-w-0 flex-1 rounded-[14px] border-0 bg-white px-3 text-sm ring-1 ring-[#ece7dd]" />}<div ref={navRef} className="scroll-hide flex min-w-0 flex-1 gap-2 overflow-x-auto"><button type="button" data-chip="popular" onClick={() => goTo('popular')} className={cn('h-11 shrink-0 px-3 text-xs font-bold', activeCat === 'popular' ? 'text-[#e4572e]' : 'text-[#6b7a78]')}>Popular</button>{sections.map((c) => <button type="button" key={c.id} data-chip={c.id} onClick={() => goTo(c.id)} className={cn('h-11 shrink-0 px-3 text-xs font-bold', activeCat === c.id ? 'text-[#e4572e]' : 'text-[#6b7a78]')}>{tr(c.name, c.nameUr)}</button>)}</div></div></div>

    <main className="space-y-7 px-3 pt-5">{popular.length > 0 && <section id="cat-popular" data-cat="popular" className="scroll-mt-28"><h2 className="mb-3 text-[17px] font-extrabold">Popular right now</h2><div className="scroll-hide flex gap-3 overflow-x-auto">{popular.map((it) => <button type="button" key={it.id} onClick={() => orderingOpen && openItem(it)} className="w-[138px] shrink-0 overflow-hidden rounded-[18px] bg-white text-start ring-1 ring-[#ece7dd]"><div className="h-[92px] bg-gradient-to-br from-[#f8b34b] to-[#e4572e]">{it.image ? <img src={it.image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-3xl">🍽️</span>}</div><div className="p-3"><p className="truncate text-[13px] font-bold">{tr(it.name, it.nameUr)}</p><p className="mt-1 text-sm font-extrabold text-[#e4572e]">{formatPrice(cur, it.price)}</p></div></button>)}</div></section>}<button type="button" className="hidden" aria-hidden="true" />{sections.map((c) => <section key={c.id} id={`cat-${c.id}`} data-cat={c.id} className="scroll-mt-28"><h2 className="mb-3 text-[17px] font-extrabold">{tr(c.name, c.nameUr)}</h2><div className="space-y-3">{c.list.map(renderItem)}</div></section>)}</main>

    <AnimatePresence>{canOrder && count > 0 && !cartOpen && !itemSheet && <motion.button initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} type="button" onClick={() => setCartOpen(true)} className="fixed bottom-4 left-1/2 z-40 flex h-[62px] w-[calc(100%-24px)] max-w-[456px] -translate-x-1/2 items-center rounded-[18px] bg-[#10201f] px-3 text-white"><span className="grid h-9 w-9 place-items-center rounded-[12px] bg-[#e4572e] font-extrabold">{count}</span><span className="ms-3 flex-1 text-start text-sm font-bold">Your order · {formatPrice(cur, totals.subtotal)}</span><span className="text-sm font-bold">View cart ›</span></motion.button>}</AnimatePresence>

    <AnimatePresence>{itemSheet && <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setItemSheet(null)}><motion.div role="dialog" aria-modal="true" drag="y" dragConstraints={{ top: 0, bottom: 0 }} onDragEnd={(_, info) => info.offset.y > 100 && setItemSheet(null)} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-[#f7f4ee]"><div className="relative h-[300px] bg-gradient-to-br from-[#f8b34b] to-[#e4572e]">{itemSheet.image ? <img src={itemSheet.image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-7xl">🍽️</span>}<button type="button" onClick={() => setItemSheet(null)} className="absolute end-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white" aria-label="Close"><X size={20} /></button></div><div className="px-4 pb-28 pt-5"><div className="flex justify-between"><h2 className="text-xl font-extrabold">{tr(itemSheet.name, itemSheet.nameUr)}</h2><p className="font-extrabold text-[#e4572e]">{formatPrice(cur, itemSheet.price)}</p></div>{itemSheet.popular && <span className="mt-2 inline-block rounded-full bg-[#fff0e9] px-3 py-1.5 text-xs font-bold text-[#e4572e]">Bestseller</span>}{(itemSheet.description || itemSheet.descriptionUr) && <p className="mt-3 text-sm leading-6 text-[#6b7a78]">{tr(itemSheet.description, itemSheet.descriptionUr)}</p>}<fieldset className="mt-5"><legend className="mb-2 text-sm font-extrabold">Size {P.has('variants') && itemSheet.variants?.length > 0 && <span className="text-[#e4572e]">Required</span>}</legend>{P.has('variants') && itemSheet.variants?.map((v, i) => <label key={i} className={cn('mb-2 flex min-h-12 items-center rounded-[14px] bg-white px-3 ring-1 ring-[#ece7dd]', itemVariant === i && 'ring-2 ring-[#e4572e]')}><input type="radio" checked={itemVariant === i} onChange={() => setItemVariant(i)} className="accent-[#e4572e]" /><span className="ms-3 flex-1 text-sm font-bold">{v.name}</span><span className="text-sm font-bold">{formatPrice(cur, v.price)}</span></label>)}</fieldset>{extrasOf(itemSheet).length > 0 && <fieldset className="mt-5"><legend className="mb-2 text-sm font-extrabold">Add extras <span className="text-[#6b7a78]">Optional</span></legend>{extrasOf(itemSheet).map((x, i) => { const name = typeof x === 'string' ? x : x.name; const price = typeof x === 'object' ? Number(x.price || 0) : 0; return <label key={i} className="mb-2 flex min-h-12 items-center rounded-[14px] bg-white px-3 ring-1 ring-[#ece7dd]"><input type="checkbox" checked={itemExtras.includes(name)} onChange={(e) => setItemExtras((s) => e.target.checked ? [...s, name] : s.filter((n) => n !== name))} className="accent-[#e4572e]" /><span className="ms-3 flex-1 text-sm font-bold">{name}</span>{price > 0 && <span className="text-sm font-bold">+{formatPrice(cur, price)}</span>}</label>; })}</fieldset>}<label className="mt-5 block text-sm font-extrabold">Special request<textarea value={itemRequest} onChange={(e) => setItemRequest(e.target.value)} rows={3} placeholder="No onions, less spicy…" className="mt-2 w-full rounded-[14px] border-0 bg-white p-3 text-sm font-normal ring-1 ring-[#ece7dd]" /></label></div><div className="fixed bottom-0 left-1/2 z-[70] flex h-24 w-full max-w-[480px] -translate-x-1/2 items-center gap-3 border-t border-[#ece7dd] bg-white px-4"><div className="flex h-12 items-center rounded-[14px] bg-[#f7f4ee]"><button type="button" onClick={() => setItemQty((n) => Math.max(1, n - 1))} className="grid h-11 w-11 place-items-center"><Minus size={18} /></button><span className="w-8 text-center font-bold">{itemQty}</span><button type="button" onClick={() => setItemQty((n) => n + 1)} className="grid h-11 w-11 place-items-center"><Plus size={18} /></button></div><button type="button" onClick={addSheet} className="h-12 flex-1 rounded-[14px] bg-[#e4572e] text-sm font-extrabold text-white">Add to cart · {formatPrice(cur, (itemBasePrice() + itemExtrasCost()) * itemQty)}</button></div></motion.div></motion.div>}</AnimatePresence>

    <AnimatePresence>{cartOpen && <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}><motion.div role="dialog" aria-modal="true" drag="y" dragConstraints={{ top: 0, bottom: 0 }} onDragEnd={(_, info) => info.offset.y > 120 && setCartOpen(false)} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="flex h-[100vh] max-h-[100vh] w-full max-w-[480px] flex-col bg-[#f7f4ee]"><header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-[#ece7dd] px-4"><button type="button" onClick={() => setCartOpen(false)} className="grid h-11 w-11 place-items-center rounded-[14px] bg-white ring-1 ring-[#ece7dd]" aria-label="Back"><ArrowLeft size={20} /></button><div className="flex-1"><p className="font-extrabold">Your order</p><p className="text-xs text-[#6b7a78]">{rest.name}</p></div><span className="rounded-full bg-[#fff0e9] px-3 py-2 text-xs font-bold text-[#e4572e]">{effType === 'dinein' && tableParam ? `Dine in · T${tableParam}` : ORDER_TYPES[effType]}</span></header><div className="flex-1 overflow-y-auto px-3 py-4 pb-28">{lines.length === 0 ? <p className="py-16 text-center text-sm text-[#6b7a78]">Your cart is empty.</p> : <div className="space-y-3">{lines.map((l) => { const image = items.find((i) => i.id === l.id)?.image; return <div key={l.key} className="flex items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]"><div className="h-[64px] w-[64px] overflow-hidden rounded-[14px] bg-[#f8b34b]">{image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-2xl">🍽️</span>}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{l.name}</p>{l.variant && <p className="truncate text-xs text-[#6b7a78]">{l.variant}</p>}<p className="mt-1 text-sm font-extrabold text-[#e4572e]">{formatPrice(cur, l.price * l.qty)}</p></div><div className="flex h-11 items-center rounded-[14px] bg-[#f7f4ee]"><button type="button" onClick={() => dec(l.key)} className="grid h-11 w-9 place-items-center"><Minus size={15} /></button><span className="w-6 text-center text-sm font-bold">{l.qty}</span><button type="button" onClick={() => inc(l.key)} className="grid h-11 w-9 place-items-center"><Plus size={15} /></button></div></div>; })}</div>}<div className="mt-4 grid grid-cols-3 gap-2">{allowed.map((k) => { const I = typeIcon[k]; return <button type="button" key={k} onClick={() => setType(k)} className={cn('flex min-h-12 flex-col items-center justify-center rounded-[14px] bg-white text-[11px] font-bold ring-1 ring-[#ece7dd]', effType === k && 'ring-2 ring-[#e4572e] text-[#e4572e]')}><I size={17} />{ORDER_TYPES[k]}</button>; })}</div>{online && P.has('coupons') && <div className="mt-4 rounded-[18px] bg-white p-3 ring-1 ring-[#ece7dd]"><div className="flex gap-2"><input value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="Coupon code" className="h-11 min-w-0 flex-1 rounded-[14px] border-0 bg-[#f7f4ee] px-3 text-sm uppercase" /><button type="button" onClick={applyCoupon} className="h-11 rounded-[14px] bg-ink px-4 text-sm font-bold text-white">Apply</button></div>{(couponMsg || totals.couponError) && <p className={cn('mt-2 text-xs font-bold', coupon && !totals.couponError ? 'text-[#0a9d5c]' : 'text-red-600')}>{totals.couponError || couponMsg}</p>}</div>}<div className="mt-4 rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><p className="mb-3 text-sm font-extrabold">Customer details</p><div className="space-y-3"><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Your name" className="h-12 w-full rounded-[14px] border-0 bg-[#f7f4ee] px-3 text-sm" />{effType === 'dinein' && <input value={customer.table} disabled={Boolean(tableParam)} onChange={(e) => setCustomer({ ...customer, table: e.target.value })} placeholder="Table number" className="h-12 w-full rounded-[14px] border-0 bg-[#f7f4ee] px-3 text-sm" />}{effType !== 'dinein' && <input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} inputMode="tel" placeholder="Phone number (required)" className="h-12 w-full rounded-[14px] border-0 bg-[#f7f4ee] px-3 text-sm" />}{effType === 'delivery' && <textarea value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} rows={2} placeholder="Full delivery address (required)" className="w-full rounded-[14px] border-0 bg-[#f7f4ee] p-3 text-sm" />}<textarea value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} rows={2} placeholder="Note for the kitchen (optional)" className="w-full rounded-[14px] border-0 bg-[#f7f4ee] p-3 text-sm" /></div></div><div className="mt-4 rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt className="text-[#6b7a78]">Subtotal</dt><dd className="font-bold">{formatPrice(cur, totals.subtotal)}</dd></div>{totals.discount > 0 && <div className="flex justify-between text-[#0a9d5c]"><dt>Discount</dt><dd>-{formatPrice(cur, totals.discount)}</dd></div>}{totals.tax > 0 && <div className="flex justify-between"><dt className="text-[#6b7a78]">Tax</dt><dd>{formatPrice(cur, totals.tax)}</dd></div>}{effType === 'delivery' && <div className="flex justify-between"><dt className="text-[#6b7a78]">Delivery fee</dt><dd>{totals.deliveryFee ? formatPrice(cur, totals.deliveryFee) : 'Free'}</dd></div>}<div className="flex justify-between border-t border-[#ece7dd] pt-3 text-base"><dt className="font-extrabold">Total</dt><dd className="text-lg font-extrabold">{formatPrice(cur, totals.total)}</dd></div></dl></div><div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={() => setPayment('pay_at_counter')} className={cn('h-12 rounded-[14px] bg-white text-xs font-bold ring-1 ring-[#ece7dd]', payment === 'pay_at_counter' && 'ring-2 ring-[#e4572e] text-[#e4572e]')}>Pay at counter</button><button type="button" onClick={() => effType === 'delivery' && setPayment('cash_on_delivery')} className={cn('h-12 rounded-[14px] bg-white text-xs font-bold ring-1 ring-[#ece7dd]', effType !== 'delivery' && 'opacity-40', payment === 'cash_on_delivery' && effType === 'delivery' && 'ring-2 ring-[#e4572e] text-[#e4572e]')}>Cash on delivery</button></div></div><div className="fixed bottom-0 left-1/2 z-[90] w-full max-w-[480px] -translate-x-1/2 border-t border-[#ece7dd] bg-white p-3">{err && <p className="mb-2 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{err}</p>}<button type="button" disabled={!lines.length || placing} onClick={online ? placeOrder : sendWhatsApp} className="h-14 w-full rounded-[14px] bg-[#e4572e] text-base font-extrabold text-white disabled:opacity-50">{placing ? 'Processing…' : online ? `Place order · ${formatPrice(cur, totals.total)}` : `Send order on WhatsApp · ${formatPrice(cur, totals.subtotal)}`}</button></div></motion.div></motion.div>}</AnimatePresence>
  </div>;
}
