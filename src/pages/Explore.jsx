import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, increment, limit, query, updateDoc, where, onSnapshot } from 'firebase/firestore';
import { ArrowRight, Bike, Check, Clock3, Heart, MapPin, Menu, Search, Star, UtensilsCrossed, X, Navigation, ClipboardList, ShoppingBag } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Brand, CompanyLockup } from '../components/ui';
import { listingStatus, rankRestaurants, ratingOf } from '../lib/marketplace';
import { openStatus, orderTypesOf } from '../lib/orders';
import { cn, formatPrice } from '../lib/utils';

const FAV_KEY = 'menuqr-favs';
const readFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } };
const EMOJI = { BBQ: '🍖', Biryani: '🍛', Karahi: '🍲', 'Fast food': '🍟', Burgers: '🍔', Pizza: '🍕', Chinese: '🥡', Cafe: '☕', Desserts: '🍰', Beverages: '🥤', Breakfast: '🍳', Seafood: '🦐' };
const emojiFor = (r) => EMOJI[r.cuisines?.[0]] || '🍽️';
const hue = (str = '') => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const banners = [
  { emoji: '🚴', eyebrow: 'A little extra', title: 'Free delivery picks', detail: 'Good food, delivered for less.', tone: 'from-[#e4572e] to-[#f28a43]' },
  { emoji: '✨', eyebrow: 'Made for you', title: 'Find a new favourite', detail: 'Discover local kitchens nearby.', tone: 'from-[#0e2a28] to-[#1a5650]' },
  { emoji: '🍽️', eyebrow: 'Order direct', title: 'Your city, your table', detail: 'Every order goes to the restaurant.', tone: 'from-[#bf6a20] to-[#eaa43c]' },
];

function Cover({ r, className = '', alt = '' }) {
  if (r.coverImage) return <img src={r.coverImage} alt={alt || `${r.name} cover`} className={cn('object-cover', className)} loading="lazy" />;
  const h = hue(r.name);
  return <div className={cn('relative grid place-items-center overflow-hidden', className)} style={{ background: `linear-gradient(135deg, hsl(${h} 70% 46%), hsl(${(h + 40) % 360} 75% 34%))` }} aria-label={`${r.name} cover`}><span className="select-none text-6xl drop-shadow-lg" aria-hidden="true">{emojiFor(r)}</span><span className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-xl" /></div>;
}

function RestaurantCard({ r, fav, onFav, onOpen, currency, compact = false }) {
  const hours = openStatus(r);
  const rating = ratingOf(r);
  const delivery = orderTypesOf(r).delivery;
  const free = delivery && Number(r.deliveryFee) === 0;
  return (
    <article className={cn('group relative h-full overflow-hidden rounded-[22px] border border-[#eae4d8] bg-white shadow-[0_5px_18px_rgba(15,31,30,.05)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_32px_rgba(15,31,30,.13)] motion-reduce:transform-none motion-reduce:transition-none', !hours.open && 'saturate-[.78]')}>
      <button type="button" onClick={() => onOpen(r)} aria-label={`Open ${r.name}`} className="block w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e4572e]/30">
        <div className="relative overflow-hidden">
          <Cover r={r} alt={`${r.name} restaurant`} className={cn('w-full object-cover', compact ? 'h-36' : 'h-48 sm:h-44')} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
          {r.featured && <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-extrabold text-[#0f1f1e] shadow-sm">✦ Featured</span>}
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs font-bold text-white backdrop-blur"><Clock3 size={13} />{r.prepTime ? `${r.prepTime} min` : 'Time varies'}</span>
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 truncate text-[17px] font-extrabold leading-tight tracking-[-.02em] text-[#0f1f1e]">{r.name}</h3>
            {r.ratingCount > 0 && <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#fff2c8] px-2 py-1 text-xs font-extrabold text-[#8a5b00]"><Star size={12} fill="currentColor" />{rating.toFixed(1)}</span>}
          </div>
          <p className="mt-1.5 truncate text-[13px] text-[#667775]">{(r.cuisines || []).join(' · ') || r.description || 'Restaurant'}{r.area ? ` · ${r.area}` : ''}</p>
          <div className="mt-4 flex items-center gap-2 border-t border-[#f0ece4] pt-3 text-[11px] font-bold">
            {delivery && r.deliveryFee != null && <span className={cn('inline-flex items-center gap-1', free ? 'text-[#0a9d5c]' : 'text-[#667775]')}><Bike size={13} />{free ? 'Free delivery' : formatPrice(currency, r.deliveryFee)}</span>}
            <span className={cn('ml-auto inline-flex items-center gap-1', hours.open ? 'text-[#0a9d5c]' : 'text-[#8a9290]')}><span className="h-1.5 w-1.5 rounded-full bg-current" />{hours.enabled ? (hours.open ? 'Open' : 'Closed') : 'Open'}</span>
            {r.ratingCount > 0 && <span className="text-[#8a9290]">{r.ratingCount} ratings</span>}
          </div>
        </div>
      </button>
      <button type="button" onClick={() => onFav(r.id)} aria-label={fav ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full border border-white/30 bg-white/75 text-[#0f1f1e] shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e4572e]/40"><Heart size={18} className={fav ? 'fill-[#e4572e] text-[#e4572e]' : ''} /></button>
    </article>
  );
}

function SkeletonCard() { return <div className="animate-pulse overflow-hidden rounded-[22px] border border-[#eae4d8] bg-white"><div className="h-48 bg-[#eee9df] sm:h-44" /><div className="space-y-3 p-4"><div className="h-4 w-2/3 rounded bg-[#eee9df]" /><div className="h-3 w-4/5 rounded bg-[#f3f0e9]" /><div className="mt-5 h-4 rounded bg-[#f3f0e9]" /></div></div>; }

export default function Explore() {
  const { settings, getPlan } = usePlatform();
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState('recommended');
  const [only, setOnly] = useState({ open: false, delivery: false, top: false, free: false, favs: false });
  const [favs, setFavs] = useState(readFavs);
  const [menuOpen, setMenuOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackCode, setTrackCode] = useState('');

  useEffect(() => {
    const qy = query(collection(db, 'restaurants'), where('marketplaceOn', '==', true), limit(120));
    return onSnapshot(qy, (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setRows([]));
  }, []);

  const toggleFav = (id) => setFavs((f) => {
    const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
    try { localStorage.setItem(FAV_KEY, JSON.stringify(n)); } catch { /* ignore */ }
    return n;
  });

  const listed = useMemo(() => (rows || []).filter((r) => listingStatus(r, settings, getPlan).listed), [rows, settings, getPlan]);
  const cities = useMemo(() => [...new Set(listed.map((r) => r.city).filter(Boolean))].sort(), [listed]);
  const cuisines = useMemo(() => {
    const used = new Set(listed.flatMap((r) => r.cuisines || []));
    return (settings.cuisines || []).filter((c) => used.has(c));
  }, [listed, settings.cuisines]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const f = listed.filter((r) => {
      if (term && !`${r.name} ${(r.cuisines || []).join(' ')} ${r.area || ''} ${r.city || ''} ${r.description || ''}`.toLowerCase().includes(term)) return false;
      if (cuisine && !(r.cuisines || []).includes(cuisine)) return false;
      if (city && r.city !== city) return false;
      if (only.open && !openStatus(r).open) return false;
      if (only.delivery && !orderTypesOf(r).delivery) return false;
      if (only.top && ratingOf(r) < 4) return false;
      if (only.free && (!orderTypesOf(r).delivery || Number(r.deliveryFee) !== 0)) return false;
      if (only.favs && !favs.includes(r.id)) return false;
      return true;
    });
    return rankRestaurants(f, getPlan, sort);
  }, [listed, q, cuisine, city, only, favs, sort, getPlan]);
  const filtering = Boolean(q || cuisine || city || only.open || only.delivery || only.top || only.free || only.favs);
  const featured = useMemo(() => shown.filter((r) => r.featured).slice(0, 4), [shown]);
  const openNow = useMemo(() => listed.filter((r) => openStatus(r).open && (!city || city === r.city)), [listed, city]);
  const averageRating = useMemo(() => { const rated = listed.filter((r) => r.ratingCount > 0); return rated.length ? (rated.reduce((sum, r) => sum + ratingOf(r), 0) / rated.length).toFixed(1) : null; }, [listed]);
  const averageTime = useMemo(() => { const timed = listed.filter((r) => Number(r.prepTime) > 0); return timed.length ? Math.round(timed.reduce((sum, r) => sum + Number(r.prepTime), 0) / timed.length) : null; }, [listed]);
  const collage = useMemo(() => [...listed].sort((a, b) => ratingOf(b) - ratingOf(a)).slice(0, 3), [listed]);
  const topRated = collage[0];

  const open = (r) => {
    updateDoc(doc(db, 'restaurants', r.id), { mpClicks: increment(1) }).catch(() => {});
    nav(`/${r.slug}?src=explore`);
  };
  const clearAll = () => { setQ(''); setCuisine(''); setCity(''); setOnly({ open: false, delivery: false, top: false, free: false, favs: false }); };
  const toggleOnly = (key) => setOnly((o) => ({ ...o, [key]: !o[key] }));
  const submitTrack = (e) => {
    e.preventDefault();
    const parts = trackCode.trim().replace(/^#/, '').split(/[/:\s]+/).filter(Boolean);
    if (parts.length >= 2) nav(`/track/${parts[0]}/${parts[1]}`);
  };
  const Chip = ({ active, onClick, children }) => <button type="button" onClick={onClick} aria-pressed={active} className={cn('min-h-11 shrink-0 rounded-full border px-4 text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e4572e]/25 motion-reduce:transition-none', active ? 'border-[#0f1f1e] bg-[#0f1f1e] text-white' : 'border-[#eae4d8] bg-white text-[#465653] hover:border-[#cfc6b8]')}>{children}</button>;

  return (
    <div className="min-h-screen bg-[#fbf8f3] pb-24 text-[#0f1f1e] md:pb-0">
      <header className="sticky top-0 z-40 border-b border-[#eae4d8]/80 bg-[#fbf8f3]/90 backdrop-blur-xl">
        <nav className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-4 sm:px-8 lg:px-16" aria-label="Main navigation">
          <Link to="/" aria-label={`${settings.appName} Explore`}><Brand name={settings.appName} /></Link>
          <label className="hidden min-h-11 items-center gap-2 rounded-full border border-[#eae4d8] bg-white px-4 text-sm font-semibold text-[#465653] md:flex"><MapPin size={16} className="text-[#0a9d5c]" /><select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Choose city" className="max-w-36 bg-transparent outline-none"><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
          <div className="hidden items-center gap-6 lg:flex"><a className="text-sm font-semibold text-[#667775] hover:text-[#0f1f1e]" href="#how-it-works">How it works</a><button onClick={() => { setOnly((o) => ({ ...o, favs: !o.favs })); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="text-sm font-semibold text-[#667775] hover:text-[#0f1f1e]">Favourites</button><button onClick={() => setTrackOpen(true)} className="text-sm font-semibold text-[#667775] hover:text-[#0f1f1e]">Track order</button><Link to="/for-restaurants" className="inline-flex min-h-11 items-center rounded-[13px] border border-[#eae4d8] bg-white px-4 text-sm font-bold hover:bg-[#f5f0e7]">For restaurants</Link><Link to="/login" className="inline-flex min-h-11 items-center rounded-[13px] bg-gradient-to-r from-[#e4572e] to-[#ff7a45] px-5 text-sm font-extrabold text-white shadow-[0_6px_14px_rgba(228,87,46,.2)]">Log in</Link></div>
          <button type="button" onClick={() => setMenuOpen((v) => !v)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} className="grid h-11 w-11 place-items-center rounded-xl border border-[#eae4d8] bg-white lg:hidden">{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </nav>
        {menuOpen && <div className="grid gap-2 border-t border-[#eae4d8] bg-[#fbf8f3] px-4 py-3 lg:hidden"><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#eae4d8] bg-white px-3"><MapPin size={16} /><select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Choose city" className="flex-1 bg-transparent"><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label><a href="#how-it-works" onClick={() => setMenuOpen(false)} className="rounded-xl p-3 font-semibold">How it works</a><button onClick={() => { setOnly((o) => ({ ...o, favs: !o.favs })); setMenuOpen(false); }} className="rounded-xl p-3 text-left font-semibold">Favourites</button><button onClick={() => { setTrackOpen(true); setMenuOpen(false); }} className="rounded-xl p-3 text-left font-semibold">Track order</button><div className="flex gap-2"><Link to="/for-restaurants" className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#eae4d8] bg-white font-bold">For restaurants</Link><Link to="/login" className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#e4572e] font-bold text-white">Log in</Link></div></div>}
      </header>

      <section className="relative mx-auto grid max-w-[1440px] items-center gap-10 px-4 pb-10 pt-9 sm:px-8 sm:pb-14 sm:pt-14 lg:grid-cols-[1.05fr_.95fr] lg:px-16 lg:pb-20 lg:pt-16">
        <div className="relative z-10">
          <div className="mb-5 inline-flex min-h-9 items-center gap-2 rounded-full bg-[#e5f4e9] px-3.5 text-[12px] font-extrabold text-[#087b49]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#0a9d5c] motion-reduce:animate-none" />{rows === null ? 'Finding restaurants near you' : `${openNow.length} ${openNow.length === 1 ? 'restaurant' : 'restaurants'} open now${city ? ` in ${city}` : ''}`}</div>
          <h1 className="max-w-[700px] text-[38px] font-black leading-[1.05] tracking-[-.035em] sm:text-5xl lg:text-[64px]">Order from the best <span className="text-[#e4572e]">restaurants</span> in your city.</h1>
          <p className="mt-4 max-w-xl text-[15px] leading-7 text-[#667775] sm:text-base">Discover the local spots you love. Browse their menus, order directly, and follow along while your meal is prepared.</p>
          <div className="mt-6 flex flex-col gap-2 rounded-[20px] border border-[#eae4d8] bg-white p-2 shadow-[0_14px_35px_rgba(15,31,30,.09)] sm:flex-row sm:items-center">
            <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3"><Search size={19} className="shrink-0 text-[#667775]" /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' })} placeholder="Restaurant, cuisine or area" aria-label="Search restaurants" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#98a19e] focus-visible:ring-0" />{q && <button onClick={() => setQ('')} aria-label="Clear search" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#f6f2eb]"><X size={16} /></button>}</div>
            <label className="flex min-h-12 items-center gap-2 border-t border-[#f0ece4] px-3 text-sm text-[#667775] sm:border-l sm:border-t-0"><MapPin size={17} className="text-[#0a9d5c]" /><select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Search by city" className="min-w-0 flex-1 bg-transparent font-semibold outline-none"><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
            <button onClick={() => document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' })} className="min-h-12 rounded-[14px] bg-gradient-to-r from-[#e4572e] to-[#ff7a45] px-6 text-sm font-extrabold text-white shadow-sm hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e4572e]/25">Search</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2"><span className="mr-1 text-xs font-bold text-[#667775]">Popular</span>{cuisines.slice(0, 4).map((c) => <button key={c} onClick={() => { setCuisine(c); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="min-h-10 rounded-full border border-[#eae4d8] bg-white px-3.5 text-xs font-semibold text-[#465653] hover:border-[#e4572e]">{EMOJI[c] || '🍽️'} {c}</button>)}</div>
          <div className="mt-7 grid max-w-xl grid-cols-3 divide-x divide-[#eae4d8]">
            {averageRating && <div className="pr-3"><p className="flex items-center gap-1.5 text-lg font-extrabold"><Star size={16} className="fill-[#f3b51b] text-[#f3b51b]" />{averageRating}</p><p className="mt-1 text-[11px] text-[#667775]">Average rating</p></div>}
            {averageTime && <div className="px-3"><p className="text-lg font-extrabold">{averageTime} min</p><p className="mt-1 text-[11px] text-[#667775]">Average prep time</p></div>}
            {listed.length > 0 && <div className="px-3"><p className="text-sm font-extrabold">Direct</p><p className="mt-1 text-[11px] text-[#667775]">Orders go to the restaurant</p></div>}
          </div>
        </div>
        <div className="relative hidden min-h-[440px] lg:block" aria-label="Popular local restaurants">
          {collage.length ? collage.map((r, i) => <div key={r.id} className={cn('absolute overflow-hidden rounded-[26px] border-[5px] border-white shadow-[0_24px_55px_rgba(15,31,30,.2)]', i === 0 ? 'left-[5%] top-[9%] z-20 h-[300px] w-[48%] rotate-[-7deg]' : i === 1 ? 'right-[2%] top-[1%] z-10 h-[280px] w-[43%] rotate-[7deg]' : 'bottom-[3%] right-[18%] z-30 h-[230px] w-[42%] rotate-[4deg]')}><Cover r={r} alt={`${r.name} restaurant`} className="h-full w-full" /><div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent" /><div className="absolute bottom-4 left-4 text-white"><p className="text-lg font-extrabold">{r.name}</p><p className="mt-1 flex items-center gap-1 text-sm"><Star size={13} className="fill-yellow-300 text-yellow-300" />{ratingOf(r).toFixed(1)} · {(r.cuisines || []).slice(0, 2).join(' · ')}</p></div></div>) : <div className="absolute inset-8 grid place-items-center rounded-[30px] bg-gradient-to-br from-[#f4d4ad] to-[#e4efe6] text-8xl">🍽️</div>}
          {topRated && <div className="absolute right-[-2%] top-[48%] z-40 flex items-center gap-3 rounded-2xl border border-white/70 bg-white/85 p-3 shadow-xl backdrop-blur-xl"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff3d1] text-[#9b6800]"><Star size={18} fill="currentColor" /></div><div><p className="text-[10px] font-bold uppercase tracking-wide text-[#667775]">Top rated nearby</p><p className="max-w-32 truncate text-sm font-extrabold">{topRated.name} · {ratingOf(topRated).toFixed(1)}</p></div></div>}
          <div className="absolute bottom-[4%] left-[2%] z-40 flex items-center gap-3 rounded-2xl border border-white/70 bg-white/85 p-3 shadow-xl backdrop-blur-xl"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e5f4e9] text-[#0a9d5c]"><Bike size={19} /></span><div><p className="text-[10px] font-bold uppercase tracking-wide text-[#667775]">Order #2048 · Preparing</p><p className="text-sm font-extrabold">The kitchen is on it</p></div><span className="ml-2 h-2 w-2 rounded-full bg-[#0a9d5c]" /></div>
        </div>
      </section>

      <main className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-16">
        <section className="pb-9" aria-labelledby="categories-title"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#e4572e]">Find your craving</p><h2 id="categories-title" className="mt-1 text-xl font-extrabold tracking-[-.025em] sm:text-2xl">Browse by category</h2></div><button onClick={() => { setCuisine(''); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="hidden text-sm font-bold text-[#e4572e] sm:block">View all <ArrowRight size={15} className="inline" /></button></div><div className="scroll-hide flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">{cuisines.map((c) => <button key={c} onClick={() => { setCuisine(cuisine === c ? '' : c); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className={cn('flex min-h-[86px] min-w-[132px] items-center gap-3 rounded-[18px] border px-4 text-left transition hover:-translate-y-0.5 hover:border-[#f0b49f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e4572e]/20 motion-reduce:transition-none md:min-w-0', cuisine === c ? 'border-[#e4572e] bg-[#fff2ed]' : 'border-[#eae4d8] bg-white')}><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fbf8f3] text-2xl">{EMOJI[c] || '🍽️'}</span><span className="text-sm font-bold">{c}</span></button>)}</div></section>

        <section className="pb-10" aria-label="Marketplace highlights"><div className="grid gap-3 md:grid-cols-3">{banners.map((b) => <div key={b.title} className={cn('relative flex min-h-[130px] items-center overflow-hidden rounded-[22px] bg-gradient-to-r p-5 text-white', b.tone)}><div><p className="text-[10px] font-extrabold uppercase tracking-[.17em] text-white/70">{b.eyebrow}</p><h3 className="mt-1 text-lg font-extrabold">{b.title}</h3><p className="mt-1 text-xs text-white/80">{b.detail}</p></div><span className="absolute -right-1 bottom-[-18px] text-7xl opacity-90" aria-hidden="true">{b.emoji}</span></div>)}</div></section>

        {!filtering && featured.length > 0 && <section className="pb-12" aria-labelledby="featured-title"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#e4572e]">Handpicked for you</p><h2 id="featured-title" className="mt-1 text-xl font-extrabold tracking-[-.025em] sm:text-2xl">Featured restaurants</h2></div><a href="#restaurants" className="text-sm font-bold text-[#e4572e]">Explore all <ArrowRight size={15} className="inline" /></a></div><div className="scroll-hide -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4">{featured.map((r) => <div key={r.id} className="w-[78vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none"><RestaurantCard r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} compact /></div>)}</div></section>}

        <section id="restaurants" className="scroll-mt-32 pb-16" aria-labelledby="restaurants-title"><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#e4572e]">Made around you</p><h2 id="restaurants-title" className="mt-1 text-xl font-extrabold tracking-[-.025em] sm:text-2xl">{city ? `All restaurants in ${city}` : 'All restaurants'}</h2></div><p className="text-sm font-semibold text-[#667775]">{shown.length} places</p></div>
          <div className="sticky top-[68px] z-30 -mx-4 mb-5 border-y border-[#eae4d8]/80 bg-[#fbf8f3]/90 px-4 py-3 backdrop-blur-xl sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0"><div className="scroll-hide flex gap-2 overflow-x-auto pb-1"><Chip active={!filtering} onClick={clearAll}>All</Chip><Chip active={only.open} onClick={() => toggleOnly('open')}>Open now</Chip><Chip active={only.delivery} onClick={() => toggleOnly('delivery')}>Delivery</Chip><Chip active={only.top} onClick={() => toggleOnly('top')}>4.0+</Chip><Chip active={only.free} onClick={() => toggleOnly('free')}>Free delivery</Chip><Chip active={only.favs} onClick={() => toggleOnly('favs')}><Heart size={14} className="mr-1 inline" />Favourites</Chip><label className="flex min-h-11 shrink-0 items-center rounded-full border border-[#eae4d8] bg-white px-3 text-xs font-bold text-[#465653]"><select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort restaurants" className="bg-transparent outline-none"><option value="recommended">Recommended</option><option value="rating">Top rated</option><option value="orders">Most ordered</option><option value="newest">Newest</option></select></label></div></div>
          {rows === null ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((n) => <SkeletonCard key={n} />)}</div> : settings.marketplaceEnabled === false ? <p className="rounded-[22px] border border-[#eae4d8] bg-white py-20 text-center text-[#667775]">The restaurant list is not available right now.</p> : shown.length === 0 ? <div className="mx-auto max-w-md rounded-[24px] border border-[#eae4d8] bg-white px-6 py-14 text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#fbf8f3] text-[#667775]"><UtensilsCrossed size={28} /></span><h3 className="mt-4 text-xl font-extrabold">{filtering ? 'No restaurants match just yet' : 'No restaurants nearby yet'}</h3><p className="mt-2 text-sm leading-6 text-[#667775]">{filtering ? 'Try adjusting your search or filters to find more places.' : 'We are getting your neighborhood ready. Check back soon.'}</p>{filtering && <button onClick={clearAll} className="mt-5 min-h-11 rounded-[13px] bg-[#0f1f1e] px-5 font-bold text-white">Clear filters</button>}</div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{shown.map((r) => <RestaurantCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} />)}</div>}
        </section>

        <section id="how-it-works" className="scroll-mt-24 pb-16"><div className="mx-auto max-w-2xl text-center"><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#e4572e]">Easy as 1, 2, 3</p><h2 className="mt-2 text-2xl font-extrabold tracking-[-.03em] sm:text-3xl">A better way to order local</h2><p className="mt-2 text-sm text-[#667775]">Everything you need for a delicious meal, right here.</p></div><div className="mt-7 grid gap-4 md:grid-cols-3">{[[Search, 'Browse nearby', 'Find restaurants and cuisines you love, all in one place.'], [ShoppingBag, 'Pick your meal', 'Explore the menu and choose exactly what you are craving.'], [Navigation, 'Order and track', 'Send your order straight to the restaurant and follow its progress.']].map(([Icon, title, detail], i) => <article key={title} className="rounded-[22px] border border-[#eae4d8] bg-white p-6"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#fff0e9] text-[#e4572e]"><Icon size={22} /></span><p className="mt-5 text-xs font-extrabold text-[#e4572e]">0{i + 1}</p><h3 className="mt-1 text-lg font-extrabold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#667775]">{detail}</p></article>)}</div></section>

        <section className="relative mb-16 overflow-hidden rounded-[28px] bg-[#0e2a28] px-6 py-9 text-white sm:px-10 sm:py-12 lg:flex lg:items-center lg:justify-between"><div className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-[#e4572e]/25 blur-[90px]" /><div className="relative max-w-2xl"><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#ffad8f]">For restaurant owners</p><h2 className="mt-2 text-2xl font-extrabold tracking-[-.03em] sm:text-3xl">Own a restaurant? Get discovered and take orders online.</h2><div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 text-sm text-white/75"><span><Check size={15} className="mr-1 inline text-[#5cdb99]" />Reach hungry locals</span><span><Check size={15} className="mr-1 inline text-[#5cdb99]" />Your menu, always up to date</span><span><Check size={15} className="mr-1 inline text-[#5cdb99]" />Orders go direct to you</span></div><div className="mt-7 flex flex-wrap items-center gap-4"><Link to="/signup" className="inline-flex min-h-12 items-center gap-2 rounded-[14px] bg-gradient-to-r from-[#e4572e] to-[#ff7a45] px-5 font-extrabold text-white">Register your restaurant <ArrowRight size={17} /></Link><Link to="/login" className="min-h-11 py-3 text-sm font-bold text-white/80 underline decoration-white/30 underline-offset-4">Already registered? Log in</Link></div></div><div className="relative mt-8 hidden min-w-64 rounded-[20px] border border-white/15 bg-white/[.08] p-5 shadow-2xl backdrop-blur lg:block"><p className="text-xs font-bold text-white/60">YOUR RESTAURANT, LIVE</p><div className="mt-5 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#0a9d5c]/20 text-[#5cdb99]"><ClipboardList size={20} /></span><div><p className="text-sm font-extrabold">Orders coming in</p><p className="text-xs text-white/60">Ready when you are</p></div><span className="ml-auto h-2 w-2 rounded-full bg-[#5cdb99]" /></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#e4572e] to-[#ff7a45]" /></div></div></section>
      </main>

      <footer className="border-t border-[#eae4d8] bg-white"><div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-7 text-sm text-[#667775] sm:px-8 lg:px-16"><Link to="/" className="font-extrabold text-[#0f1f1e]">{settings.appName}</Link><div className="flex items-center gap-2 text-xs"><span>A product of</span><span className="font-bold text-[#0f1f1e]">{settings.companyName}</span><CompanyLockup size={25} /></div><div className="flex gap-4 text-xs"><a href={settings.companyWebsite || '#'} className="hover:text-[#e4572e]">Contact</a><Link to="/for-restaurants" className="hover:text-[#e4572e]">For restaurants</Link></div></div></footer>

      <nav aria-label="Mobile navigation" className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-3 rounded-[20px] border border-white/10 bg-[#0e2a28]/95 p-1.5 text-white shadow-[0_12px_40px_rgba(15,31,30,.35)] backdrop-blur-xl md:hidden"><button onClick={() => { clearAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl bg-white/10 text-[10px] font-bold"><Search size={17} />Explore</button><button onClick={() => { setOnly((o) => ({ ...o, favs: !o.favs })); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-bold"><Heart size={17} />Favourites</button><button onClick={() => setTrackOpen(true)} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-bold"><Navigation size={17} />Track order</button></nav>

      {trackOpen && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0f1f1e]/45 p-3 backdrop-blur-sm sm:items-center" role="presentation" onClick={(e) => e.target === e.currentTarget && setTrackOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="track-title" className="w-full max-w-md rounded-[24px] border border-[#eae4d8] bg-[#fbf8f3] p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-extrabold uppercase tracking-widest text-[#e4572e]">Order updates</p><h2 id="track-title" className="mt-1 text-2xl font-extrabold">Track your order</h2></div><button onClick={() => setTrackOpen(false)} aria-label="Close tracking dialog" className="grid h-11 w-11 place-items-center rounded-full border border-[#eae4d8] bg-white"><X size={18} /></button></div><p className="mt-2 text-sm leading-6 text-[#667775]">Enter the order link details (restaurant ID and order ID) from your confirmation.</p><form onSubmit={submitTrack} className="mt-5"><label htmlFor="track-code" className="mb-2 block text-xs font-bold text-[#465653]">Order code or link</label><input id="track-code" value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder="Restaurant ID / Order ID" className="min-h-12 w-full rounded-[13px] border border-[#eae4d8] bg-white px-4 outline-none focus:border-[#e4572e] focus:ring-4 focus:ring-[#e4572e]/15" /><button type="submit" disabled={trackCode.trim().replace(/^#/, '').split(/[/:\s]+/).filter(Boolean).length < 2} className="mt-3 min-h-12 w-full rounded-[13px] bg-[#0f1f1e] font-bold text-white disabled:opacity-40">Continue to tracking <ArrowRight size={16} className="ml-1 inline" /></button></form><p className="mt-4 text-center text-xs text-[#667775]">Your restaurant can also share a direct tracking link.</p></section></div>}
    </div>
  );
}
