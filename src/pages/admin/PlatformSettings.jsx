import { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../context/AuthContext';
import { logActivity } from '../../lib/log';
import { Brand, CompanyLockup, Field, PageHeader, Spinner, Toggle, useConfirm, useToast } from '../../components/ui';
import { friendlyError } from '../../lib/utils';
import { isMock } from '../../lib/firebase';
import { wipeDemoData } from '../../mock/reset';
import { ImagePlus, Trash2 } from 'lucide-react';

const Section = ({ title, hint, children }) => (
  <div className="card p-5">
    <h2 className="font-display text-lg font-bold">{title}</h2>
    {hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}
    <div className="mt-4 space-y-4">{children}</div>
  </div>
);

export default function PlatformSettings() {
  const { settings, plans } = usePlatform();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [f, setF] = useState(() => JSON.parse(JSON.stringify(settings)));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setPay = (key, k, v) => setF((s) => ({ ...s, payments: { ...s.payments, [key]: { ...s.payments[key], [k]: v } } }));
  const setImageUrl = (key) => (e) => setF((s) => ({ ...s, [key]: e.target.value.trim() }));

  const wipe = async () => {
    if (!(await confirm({ title: 'Delete ALL demo data?', text: 'This permanently removes every demo restaurant, menu, order, payment and login from this browser. Your plans, settings and super admin login stay. It cannot be undone and the demo data will not come back.', confirmText: 'Delete demo data' }))) return;
    wipeDemoData();
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await setDoc(doc(db, 'settings', 'platform'), { ...f, trialDays: Number(f.trialDays) || 0 }, { merge: true });
      logActivity(user, 'settings', 'Updated platform settings');
      toast('Settings saved');
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Platform settings" subtitle="Controls your website, sign-ups and how restaurants pay you." />
      <form onSubmit={save} className="space-y-4">
        <Section title="Your company" hint="Shown as 'A product of ...' on the website, sign-in page, marketplace and invoices.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name"><input className="input" value={f.companyName} onChange={set('companyName')} placeholder="AUHS Dynamics" /></Field>
            <Field label="Company tagline"><input className="input" value={f.companyTagline} onChange={set('companyTagline')} /></Field>
            <Field label="Company website"><input className="input" value={f.companyWebsite} onChange={set('companyWebsite')} placeholder="https://auhsdynamics.com" /></Field>
          </div>
          <Field label="Company logo" hint="Square PNG or JPG works best. Without an upload the built-in AUHS Dynamics logo is used.">
            <div className="flex flex-wrap items-center gap-4">
              <div className="rounded-2xl bg-slate-100 p-4"><CompanyLockup size={44} tagline /></div>
              <div className="rounded-2xl bg-ink p-4"><CompanyLockup light size={44} /></div>
              <div className="flex flex-col gap-2">
                <Field label="Company logo image URL"><input className="input" type="url" value={f.companyLogo} onChange={setImageUrl('companyLogo')} placeholder="https://example.com/company-logo.png" /></Field>
                {f.companyLogo && <button type="button" className="text-left text-xs font-semibold text-red-600" onClick={() => setF({ ...f, companyLogo: '' })}>Use the default logo</button>}
              </div>
            </div>
          </Field>
        </Section>

        <Section title="Brand and website text">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name"><input className="input" required value={f.appName} onChange={set('appName')} /></Field>
            <Field label="Main brand color">
              <div className="flex items-center gap-3"><input type="color" value={f.brandColor} onChange={set('brandColor')} className="h-11 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" /><span className="text-sm font-semibold text-slate-500">{f.brandColor}</span></div>
            </Field>
          </div>
          <Field label="Product logo URL" hint="Paste a live HTTPS image URL. It is saved as a URL, not uploaded to the database.">
            <div className="flex flex-wrap items-center gap-4">
              <div className="rounded-2xl bg-slate-100 p-4"><Brand name={f.appName} /></div>
              <input className="input min-w-72 flex-1" type="url" value={f.appLogo} onChange={setImageUrl('appLogo')} placeholder="https://example.com/menu-qr-logo.png" />
            </div>
          </Field>
          <Field label="Tagline"><input className="input" value={f.tagline} onChange={set('tagline')} /></Field>
          <Field label="Home page headline"><input className="input" value={f.heroTitle} onChange={set('heroTitle')} /></Field>
          <Field label="Home page description"><textarea className="input" rows={3} value={f.heroSubtitle} onChange={set('heroSubtitle')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Currency symbol"><input className="input" value={f.currency} onChange={set('currency')} /></Field>
            <Field label="Your website address" hint="Used inside QR codes. Leave empty to use the current address."><input className="input" value={f.siteUrl} onChange={set('siteUrl')} placeholder="https://yourdomain.com" /></Field>
          </div>
        </Section>

        <Section title="Sign-ups and trial">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Free trial length (days)" hint="Set 0 for no trial."><input className="input" type="number" min="0" value={f.trialDays} onChange={set('trialDays')} /></Field>
            <Field label="Plan given to new sign-ups" hint="They get this plan's features during the trial. Pick Premium to let them try everything.">
              <select className="input" value={f.defaultPlanId} onChange={set('defaultPlanId')}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </Field>
          </div>
          <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span><span className="block text-sm font-semibold">Approve new restaurants by hand</span><span className="text-xs text-slate-500">ON: a new restaurant cannot log in until you approve it in Requests. OFF: everyone is approved automatically.</span></span><Toggle checked={f.requireApproval !== false} onChange={(v) => setF({ ...f, requireApproval: v })} label="Require approval" /></label>
          <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span><span className="block text-sm font-semibold">Allow new sign-ups</span><span className="text-xs text-slate-500">Turn off to close registration.</span></span><Toggle checked={f.allowSignup} onChange={(v) => setF({ ...f, allowSignup: v })} label="Allow sign-ups" /></label>
        </Section>

        <Section title="Restaurant marketplace" hint="The public /explore page where customers browse restaurants. Only plans with the marketplace feature (Advance and Premium by default) are listed; you can still allow or block any restaurant from its Manage window.">
          <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span><span className="block text-sm font-semibold">Marketplace is on</span><span className="text-xs text-slate-500">Turn off to hide the whole marketplace page.</span></span><Toggle checked={f.marketplaceEnabled !== false} onChange={(v) => setF({ ...f, marketplaceEnabled: v })} label="Marketplace on" /></label>
          <Field label="Cuisine list" hint="One per line. Restaurants pick up to 4 of these.">
            <textarea className="input" rows={5} value={(f.cuisines || []).join('\n')} onChange={(e) => setF({ ...f, cuisines: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
          </Field>
        </Section>

        <Section title="Support contact" hint="Shown on the website footer and billing page.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp number" hint="With country code, like 923001234567"><input className="input" value={f.supportWhatsapp} onChange={set('supportWhatsapp')} /></Field>
            <Field label="Support email"><input className="input" type="email" value={f.supportEmail} onChange={set('supportEmail')} /></Field>
          </div>
        </Section>

        <Section title="Announcement banner" hint="Shows at the top of your home page.">
          <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span className="text-sm font-semibold">Show banner</span><Toggle checked={f.announcementOn} onChange={(v) => setF({ ...f, announcementOn: v })} label="Show banner" /></label>
          <Field label="Banner text"><input className="input" value={f.announcement} onChange={set('announcement')} placeholder="Eid offer: 20% off yearly plans" /></Field>
        </Section>

        <Section title="Notice for restaurants" hint="Shows at the top of every restaurant's dashboard. Good for maintenance news or offers.">
          <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span className="text-sm font-semibold">Show notice</span><Toggle checked={f.broadcastOn} onChange={(v) => setF({ ...f, broadcastOn: v })} label="Show notice" /></label>
          <Field label="Notice text"><input className="input" value={f.broadcast} onChange={set('broadcast')} placeholder="New: coupons are now available on Advance plans" /></Field>
        </Section>

        <Section title="Payment methods" hint="Restaurants see these details when they pay for a plan.">
          {Object.entries(f.payments).map(([key, m]) => (
            <div key={key} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between"><p className="font-semibold">{m.title}</p><Toggle checked={m.enabled} onChange={(v) => setPay(key, 'enabled', v)} label={`${m.title} enabled`} /></div>
              {m.enabled && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input className="input" placeholder="Account holder name" value={m.accountName} onChange={(e) => setPay(key, 'accountName', e.target.value)} />
                  <input className="input" placeholder={key === 'bank' ? 'IBAN / account number' : 'Mobile number'} value={m.number} onChange={(e) => setPay(key, 'number', e.target.value)} />
                  <input className="input sm:col-span-2" placeholder="Extra instructions (optional, e.g. bank name and branch)" value={m.extra} onChange={(e) => setPay(key, 'extra', e.target.value)} />
                </div>
              )}
            </div>
          ))}
        </Section>

        {isMock && (
          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-5">
            <h2 className="font-display text-lg font-bold text-red-700">Delete demo data</h2>
            <p className="mt-1 text-sm text-red-900/70">You are running in local demo mode. This permanently removes all demo restaurants, menus, orders, payments and logins so you can start clean. Plans, settings and your super admin login are kept. When you connect Firebase there is no demo data to delete.</p>
            <button type="button" onClick={wipe} className="btn-danger mt-4"><Trash2 size={16} /> Delete all demo data</button>
          </div>
        )}

        <div className="sticky bottom-20 flex justify-end lg:bottom-4"><button className="btn-primary px-7 py-3 shadow-xl" disabled={busy}>{busy && <Spinner />} Save settings</button></div>
      </form>
    </>
  );
}
