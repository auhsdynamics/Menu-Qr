import { useEffect, useMemo, useState } from 'react';
import { lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, increment, limit, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { Bike, Heart, MapPin, Moon, Search, SlidersHorizontal, Sun, UtensilsCrossed, LayoutGrid, Rows3 } from 'lucide-react';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Brand, Modal } from '../components/ui';
import { listingStatus, rankRestaurants, ratingOf, fairRating } from '../lib/marketplace';
import { openStatus, orderTypesOf } from '../lib/orders';
import { cn, formatPrice } from '../lib/utils';

const FAV_KEY = 'menuqr-favs';
const THEME_KEY = 'menuqr-theme';
const ORDERS_KEY = 'menuqr-orders';
const readFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } };
const readOrders = () => { try { const saved = JSON.parse(localStorage.getItem(ORDERS_KEY) || 'null'); if (saved) return saved.slice(-10); const legacy = JSON.parse(localStorage.getItem('menuqr-my-orders') || '[]'); return legacy.slice(-10).map((o) => ({ restaurantId: o.restaurantId || o.rid, orderId: o.orderId || o.oid, number: o.number, date: o.date || o.at })); } catch { return []; } };
const MarketplaceMap = lazy(() => import('../components/MarketplaceMap'));
const distanceKm = (a, b) => { const rad = (n) => n * Math.PI / 180; const dLat = rad(b.lat - a[0]), dLng = rad(b.lng - a[1]); const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); };
const CUISINE_EMOJI = { BBQ: '🍖', Biryani: '🍛', Karahi: '🍲', 'Fast food': '🍟', Burgers: '🍔', Pizza: '🍕', Chinese: '🥡', Cafe: '☕', Desserts: '🍰', Beverages: '🥤', Breakfast: '🍳', Seafood: '🦐' };
const STORIES = [{ label: 'Deals', emoji: '🏷️', key: 'free' }, { label: 'New', emoji: '✨', key: 'new' }, { label: 'Free delivery', emoji: '🛵', key: 'free' }, { label: 'Top rated', emoji: '⭐', key: 'top' }];
const localTheme = () => { try { const saved = localStorage.getItem(THEME_KEY); if (saved) return saved; } catch { /* browser storage may be disabled */ } return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; };

function Cover({ restaurant }) {
  if (restaurant.coverImage) return <img src={restaurant.coverImage} alt={`${restaurant.name} restaurant`} loading="lazy" className="absolute inset-0 h-full w-full bg-[linear-gradient(135deg,#d99b69,#5c776e)] object-cover" />;
  const hue = [...(restaurant.name || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 20);
  return <div className="absolute inset-0 grid place-items-center" style={{ background: `linear-gradient(135deg,hsl(${hue} 63% 46%),hsl(${(hue + 38) % 360} 60% 28%))` }}><span className="text-6xl" aria-hidden="true">{CUISINE_EMOJI[restaurant.cuisines?.[0]] || '🍽️'}</span></div>;
}

function PhotoCard({ restaurant: r, fav, onFav, onOpen, currency, distance }) {
  const hours = openStatus(r), delivery = orderTypesOf(r).delivery;
  const created = r.createdAt?.toDate?.() || (r.createdAt ? new Date(r.createdAt) : null);
  const isNew = created && !Number.isNaN(created.getTime()) && Date.now() - created.getTime() < 14 * 86400000;
  const Pill = ({ children, className = '' }) => <span className={cn('rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md', className)}>{children}</span>;
  return <article className={cn('group relative h-[196px] overflow-hidden rounded-[26px] bg-[var(--market-card)] shadow-[0_6px_24px_rgba(20,30,25,.10)] transition-transform duration-200 active:scale-[.98] motion-reduce:transition-none lg:aspect-[4/3] lg:h-auto', !hours.open && 'saturate-[.82]')}>
    <button onClick={() => onOpen(r)} className="absolute inset-0 h-full w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#ff7a45]" aria-label={`View ${r.name}`}><Cover restaurant={r} /><span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/15" />
      {(r.featured || isNew) && <span className="absolute left-3 top-3 rounded-full bg-white/20 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md">{r.featured ? '★ Featured' : 'New'}</span>}
      <div className="absolute inset-x-3 bottom-3"><h3 className="truncate text-[18px] font-bold leading-tight text-white">{r.name}</h3><div className="mt-2 flex items-center gap-1.5 overflow-hidden">
        {(r.ratingCount > 0) && <Pill>★ {fairRating(r).toFixed(1)}</Pill>}
        {r.prepTime && <Pill>{r.prepTime} min</Pill>}
        {distance != null && <Pill>{distance.toFixed(1)} km</Pill>}
        {delivery && r.deliveryFee != null && <Pill className={Number(r.deliveryFee) === 0 ? '!bg-[#0a9d5c]/90' : ''}>{Number(r.deliveryFee) === 0 ? 'Free delivery' : formatPrice(currency, r.deliveryFee)}</Pill>}
        <Pill className={cn('ml-auto shrink-0', hours.open ? '!bg-[#0a9d5c]/90' : '!bg-black/45')}>{hours.open ? '● Open' : 'Closed'}</Pill>
      </div></div>
    </button>
    <button type="button" onClick={() => onFav(r.id)} aria-label={fav ? `Remove ${r.name} from saved` : `Save ${r.name}`} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/30 text-white backdrop-blur-md hover:bg-black/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Heart size={19} className={fav ? 'fill-[#ff7a45] text-[#ff7a45]' : ''} /></button>
  </article>;
}

function CompactCard({ r, fav, onFav, onOpen, currency, distance }) {
  const hours = openStatus(r), delivery = orderTypesOf(r).delivery;
  return <article className="flex min-h-[92px] items-center gap-3 rounded-[20px] border border-[var(--market-line)] bg-[var(--market-card)] p-2.5 shadow-sm">
    <button onClick={() => onOpen(r)} aria-label={`View ${r.name}`} className="relative h-[70px] w-[70px] shrink-0 overflow-hidden rounded-[15px]"><Cover restaurant={r} /></button>
    <button onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left"><h3 className="truncate text-[15px] font-bold">{r.name}</h3><p className="mt-1 truncate text-xs text-[var(--market-muted)]">{(r.cuisines || []).join(' · ') || r.area || 'Restaurant'}</p><p className="mt-1.5 text-[11px] font-semibold"><span className="text-amber-500">★ {fairRating(r).toFixed(1)}</span><span className="mx-1.5 text-[var(--market-muted)]">·</span>{r.prepTime ? `${r.prepTime} min` : 'Time varies'}{delivery && r.deliveryFee != null ? ` · ${Number(r.deliveryFee) === 0 ? 'Free delivery' : formatPrice(currency, r.deliveryFee)}` : ''}{distance != null ? ` · ${distance.toFixed(1)} km` : ''}</p></button>
    <div className="flex flex-col items-end gap-1"><button type="button" onClick={() => onFav(r.id)} aria-label={fav ? `Remove ${r.name} from saved` : `Save ${r.name}`} className="grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--market-line)]"><Heart size={18} className={fav ? 'fill-[#e4572e] text-[#e4572e]' : ''} /></button><span className={cn('text-[10px] font-bold', hours.open ? 'text-[#0a9d5c]' : 'text-[var(--market-muted)]')}>{hours.open ? '● Open' : 'Closed'}</span></div>
  </article>;
}

function Skeleton() { return <div className="h-[196px] animate-pulse rounded-[26px] bg-[linear-gradient(110deg,var(--market-line),var(--market-card),var(--market-line))]" aria-label="Loading restaurant" />; }

export default function Explore() {
  const { settings, getPlan } = usePlatform();
  const nav = useNavigate();
  const [rows, setRows] = useState(null), [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const [q, setQ] = useState(''), [cuisine, setCuisine] = useState(''), [city, setCity] = useState('');
  const [only, setOnly] = useState({ open: false, delivery: false, top: false, free: false, favs: false, fresh: false });
  const [favs, setFavs] = useState(readFavs);
  const [theme, setTheme] = useState(localTheme);
  const [trackOpen, setTrackOpen] = useState(false), [trackCode, setTrackCode] = useState('');
  const [filterOpen, setFilterOpen] = useState(false), [filterCuisines, setFilterCuisines] = useState([]), [area, setArea] = useState('');
  const [sort, setSort] = useState('recommended'), [layout, setLayout] = useState(() => { try { return localStorage.getItem('menuqr-layout') || 'cards'; } catch { return 'cards'; } });
  const [orders, setOrders] = useState(readOrders);
  const [view, setView] = useState('list'), [userLocation, setUserLocation] = useState(null), [mapBounds, setMapBounds] = useState(null), [visibleLimit, setVisibleLimit] = useState(60);

  useEffect(() => {
    const qy = query(collection(db, 'restaurants'), where('marketplaceOn', '==', true), limit(120));
    return onSnapshot(qy, (snap) => { setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setError(false); }, () => { setRows([]); setError(true); });
  }, [retry]);
  useEffect(() => { try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ } }, [theme]);
  useEffect(() => {
    const title = `Explore restaurants | ${settings.appName}`;
    const description = `Discover local restaurants, explore cuisines, and browse menus on ${settings.appName}.`;
    document.title = title;
    const setMeta = (selector, attrs, content) => { let node = document.head.querySelector(selector); if (!node) { node = document.createElement('meta'); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); document.head.appendChild(node); } node.content = content; };
    setMeta('meta[name="description"]', { name: 'description' }, description);
    setMeta('meta[property="og:title"]', { property: 'og:title' }, title);
    setMeta('meta[property="og:description"]', { property: 'og:description' }, description);
    setMeta('meta[property="og:type"]', { property: 'og:type' }, 'website');
    setMeta('meta[property="og:url"]', { property: 'og:url' }, window.location.href);
    return () => { document.title = settings.appName; };
  }, [settings.appName]);

  const toggleFav = (id) => setFavs((current) => { const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]; try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* ignore */ } return next; });
  const listed = useMemo(() => (rows || []).filter((r) => listingStatus(r, settings, getPlan).listed), [rows, settings, getPlan]);
  const cities = useMemo(() => [...new Set(listed.map((r) => r.city).filter(Boolean))].sort(), [listed]);
  const areas = useMemo(() => [...new Set(listed.map((r) => r.area).filter(Boolean))].sort(), [listed]);
  const cuisines = useMemo(() => { const used = new Set(listed.flatMap((r) => r.cuisines || [])); return (settings.cuisines || []).filter((c) => used.has(c)); }, [listed, settings.cuisines]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const filtered = listed.filter((r) => {
      if (term && !`${r.name} ${(r.cuisines || []).join(' ')} ${r.area || ''} ${r.city || ''} ${r.description || ''}`.toLowerCase().includes(term)) return false;
      if (cuisine && !(r.cuisines || []).includes(cuisine)) return false;
      if (filterCuisines.length && !filterCuisines.some((c) => (r.cuisines || []).includes(c))) return false;
      if (area && r.area !== area) return false;
      if (city && r.city !== city) return false;
      if (only.open && !openStatus(r).open) return false;
      if (only.delivery && !orderTypesOf(r).delivery) return false;
      if (only.top && ratingOf(r) < 4) return false;
      if (only.free && (!orderTypesOf(r).delivery || Number(r.deliveryFee) !== 0)) return false;
      if (only.favs && !favs.includes(r.id)) return false;
      if (only.fresh) { const date = r.createdAt?.toDate?.() || new Date(r.createdAt || 0); if (!date || Date.now() - date.getTime() > 14 * 86400000) return false; }
      return true;
    });
    const ranked = rankRestaurants(filtered, getPlan, sort);
    return userLocation ? ranked.sort((a, b) => {
      const da = Number.isFinite(a.lat) && Number.isFinite(a.lng) ? distanceKm(userLocation, a) : Number.POSITIVE_INFINITY;
      const db = Number.isFinite(b.lat) && Number.isFinite(b.lng) ? distanceKm(userLocation, b) : Number.POSITIVE_INFINITY;
      return da - db;
    }) : ranked;
  }, [listed, q, cuisine, filterCuisines, area, city, only, favs, sort, getPlan, userLocation]);
  const filtering = Boolean(q || cuisine || filterCuisines.length || area || city || Object.values(only).some(Boolean));
  const activeCount = Number(Boolean(q)) + Number(Boolean(city)) + Number(Boolean(cuisine)) + Number(Boolean(area)) + filterCuisines.length + Object.values(only).filter(Boolean).length;
  const mapRows = useMemo(() => {
    let located = shown.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180);
    if (mapBounds) located = located.filter((r) => r.lat >= mapBounds[0][0] && r.lat <= mapBounds[1][0] && r.lng >= mapBounds[0][1] && r.lng <= mapBounds[1][1]);
    return userLocation ? [...located].sort((a, b) => distanceKm(userLocation, a) - distanceKm(userLocation, b)) : located;
  }, [shown, userLocation, mapBounds]);
  const visibleRows = shown.slice(0, visibleLimit);
  useEffect(() => { setVisibleLimit(60); }, [q, cuisine, filterCuisines, area, city, only, sort]);
  const open = (r) => { updateDoc(doc(db, 'restaurants', r.id), { mpClicks: increment(1) }).catch(() => {}); nav(`/r/${r.slug}?src=explore`); };
  const clear = () => { setQ(''); setCuisine(''); setFilterCuisines([]); setArea(''); setCity(''); setOnly({ open: false, delivery: false, top: false, free: false, favs: false, fresh: false }); setSort('recommended'); };
  const toggle = (key) => setOnly((state) => ({ ...state, [key]: !state[key] }));
  const track = (e) => { e.preventDefault(); const parts = trackCode.trim().replace(/^#/, '').split(/[/:\s]+/).filter(Boolean); if (parts.length >= 2) nav(`/track/${parts[0]}/${parts[1]}`); };
  const chip = (label, active, onClick) => <button type="button" key={label} onClick={onClick} aria-pressed={active} className={cn('min-h-11 shrink-0 rounded-full border px-4 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e4572e]', active ? 'border-[#e4572e] bg-[#e4572e] text-white' : 'border-[var(--market-line)] bg-[var(--market-card)] text-[var(--market-ink)]')}>{label}</button>;

  return <div className="marketplace min-h-screen bg-[var(--market-bg)] pb-28 text-[var(--market-ink)] transition-colors lg:pb-8" data-theme={theme}>
    <header className="sticky top-0 z-30 border-b border-[var(--market-line)] bg-[var(--market-bg)]/90 backdrop-blur-xl"><nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6" aria-label="Marketplace">
      <Link to="/" aria-label={`${settings.appName} Explore`}><Brand name={settings.appName} size={27} /></Link>
      <label className="flex min-h-11 max-w-[44vw] items-center gap-1.5 rounded-full border border-[var(--market-line)] bg-[var(--market-card)] px-3 text-xs font-semibold"><MapPin size={15} className="shrink-0 text-[#e4572e]" /><select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Choose city" className="max-w-28 truncate bg-transparent text-[var(--market-ink)] outline-none"><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
      <div className="flex items-center gap-1"><button onClick={() => { setOnly((s) => ({ ...s, favs: !s.favs })); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--market-line)]" aria-label="Show saved restaurants"><Heart size={19} /></button><button onClick={() => setTheme((t) => t === 'dark' ? 'light' : 'dark')} className="grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--market-line)]" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button></div>
    </nav></header>

    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="pt-6 sm:pt-10"><h1 className="text-[21px] font-bold tracking-[-.035em] sm:text-[28px]">What are you craving today?</h1>
        <div className="mt-4 flex h-[54px] items-center gap-2 rounded-[18px] border border-[var(--market-line)] bg-[var(--market-card)] p-1.5 pl-4 shadow-sm"><Search size={18} className="shrink-0 text-[var(--market-muted)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restaurant, dish or cuisine" aria-label="Search restaurants" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--market-muted)]" /><button type="button" onClick={() => setFilterOpen(true)} aria-label={`Open filters${activeCount ? `, ${activeCount} active` : ''}`} className="relative grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[#e4572e] text-white focus-visible:ring-2 focus-visible:ring-offset-2"><SlidersHorizontal size={18} />{activeCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#10201f] px-1 text-[9px]">{activeCount}</span>}</button></div>
      </section>

      <section className="mt-6" aria-label="Quick filters"><div className="scroll-hide -mx-4 flex gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">{[...STORIES, ...cuisines.map((c) => ({ label: c, emoji: CUISINE_EMOJI[c] || '🍽️', key: `cuisine:${c}` }))].map((item) => { const active = item.key.startsWith('cuisine:') ? cuisine === item.label : item.key === 'top' ? only.top : item.key === 'new' ? only.fresh : only.free; return <button key={item.label} onClick={() => item.key.startsWith('cuisine:') ? setCuisine(cuisine === item.label ? '' : item.label) : toggle(item.key === 'top' ? 'top' : item.key === 'new' ? 'fresh' : 'free')} aria-pressed={active} className="flex min-w-[64px] flex-col items-center gap-1.5 text-[11px] font-medium text-[var(--market-ink)]"><span className={cn('grid h-[62px] w-[62px] place-items-center rounded-full bg-gradient-to-br from-[#ff7a45] via-[#e4572e] to-[#ffc06c] p-[2px]')}><span className={cn('grid h-full w-full place-items-center rounded-full bg-[var(--market-card)] text-[25px]', active && 'bg-[#e4572e]/10')}>{item.emoji}</span></span><span className="max-w-[80px] truncate">{item.label}</span></button>; })}</div></section>

      <section id="quick-filters" className="scroll-hide -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" aria-label="Filter restaurants">
        {chip('All', !filtering, clear)}{chip('Open now', only.open, () => toggle('open'))}{chip('Delivery', only.delivery, () => toggle('delivery'))}{chip('4.0+', only.top, () => toggle('top'))}
      </section>

      <section id="restaurants" className="scroll-mt-24 pb-8 pt-7" aria-labelledby="popular-title"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[11px] font-semibold text-[var(--market-muted)]">{city || 'Local favourites'}</p><h2 id="popular-title" className="text-[19px] font-bold tracking-tight">Popular near you</h2></div><div className="flex items-center gap-2"><div className="flex rounded-full border border-[var(--market-line)] bg-[var(--market-card)] p-1" aria-label="Restaurant layout"><button onClick={() => { setLayout('cards'); try { localStorage.setItem('menuqr-layout', 'cards'); } catch {} }} aria-label="Photo cards" aria-pressed={layout === 'cards'} className={cn('grid h-9 w-9 place-items-center rounded-full', layout === 'cards' && 'bg-[#e4572e] text-white')}><LayoutGrid size={16} /></button><button onClick={() => { setLayout('compact'); try { localStorage.setItem('menuqr-layout', 'compact'); } catch {} }} aria-label="Compact rows" aria-pressed={layout === 'compact'} className={cn('grid h-9 w-9 place-items-center rounded-full', layout === 'compact' && 'bg-[#e4572e] text-white')}><Rows3 size={16} /></button><span className="mx-1 h-6 w-px bg-[var(--market-line)]" /><button onClick={() => setView('list')} aria-pressed={view === 'list'} className={cn('rounded-full px-3 py-2 text-xs font-bold', view === 'list' && 'bg-[#e4572e] text-white')}>List</button><button onClick={() => setView('map')} aria-pressed={view === 'map'} className={cn('rounded-full px-3 py-2 text-xs font-bold', view === 'map' && 'bg-[#e4572e] text-white')}>Map</button></div><button onClick={clear} className="min-h-11 px-2 text-xs font-bold text-[#e4572e]">See all</button></div></div>
        {view === 'map' ? <div className="grid gap-4 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.4fr)]"><div className="order-2 space-y-3 lg:order-1 lg:max-h-[72vh] lg:overflow-y-auto lg:pr-2">{mapRows.length ? mapRows.slice(0, 60).map((r) => <CompactCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} />) : <p className="rounded-2xl border border-[var(--market-line)] bg-[var(--market-card)] p-6 text-sm text-[var(--market-muted)]">No restaurants with a saved map location match here yet.</p>}</div><div className="order-1 min-w-0 lg:order-2"><Suspense fallback={<div className="h-[60vh] animate-pulse rounded-3xl bg-[var(--market-line)]" />}><MarketplaceMap restaurants={mapRows} theme={theme} onOpen={open} onNearMe={() => setMapBounds(null)} onLocation={setUserLocation} onSearchArea={setMapBounds} userLocation={userLocation} /></Suspense></div></div> : <><div className={cn('grid gap-4', layout === 'cards' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1')}>{rows === null ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} />) : error ? <div className="col-span-full rounded-3xl border border-[var(--market-line)] bg-[var(--market-card)] p-10 text-center"><p className="font-bold">We couldn’t load restaurants</p><button onClick={() => { setRows(null); setError(false); setRetry((n) => n + 1); }} className="mt-3 min-h-11 rounded-full bg-[#e4572e] px-5 text-sm font-bold text-white">Retry</button></div> : shown.length ? visibleRows.map((r) => layout === 'cards' ? <PhotoCard key={r.id} restaurant={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} distance={userLocation && Number.isFinite(r.lat) && Number.isFinite(r.lng) ? distanceKm(userLocation, r) : null} /> : <CompactCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={toggleFav} onOpen={open} currency={settings.currency} />) : <div className="col-span-full rounded-3xl border border-[var(--market-line)] bg-[var(--market-card)] px-6 py-12 text-center"><UtensilsCrossed className="mx-auto text-[var(--market-muted)]" /><h3 className="mt-3 font-bold">{filtering ? 'No restaurants match those filters' : 'No restaurants nearby yet'}</h3><p className="mt-1 text-sm text-[var(--market-muted)]">Try another craving or clear your filters.</p>{filtering && <button onClick={clear} className="mt-4 min-h-11 rounded-full bg-[#e4572e] px-5 text-sm font-bold text-white">Clear filters</button>}</div>}</div>{shown.length > visibleLimit && <div className="pt-5 text-center"><button onClick={() => setVisibleLimit((n) => n + 60)} className="min-h-11 rounded-full border border-[var(--market-line)] bg-[var(--market-card)] px-6 text-sm font-bold">Load more restaurants</button></div>}</>}
      </section>
    </main>

    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-28 bg-gradient-to-t from-[var(--market-bg)] via-[var(--market-bg)]/85 to-transparent" />
    <nav aria-label="Explore navigation" className="fixed inset-x-[30px] bottom-4 z-40 mx-auto flex h-14 max-w-md items-center justify-around rounded-full border border-[var(--market-line)] bg-[var(--market-glass)] px-2 shadow-[0_12px_32px_rgba(0,0,0,.16)] backdrop-blur-xl lg:hidden">
      <button onClick={() => setView('list')} className={cn('flex h-10 items-center gap-2 rounded-full px-4 text-xs font-bold', view === 'list' ? 'bg-[#e4572e] text-white' : 'text-[var(--market-ink)]')} aria-current={view === 'list' ? 'page' : undefined}><Search size={15} />Explore</button><button onClick={() => setView('map')} className={cn('flex h-10 items-center gap-1.5 rounded-full px-2 text-xs font-semibold', view === 'map' ? 'bg-[#e4572e] text-white' : 'text-[var(--market-ink)]')} aria-current={view === 'map' ? 'page' : undefined}><MapPin size={16} />Map</button><button onClick={() => { setOnly((s) => ({ ...s, favs: !s.favs })); setView('list'); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} className="flex h-10 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-[var(--market-ink)]"><Heart size={16} />Saved</button><button onClick={() => setTrackOpen(true)} className="flex h-10 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-[var(--market-ink)]"><Bike size={16} />Orders</button>
    </nav>

    <Modal open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters" dragToClose><div className="space-y-5"><fieldset><legend className="mb-2 text-sm font-bold">Sort by</legend><div className="flex flex-wrap gap-2">{[['recommended','Recommended'],['rating','Top rated'],['orders','Most ordered'],['newest','Newest']].map(([value,label]) => <button key={value} onClick={() => setSort(value)} className={cn('min-h-11 rounded-full border px-3 text-xs font-semibold', sort === value ? 'border-[#e4572e] bg-[#e4572e] text-white' : 'border-[var(--market-line)]')}>{label}</button>)}</div></fieldset><fieldset><legend className="mb-2 text-sm font-bold">Show only</legend><div className="flex flex-wrap gap-2">{[['open','Open now'],['delivery','Delivery'],['free','Free delivery'],['top','4.0+'],['favs','Saved']].map(([key,label]) => <button key={key} aria-pressed={only[key]} onClick={() => toggle(key)} className={cn('min-h-11 rounded-full border px-3 text-xs font-semibold', only[key] ? 'border-[#e4572e] bg-[#e4572e] text-white' : 'border-[var(--market-line)]')}>{label}</button>)}</div></fieldset><fieldset><legend className="mb-2 text-sm font-bold">Cuisine</legend><div className="flex flex-wrap gap-2">{cuisines.map((c) => <button key={c} aria-pressed={filterCuisines.includes(c)} onClick={() => setFilterCuisines((s) => s.includes(c) ? s.filter((x) => x !== c) : [...s, c])} className={cn('min-h-11 rounded-full border px-3 text-xs font-semibold', filterCuisines.includes(c) ? 'border-[#e4572e] bg-[#e4572e] text-white' : 'border-[var(--market-line)]')}>{CUISINE_EMOJI[c] || '🍽️'} {c}</button>)}</div></fieldset><fieldset><legend className="mb-2 text-sm font-bold">Area</legend><div className="flex flex-wrap gap-2">{areas.map((a) => <button key={a} aria-pressed={area === a} onClick={() => setArea(area === a ? '' : a)} className={cn('min-h-11 rounded-full border px-3 text-xs font-semibold', area === a ? 'border-[#e4572e] bg-[#e4572e] text-white' : 'border-[var(--market-line)]')}>{a}</button>)}</div></fieldset><div className="flex items-center justify-between border-t border-[var(--market-line)] pt-4"><button onClick={clear} className="min-h-11 px-2 text-sm font-bold text-[#e4572e]">Reset</button><button onClick={() => setFilterOpen(false)} className="min-h-11 rounded-xl bg-[#e4572e] px-5 text-sm font-bold text-white">Show {shown.length} restaurants</button></div></div></Modal>
    <Modal open={trackOpen} onClose={() => setTrackOpen(false)} title="Your orders"><form onSubmit={track} className="mt-1"><label htmlFor="track-code" className="mb-2 block text-xs font-semibold">Enter an order code or tracking link</label><div className="flex gap-2"><input id="track-code" value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder="Restaurant ID / Order ID" className="min-h-12 min-w-0 flex-1 rounded-xl border border-[var(--market-line)] bg-[var(--market-card)] px-4 outline-none focus:border-[#e4572e]" /><button type="submit" className="min-h-12 rounded-xl bg-[#e4572e] px-4 font-bold text-white">Track</button></div></form><h3 className="mt-6 text-sm font-bold">Recent orders</h3>{orders.length ? <div className="mt-2 divide-y divide-[var(--market-line)]">{[...orders].reverse().map((o) => <button key={`${o.restaurantId || o.rid}:${o.orderId || o.oid}`} onClick={() => nav(`/track/${o.restaurantId || o.rid}/${o.orderId || o.oid}`)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left"><span><span className="block text-sm font-semibold">Order #{o.number}</span><span className="text-xs text-[var(--market-muted)]">{new Date(o.date || o.at).toLocaleString()}</span></span><span className="text-xs font-bold text-[#e4572e]">Track →</span></button>)}</div> : <p className="mt-2 text-sm text-[var(--market-muted)]">Orders placed on this device will appear here.</p>}</Modal>
    <span className="sr-only" aria-live="polite">{shown.length} restaurants found</span>
  </div>;
}
