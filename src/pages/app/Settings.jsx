import { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { Lock, Moon, Sun } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Field, LockedNote, PageHeader, Spinner, Tabs, Toggle, useToast } from '../../components/ui';
import { DAYS, defaultHours, orderTypesOf } from '../../lib/orders';
import { cn, friendlyError, menuUrl } from '../../lib/utils';

export default function Settings() {
  const { restaurant: r, profile, resetPassword, user } = useAuth();
  const { settings } = usePlatform();
  const P = useRestaurantPlan(r);
  const menuLink = r?.slug ? menuUrl(r.slug, settings) : '';
  const toast = useToast();
  const [tab, setTab] = useState('profile');
  const [f, setF] = useState(() => ({
    name: r.name || '', description: r.description || '', address: r.address || '', phone: r.phone || '',
    currency: r.currency || 'Rs.', logo: r.logo || '', brandColor: r.brandColor || '#e4572e', languageMode: r.languageMode || 'en',
    menuTheme: r.menuTheme || 'light', orderTypes: orderTypesOf(r),
    taxPercent: r.taxPercent ?? 0, servicePercent: r.servicePercent ?? 0, deliveryFee: r.deliveryFee ?? 0,
    freeDeliveryAbove: r.freeDeliveryAbove ?? 0, minOrder: r.minOrder ?? 0, prepTime: r.prepTime ?? 20,
    hoursEnabled: Boolean(r.hoursEnabled), hours: r.hours || defaultHours(),
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const num = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value === '' ? '' : Number(e.target.value) }));
  const setHour = (day, k, v) => setF((s) => ({ ...s, hours: { ...s.hours, [day]: { ...s.hours[day], [k]: v } } }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const n = (v) => Math.max(0, Number(v) || 0);
      await updateDoc(doc(db, 'restaurants', r.id), {
        name: f.name.trim(), description: f.description.trim(), address: f.address.trim(), phone: f.phone.trim(),
        currency: f.currency.trim() || 'Rs.', logo: f.logo,
        languageMode: P.has('bilingual') ? f.languageMode : 'en',
        brandColor: P.has('customTheme') ? f.brandColor : '',
        menuTheme: P.has('customTheme') ? f.menuTheme : 'light',
        orderTypes: { dinein: f.orderTypes.dinein, takeaway: f.orderTypes.takeaway, delivery: P.has('delivery') && f.orderTypes.delivery },
        taxPercent: Math.min(100, n(f.taxPercent)), servicePercent: Math.min(100, n(f.servicePercent)), deliveryFee: n(f.deliveryFee),
        freeDeliveryAbove: n(f.freeDeliveryAbove), minOrder: n(f.minOrder), prepTime: Math.max(1, n(f.prepTime) || 20),
        hoursEnabled: f.hoursEnabled, hours: f.hours,
      });
      toast('Settings saved');
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  const reset = async () => {
    try { await resetPassword(user.email); toast(`Password reset link sent to ${user.email}`); } catch (e) { toast.error(friendlyError(e)); }
  };

  const online = P.has('liveOrders');
  const types = [['dinein', 'Dine-in', 'Guests order from their table'], ['takeaway', 'Takeaway', 'Guests collect from the counter'], ['delivery', 'Delivery', 'You deliver to the guest address']];

  return (
    <>
      <PageHeader title="Settings" subtitle="How your restaurant looks and takes orders." />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'profile', label: 'Restaurant' }, { value: 'ordering', label: 'Ordering' }, { value: 'hours', label: 'Opening hours' }, { value: 'look', label: 'Look and language' }, { value: 'account', label: 'Account' }]} /></div>

      <form onSubmit={save} className="space-y-4">
        {tab === 'profile' && (
          <div className="card p-5">
            <div className="flex gap-4">
              <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-slate-300 bg-slate-50 text-slate-400">
                {f.logo ? <img src={f.logo} alt="Logo" className="h-full w-full object-cover" /> : <span className="text-xs font-semibold">Logo preview</span>}
              </div>
              <div className="flex-1 space-y-3">
                <Field label="Restaurant name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
                <Field label="Logo image URL" hint="Paste a live HTTPS image URL. The URL is saved; the picture is not uploaded to the database."><input className="input" type="url" value={f.logo} onChange={set('logo')} placeholder="https://example.com/logo.png" /></Field>
                {f.logo && <button type="button" className="text-xs font-semibold text-red-600" onClick={() => setF({ ...f, logo: '' })}>Remove logo</button>}
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Short description"><input className="input" maxLength={120} value={f.description} onChange={set('description')} placeholder="Grills, burgers and chai since 2015" /></Field>
              <Field label="Address / area"><input className="input" value={f.address} onChange={set('address')} placeholder="Clifton, Karachi" /></Field>
              <Field label="WhatsApp number" hint="Orders and customer calls use this number. Example: 03001234567."><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
              <Field label="Currency symbol"><input className="input" value={f.currency} onChange={set('currency')} maxLength={6} /></Field>
            </div>
            <p className="mt-4 text-xs text-slate-500">Menu link: <a href={menuLink} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">{menuLink}</a>. This link is unique to {r.name}.</p>
          </div>
        )}

        {tab === 'ordering' && (
          <>
            {!online && <LockedNote>Online ordering is not in your plan, so guests can only send a WhatsApp message. Fees and order types below apply once you upgrade. <Link to="/app/billing" className="font-bold underline">See plans</Link></LockedNote>}
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Order types</h2>
              <p className="text-sm text-slate-500">Choose how guests can receive their order.</p>
              <div className="mt-4 space-y-2">
                {types.map(([k, label, hint]) => {
                  const locked = k === 'delivery' && !P.has('delivery');
                  return (
                    <label key={k} className={cn('flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3', locked && 'opacity-50')}>
                      <span><span className="block text-sm font-semibold">{label} {locked && <Lock size={12} className="inline" />}</span><span className="text-xs text-slate-500">{hint}</span></span>
                      <Toggle disabled={locked} checked={f.orderTypes[k] && !locked} onChange={(v) => setF({ ...f, orderTypes: { ...f.orderTypes, [k]: v } })} label={label} />
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Charges and rules</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Tax (GST) percent" hint="Added to every order. 0 for none."><input className="input" type="number" min="0" max="100" step="any" value={f.taxPercent} onChange={num('taxPercent')} /></Field>
                <Field label="Service charge percent" hint="Added to dine-in orders only."><input className="input" type="number" min="0" max="100" step="any" value={f.servicePercent} onChange={num('servicePercent')} /></Field>
                <Field label="Delivery fee"><input className="input" type="number" min="0" value={f.deliveryFee} onChange={num('deliveryFee')} /></Field>
                <Field label="Free delivery above" hint="0 means delivery is never free."><input className="input" type="number" min="0" value={f.freeDeliveryAbove} onChange={num('freeDeliveryAbove')} /></Field>
                <Field label="Minimum order amount" hint="Guests cannot order below this."><input className="input" type="number" min="0" value={f.minOrder} onChange={num('minOrder')} /></Field>
                <Field label="Preparation time (minutes)" hint="Shown to guests as the estimated time."><input className="input" type="number" min="1" value={f.prepTime} onChange={num('prepTime')} /></Field>
              </div>
            </div>
          </>
        )}

        {tab === 'hours' && (
          <div className="card p-5">
            <label className="flex items-center justify-between gap-3">
              <span><span className="block font-display text-lg font-bold">Show opening hours</span><span className="text-sm text-slate-500">Guests see Open or Closed, and cannot order while you are closed.</span></span>
              <Toggle checked={f.hoursEnabled} onChange={(v) => setF({ ...f, hoursEnabled: v })} label="Opening hours" />
            </label>
            <div className={cn('mt-5 space-y-2', !f.hoursEnabled && 'pointer-events-none opacity-40')}>
              {DAYS.map(([k, label]) => {
                const h = f.hours[k] || { open: true, from: '11:00', to: '23:00' };
                return (
                  <div key={k} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5">
                    <span className="w-24 text-sm font-semibold">{label}</span>
                    <Toggle checked={h.open} onChange={(v) => setHour(k, 'open', v)} label={`${label} open`} />
                    {h.open ? (
                      <span className="flex items-center gap-2 text-sm">
                        <input type="time" className="input w-auto py-1.5" value={h.from} onChange={(e) => setHour(k, 'from', e.target.value)} /> to
                        <input type="time" className="input w-auto py-1.5" value={h.to} onChange={(e) => setHour(k, 'to', e.target.value)} />
                      </span>
                    ) : <span className="text-sm text-slate-400">Closed all day</span>}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">If the closing time is earlier than the opening time (for example 11:00 to 02:00), it counts as after midnight.</p>
          </div>
        )}

        {tab === 'look' && (
          <div className="card p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand color">
                <div className="flex items-center gap-3">
                  <input type="color" disabled={!P.has('customTheme')} value={f.brandColor} onChange={set('brandColor')} className="h-11 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 disabled:opacity-40" />
                  <span className="text-sm font-semibold text-slate-500">{P.has('customTheme') ? f.brandColor : <span className="flex items-center gap-1"><Lock size={14} /> Higher plans</span>}</span>
                </div>
              </Field>
              <Field label="Menu language">
                <select className="input" disabled={!P.has('bilingual')} value={f.languageMode} onChange={set('languageMode')}>
                  <option value="en">English only</option>
                  <option value="both">English + Urdu (guest can switch)</option>
                </select>
              </Field>
            </div>
            <Field label="Menu style" className="mt-5">
              <div className="grid max-w-md grid-cols-2 gap-3">
                {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([k, label, I]) => (
                  <button type="button" key={k} disabled={!P.has('customTheme')} onClick={() => setF({ ...f, menuTheme: k })} className={cn('flex items-center gap-2.5 rounded-xl border-2 p-3 text-left text-sm font-semibold disabled:opacity-40', f.menuTheme === k ? 'border-brand bg-brand/5' : 'border-slate-200')}>
                    <span className={cn('grid h-9 w-9 place-items-center rounded-lg', k === 'dark' ? 'bg-ink text-white' : 'bg-amber-50 text-amber-600')}><I size={18} /></span>{label}
                  </button>
                ))}
              </div>
            </Field>
            {(!P.has('customTheme') || !P.has('bilingual')) && <div className="mt-4"><LockedNote>Some options are not in your plan. <Link to="/app/billing" className="font-bold underline">See plans</Link></LockedNote></div>}
          </div>
        )}

        {tab === 'account' && (
          <div className="card p-5">
            <h2 className="font-display text-lg font-bold">Account</h2>
            <p className="mt-2 text-sm text-slate-600">{profile?.name} · {profile?.email}</p>
            <button type="button" className="btn-ghost btn-sm mt-3" onClick={reset}>Email me a password reset link</button>
          </div>
        )}

        {tab !== 'account' && <div className="flex justify-end"><button className="btn-primary px-6" disabled={busy}>{busy && <Spinner />} Save changes</button></div>}
      </form>
    </>
  );
}
