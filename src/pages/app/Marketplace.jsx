import { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { Check, Copy, Crown, Globe2, Link2, MessageCircle, Star, TrendingUp } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { Badge, Field, PageHeader, Spinner, StatCard, Toggle, useToast } from '../../components/ui';
import { REASONS, listingStatus, ratingOf } from '../../lib/marketplace';
import { cn, friendlyError, menuUrl } from '../../lib/utils';
import { lazy, Suspense } from 'react';

const LocationPicker = lazy(() => import('../../components/MarketplaceMap').then((m) => ({ default: m.LocationPicker })));

const MAX_CUISINES = 4;

export default function Marketplace() {
  const { restaurant: r } = useAuth();
  const { settings, getPlan } = usePlatform();
  const toast = useToast();
  const [f, setF] = useState(() => ({ cuisines: r.cuisines || [], city: r.city || '', area: r.area || '', coverImage: r.coverImage || '', lat: Number.isFinite(r.lat) ? r.lat : null, lng: Number.isFinite(r.lng) ? r.lng : null }));
  const [busy, setBusy] = useState(false);

  const st = listingStatus({ ...r, marketplaceOn: true }, settings, getPlan); // "would it be listed if switched on?"
  const live = listingStatus(r, settings, getPlan);
  const locked = st.reason === 'plan' || st.reason === 'blocked';
  const locationValid = (f.lat == null && f.lng == null) || (Number.isFinite(f.lat) && Number.isFinite(f.lng) && Math.abs(f.lat) <= 90 && Math.abs(f.lng) <= 180);
  const siteBase = (settings.siteUrl || window.location.origin).replace(/\/$/, '');
  const links = [
    ['Marketplace page', `${siteBase}/explore`, 'Shows every restaurant on the platform.'],
    ['Your direct menu link', menuUrl(r.slug, settings), 'Goes straight to your menu. Works on every plan.'],
  ];
  const copy = (t) => navigator.clipboard?.writeText(t).then(() => toast('Link copied')).catch(() => toast.error('Could not copy'));

  const flip = async (v) => {
    try { await updateDoc(doc(db, 'restaurants', r.id), { marketplaceOn: v }); toast(v ? 'You are now on the marketplace' : 'Removed from the marketplace'); }
    catch (e) { toast.error(friendlyError(e)); }
  };

  const toggleCuisine = (c) => setF((s) => {
    if (s.cuisines.includes(c)) return { ...s, cuisines: s.cuisines.filter((x) => x !== c) };
    if (s.cuisines.length >= MAX_CUISINES) { toast.error(`Pick up to ${MAX_CUISINES} cuisines.`); return s; }
    return { ...s, cuisines: [...s.cuisines, c] };
  });

  const cover = (e) => setF((s) => ({ ...s, coverImage: e.target.value.trim() }));

  const save = async (e) => {
    e.preventDefault();
    if (!locationValid) { toast.error('Enter both coordinates within valid ranges.'); return; }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', r.id), { cuisines: f.cuisines, city: f.city.trim(), area: f.area.trim(), coverImage: f.coverImage, ...(f.lat == null || f.lng == null ? { lat: null, lng: null } : { lat: Number(f.lat), lng: Number(f.lng) }) });
      toast('Marketplace profile saved');
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  const rating = ratingOf(r);

  return (
    <>
      <PageHeader title="Marketplace" subtitle="Let new customers find you and order from your menu." />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Star} label="Rating" value={r.ratingCount > 0 ? rating.toFixed(1) : 'No ratings'} tone="amber" />
        <StatCard icon={Check} label="Ratings received" value={r.ratingCount || 0} tone="green" />
        <StatCard icon={TrendingUp} label="Marketplace visits" value={(r.mpClicks || 0).toLocaleString()} />
        <StatCard icon={Globe2} label="Orders so far" value={(r.orderCount || 0).toLocaleString()} tone="blue" />
      </div>

      {locked ? (
        <div className="card relative overflow-hidden bg-gradient-to-br from-ink to-[#143331] p-6 text-white">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-brand/30 blur-3xl" />
          <span className="relative grid h-12 w-12 place-items-center rounded-xl bg-white/10"><Crown size={22} className="text-amber-300" /></span>
          <h2 className="relative mt-4 font-display text-2xl font-extrabold">{st.reason === 'blocked' ? 'Marketplace is not available for your account' : 'Get found by new customers'}</h2>
          <p className="relative mt-2 max-w-xl text-white/70">
            {st.reason === 'blocked'
              ? 'The platform admin has hidden this restaurant from the marketplace. Please contact support.'
              : `The marketplace is part of the Advance and Premium plans. Your ${getPlan(r.planId)?.name} plan keeps your own menu link and QR code, but does not list you with other restaurants.`}
          </p>
          {st.reason !== 'blocked' && <Link to="/app/billing" className="btn-primary relative mt-5">See plans</Link>}
        </div>
      ) : (
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-display text-lg font-bold">Show my restaurant on the marketplace</p>
              <p className="mt-0.5 text-sm text-slate-500">Customers can browse, pick your restaurant and order from your menu.</p>
            </div>
            <Toggle checked={Boolean(r.marketplaceOn)} onChange={flip} label="Show on marketplace" />
          </div>
          <div className="mt-4">
            {live.listed ? <Badge tone="green"><Check size={13} /> Live on the marketplace</Badge> : <Badge tone="amber">Not listed: {REASONS[live.reason]}</Badge>}
          </div>
          {live.listed && r.featured && <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-amber-700"><Crown size={15} /> You are a featured restaurant and appear at the top.</p>}
        </div>
      )}

      {!locked && (
        <form onSubmit={save} className="card mt-4 space-y-5 p-5">
          <div>
            <h2 className="font-display text-lg font-bold">How customers see you</h2>
            <p className="text-sm text-slate-500">Your name, logo and description come from Settings. Add cuisines, location and a cover photo here.</p>
          </div>
          <Field label={`Cuisines (up to ${MAX_CUISINES})`}>
            <div className="flex flex-wrap gap-2">
              {(settings.cuisines || []).map((c) => (
                <button type="button" key={c} onClick={() => toggleCuisine(c)} className={cn('rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 transition', f.cuisines.includes(c) ? 'bg-brand/10 text-brand ring-brand' : 'ring-slate-200 text-slate-600 hover:ring-slate-300')}>{c}</button>
              ))}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City"><input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Karachi" /></Field>
            <Field label="Area"><input className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="Clifton" /></Field>
          </div>
          <Field label="Restaurant location" hint="Pin your restaurant on the map. This location is public. You can leave it empty.">
            <div className="mb-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Latitude<input type="number" min="-90" max="90" step="any" className="input mt-1" value={f.lat ?? ''} onChange={(e) => setF((s) => ({ ...s, lat: e.target.value === '' ? null : Number(e.target.value) }))} /></label><label className="text-xs font-semibold text-slate-600">Longitude<input type="number" min="-180" max="180" step="any" className="input mt-1" value={f.lng ?? ''} onChange={(e) => setF((s) => ({ ...s, lng: e.target.value === '' ? null : Number(e.target.value) }))} /></label></div>
            <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-slate-100" /> }><LocationPicker lat={f.lat} lng={f.lng} onChange={(lat, lng) => setF((s) => ({ ...s, lat, lng }))} /></Suspense>
            <button type="button" className="btn-ghost mt-3" onClick={() => { if (!navigator.geolocation) return toast.error('Location is not available in this browser.'); navigator.geolocation.getCurrentPosition(({ coords }) => setF((s) => ({ ...s, lat: coords.latitude, lng: coords.longitude })), () => toast.error('Could not get your location.'), { enableHighAccuracy: true, timeout: 10000 }); }}>Use my current location</button>
            {((f.lat != null && (f.lat < -90 || f.lat > 90)) || (f.lng != null && (f.lng < -180 || f.lng > 180)) || ((f.lat == null) !== (f.lng == null))) && <p className="mt-2 text-xs font-semibold text-red-600">Enter both coordinates within valid latitude and longitude ranges.</p>}
          </Field>
          <Field label="Cover photo URL" hint="Paste a live HTTPS image URL. Only the URL is saved in the database.">
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid h-24 w-44 place-items-center overflow-hidden rounded-xl border border-slate-300 bg-slate-50">
                {f.coverImage ? <img src={f.coverImage} alt="Cover" className="h-full w-full object-cover" /> : <span className="text-xs font-semibold text-slate-400">Cover preview</span>}
              </div>
              <input className="input min-w-56 flex-1" type="url" value={f.coverImage} onChange={cover} placeholder="https://example.com/cover.jpg" />
              {f.coverImage && <button type="button" className="text-xs font-semibold text-red-600" onClick={() => setF({ ...f, coverImage: '' })}>Remove cover</button>}
            </div>
          </Field>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy && <Spinner />} Save</button></div>
        </form>
      )}

      <div className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">Share links</h2>
        <p className="text-sm text-slate-500">Prefer to send customers straight to your menu? Use the direct link. It works whether or not you are on the marketplace.</p>
        <div className="mt-4 space-y-3">
          {links.map(([label, url, hint]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[13px] font-semibold">{label}</p>
              <p className="text-xs text-slate-500">{hint}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="flex min-w-0 flex-1 basis-56 items-center gap-2 truncate rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200"><Link2 size={14} className="shrink-0 text-slate-400" /><span className="truncate">{url}</span></span>
                <button type="button" className="btn-ghost btn-sm" onClick={() => copy(url)}><Copy size={14} /> Copy</button>
                <a className="btn-soft btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${r.name}: ${url}`)}`}><MessageCircle size={14} /> Share</a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
