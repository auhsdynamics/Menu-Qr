import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, increment, limit, query, updateDoc, where, onSnapshot } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { Bike, Clock, Crown, Heart, MapPin, Search, SlidersHorizontal, Sparkles, Star, Store, UtensilsCrossed, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Brand, CompanyLockup, Spinner } from '../components/ui';
import Tilt from '../components/Tilt';
import { listingStatus, rankRestaurants, ratingOf } from '../lib/marketplace';
import { openStatus, orderTypesOf } from '../lib/orders';
import { cn, formatPrice } from '../lib/utils';

const FAV_KEY = 'menuqr-favs';
const readFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } };

const EMOJI = { BBQ: '🍖', Biryani: '🍛', Karahi: '🍲', 'Fast food': '🍟', Burgers: '🍔', Pizza: '🍕', Chinese: '🥡', Cafe: '☕', Desserts: '🍰', Beverages: '🥤', Breakfast: '🍳', Seafood: '🦐' };
const emojiFor = (r) => EMOJI[r.cuisines?.[0]] || '🍽️';
const hue = (str = '') => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

function Cover({ r, className }) {
  if (r.coverImage) return <img src={r.coverImage} alt="" className={cn('object-cover', className)} loading="lazy" />;
  const h = hue(r.name);
  return (
    <div className={cn('relative grid place-items-center overflow-hidden', className)} style={{ background: `linear-gradient(135deg, hsl(${h} 70% 46%), hsl(${(h + 40) % 360} 75% 34%))` }}>
      <span className="select-none text-6xl drop-shadow-[0_10px_12px_rgba(0,0,0,.35)]" style={{ transform: 'translateZ(40px) rotate(-8deg)' }}>{emojiFor(r)}</span>
      <span className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-xl" />
    </div>
  );
}

function RestaurantCard({ r, fav, onFav, onOpen, currency, tier }) {
  const hours = openStatus(r);
  const rating = ratingOf(r);
  const delivery = orderTypesOf(r).delivery;
  return (
    <Tilt max={6} lift={6} className="h-full">
      <button onClick={() => onOpen(r)} className="group block h-full w-full overflow-hidden rounded-2xl bg-white text-left ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(12,31,30,.06),0_18px_30px_-20px_rgba(12,31,30,.4)]">
        <div className="relative">
          <Cover r={r} className="h-36 w-full" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {r.featured && <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-amber-950 shadow"><Sparkles size={11} /> Featured</span>}
            {tier && !r.featured && <span className="flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur"><Crown size={11} /> {tier}</span>}
          </div>
          <span role="button" tabIndex={0} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'} onClick={(e) => { e.stopPropagation(); onFav(r.id); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onFav(r.id); } }}
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow backdrop-blur transition active:scale-90">
            <Heart size={17} className={fav ? 'fill-red-500 text-red-500' : 'text-slate-500'} />
          </span>
          <span className="absolute -bottom-6 left-4 grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-white font-display text-lg font-extrabold text-brand shadow-[0_6px_14px_-4px_rgba(0,0,0,.4)] ring-2 ring-white">
            {r.logo ? <img src={r.logo} alt="" className="h-full w-full object-cover" /> : r.name?.[0]}
          </span>
        </div>
        <div className="px-4 pb-4 pt-8">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-[17px] font-extrabold leading-tight tracking-tight">{r.name}</h3>
            {r.ratingCount > 0 ? (
              <span className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-extrabold text-amber-700"><Star size={12} fill="currentColor" />{rating.toFixed(1)}<span className="font-medium text-amber-700/60">({r.ratingCount})</span></span>
            ) : <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">New</span>}
          </div>
          <p className="mt-1 truncate text-[13px] text-slate-500">{(r.cuisines || []).join(' · ') || r.description || 'Restaurant'}</p>
          <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} />{[r.area, r.city].filter(Boolean).join(', ') || 'Pakistan'}</p>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className={cn('rounded-full px-2.5 py-1', hours.open ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>{hours.enabled ? (hours.open ? 'Open now' : 'Closed') : 'Open'}</span>
            <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600"><Clock size={11} />{r.prepTime || 20} min</span>
            {delivery && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600"><Bike size={11} />{r.deliveryFee > 0 ? formatPrice(currency, r.deliveryFee) : 'Free delivery'}</span>}
          </div>
        </div>
      </button>
    </Tilt>
  );
}

export default function Explore() {
  const { settings, getPlan } = usePlatform();
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState('recommended');
  const [only, setOnly] = useState({ open: false, delivery: false, top: false, favs: false });
  const [favs, setFavs] = useState(readFavs);
  const [showFilters, setShowFilters] = useState(false);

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
      if (only.favs && !favs.includes(r.id)) return false;
      return true;
    });
    return rankRestaurants(f, getPlan, sort);
  }, [listed, q, cuisine, city, only, favs, sort, getPlan]);

  const filtering = Boolean(q || cuisine || city || only.open || only.delivery || only.top || only.favs);
  const featured = !filtering ? shown.filter((r) => r.featured) : [];
  const rest = !filtering ? shown.filter((r) => !r.featured) : shown;
  const topPlanName = (r) => { const p = getPlan(r.planId); return p?.order >= 3 ? p.name : ''; };

  const open = (r) => {
    updateDoc(doc(db, 'restaurants', r.id), { mpClicks: increment(1) }).catch(() => {});
    nav(`/${r.slug}?src=explore`);
  };
  const clearAll = () => { setQ(''); setCuisine(''); setCity(''); setOnly({ open: false, delivery: false, top: false, favs: false }); };

  const Chip = ({ on, onClick, children }) => (
    <button onClick={onClick} className={cn('shrink-0 rounded-full px-4 py-2 text-[13px] font-bold transition active:scale-95', on ? 'bg-brand text-white shadow-[0_3px_0_0_rgba(0,0,0,.22)]' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300')}>{children}</button>
  );

  return (
    <div className="min-h-screen bg-paper">
      <header className="relative overflow-hidden bg-ink text-white" style={{ perspective: 1000 }}>
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand/30 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-40 left-10 h-80 w-80 rounded-full bg-brand2/15 blur-[100px]" />
        <nav className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link to="/"><Brand name={settings.appName} light /></Link>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-lg px-3.5 py-2 text-sm font-semibold text-white/80 hover:text-white">Restaurant login</Link>
            {settings.allowSignup && <Link to="/signup" className="btn-primary btn-sm">List your restaurant</Link>}
          </div>
        </nav>

        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-8 sm:pt-12">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-2xl">
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">Hungry? Pick a restaurant and order.</h1>
            <p className="mt-4 max-w-lg text-white/65">Every restaurant here has a live menu. Choose one you like, order from your phone, and track it until it is ready.</p>
          </motion.div>

          <div className="mt-8 flex max-w-2xl items-center gap-2 rounded-2xl bg-white p-2 shadow-[0_8px_0_-2px_rgba(0,0,0,.25),0_30px_50px_-20px_rgba(0,0,0,.6)]">
            <Search size={20} className="ml-3 shrink-0 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a restaurant, dish type or area" aria-label="Search restaurants" className="min-w-0 flex-1 bg-transparent py-3 text-[15px] text-ink outline-none placeholder:text-slate-400" />
            {q && <button onClick={() => setQ('')} aria-label="Clear search" className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={16} /></button>}
          </div>

          <div className="pointer-events-none absolute right-8 top-24 hidden lg:block" aria-hidden="true">
            <div className="relative h-64 w-72" style={{ transformStyle: 'preserve-3d', transform: 'rotateX(12deg) rotateY(-22deg)' }}>
              {[['🍕', 0, 0, 20, -8], ['🍔', 120, 70, 70, 6], ['🍛', 20, 120, 40, -4], ['☕', 170, -4, 90, 10]].map(([e, x, y, z, r]) => (
                <div key={e} className="absolute grid h-24 w-24 animate-floaty place-items-center rounded-3xl bg-white/10 text-5xl ring-1 ring-white/20 backdrop-blur" style={{ left: x, top: y, transform: `translateZ(${z}px) rotate(${r}deg)`, animationDelay: `${z * 12}ms` }}>{e}</div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b border-slate-200/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-5 py-3">
          <div className="scroll-hide flex gap-2 overflow-x-auto">
            <Chip on={!cuisine} onClick={() => setCuisine('')}>All</Chip>
            {cuisines.map((c) => <Chip key={c} on={cuisine === c} onClick={() => setCuisine(cuisine === c ? '' : c)}>{EMOJI[c] || '🍽️'} {c}</Chip>)}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button onClick={() => setShowFilters((v) => !v)} className="btn-ghost btn-sm sm:hidden"><SlidersHorizontal size={14} /> Filters</button>
            <div className={cn('flex-wrap items-center gap-2', showFilters ? 'flex' : 'hidden sm:flex')}>
              {[['open', 'Open now'], ['delivery', 'Delivery'], ['top', '4+ rating'], ['favs', 'Favourites']].map(([k, l]) => (
                <button key={k} onClick={() => setOnly((o) => ({ ...o, [k]: !o[k] }))} className={cn('rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition', only[k] ? 'bg-ink text-white ring-ink' : 'bg-white text-slate-600 ring-slate-200')}>{l}</button>
              ))}
              {cities.length > 1 && (
                <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City" className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
                  <option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}
                </select>
              )}
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
                <option value="recommended">Recommended</option><option value="rating">Top rated</option><option value="orders">Most ordered</option><option value="newest">Newest</option>
              </select>
            </div>
            <p className="ml-auto text-xs font-semibold text-slate-500">{shown.length} {shown.length === 1 ? 'restaurant' : 'restaurants'}</p>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-5 py-8">
        {rows === null ? (
          <div className="grid place-items-center py-24 text-slate-400"><Spinner className="text-brand" /></div>
        ) : settings.marketplaceEnabled === false ? (
          <p className="py-24 text-center text-slate-500">The restaurant list is not available right now.</p>
        ) : shown.length === 0 ? (
          <div className="mx-auto max-w-sm py-20 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200"><UtensilsCrossed size={28} /></span>
            <p className="mt-4 font-display text-xl font-extrabold">{filtering ? 'No restaurant matches' : 'No restaurants yet'}</p>
            <p className="mt-1 text-sm text-slate-500">{filtering ? 'Try removing a filter or searching something else.' : 'Restaurants will appear here as soon as they join.'}</p>
            {filtering && <button onClick={clearAll} className="btn-dark mt-5">Clear filters</button>}
          </div>
        ) : (
          <>
            {featured.length > 0 && (
              <section className="mb-10">
                <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-extrabold"><Sparkles size={18} className="text-amber-500" /> Featured</h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {featured.map((r) => <RestaurantCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} tier={topPlanName(r)} />)}
                </div>
              </section>
            )}
            <section>
              {!filtering && featured.length > 0 && <h2 className="mb-4 font-display text-xl font-extrabold">All restaurants</h2>}
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {rest.map((r) => <RestaurantCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} tier={topPlanName(r)} />)}
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-sm text-slate-500">
          <p className="flex items-center gap-2"><Store size={16} /> Own a restaurant? <Link to="/signup" className="font-semibold text-brand">Get your menu online</Link></p>
          <div className="flex items-center gap-3 text-xs"><span>A product of</span><CompanyLockup size={26} /></div>
        </div>
      </footer>
    </div>
  );
}
