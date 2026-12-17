import { useMemo, useState } from 'react';
import { collection, deleteField, doc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { ExternalLink, Pencil, Search, Store, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../context/AuthContext';
import { logActivity } from '../../lib/log';
import { Badge, Empty, Field, FullLoader, Modal, PageHeader, Spinner, Tabs, Toggle, useConfirm, useToast } from '../../components/ui';
import { listingStatus } from '../../lib/marketplace';
import { accessInfo, fmtDate, friendlyError, toInputDate } from '../../lib/utils';
import { addPeriod, byNewest, useCollection } from './data';

const tone = { active: 'green', trial: 'amber', expired: 'red', suspended: 'red' };

function EditModal({ r, onClose, plans, ownerEmail }) {
  const toast = useToast();
  const { user } = useAuth();
  const { getPlan } = usePlatform();
  const [f, setF] = useState(() => ({ name: r.name, phone: r.phone || '', planId: r.planId, active: r.active !== false, paidUntil: toInputDate(r.paidUntil), mp: r.marketplaceOverride || 'default', featured: Boolean(r.featured) }));
  const [busy, setBusy] = useState(false);
  const open = true;

  const extend = (period) => {
    const base = f.paidUntil && new Date(f.paidUntil) > new Date() ? new Date(f.paidUntil) : new Date();
    setF({ ...f, paidUntil: toInputDate(addPeriod(base, period)) });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', r.id), {
        name: f.name.trim(), phone: f.phone.trim(), planId: f.planId, active: f.active,
        paidUntil: f.paidUntil ? new Date(`${f.paidUntil}T23:59:59`) : null,
        marketplaceOverride: f.mp === 'default' ? deleteField() : f.mp, featured: f.featured,
      });
      const notes = [];
      if (f.planId !== r.planId) notes.push(`plan ${getPlan(r.planId)?.name} to ${getPlan(f.planId)?.name}`);
      if (f.active !== (r.active !== false)) notes.push(f.active ? 'reactivated' : 'suspended');
      if (f.mp !== (r.marketplaceOverride || 'default')) notes.push(`marketplace ${f.mp === 'allow' ? 'allowed' : f.mp === 'deny' ? 'blocked' : 'back to plan default'}`);
      if (f.featured !== Boolean(r.featured)) notes.push(f.featured ? 'featured' : 'unfeatured');
      logActivity(user, f.active ? 'restaurant' : 'suspend', `Updated ${r.name}${notes.length ? `: ${notes.join(', ')}` : ''}`);
      toast('Restaurant updated');
      onClose();
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Manage ${r.name}`}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button form="rest-form" className="btn-primary" disabled={busy}>{busy && <Spinner />} Save</button></>}>
      <form id="rest-form" onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-500">Owner: {ownerEmail || 'unknown'} · Joined {fmtDate(r.createdAt)}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="WhatsApp"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        </div>
        <Field label="Plan">
          <select className="input" value={f.planId} onChange={(e) => setF({ ...f, planId: e.target.value })}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active === false ? ' (hidden)' : ''}</option>)}
          </select>
        </Field>
        <Field label="Paid until" hint="Leave empty to put the restaurant on the free trial counted from its sign-up date.">
          <div className="flex flex-wrap gap-2">
            <input type="date" className="input w-auto flex-1" value={f.paidUntil} onChange={(e) => setF({ ...f, paidUntil: e.target.value })} />
            <button type="button" className="btn-soft btn-sm" onClick={() => extend('monthly')}>+1 month</button>
            <button type="button" className="btn-soft btn-sm" onClick={() => extend('yearly')}>+1 year</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setF({ ...f, paidUntil: '' })}>Clear</button>
          </div>
        </Field>
        <Field label="Marketplace" hint="Default follows the plan. Allow lists the restaurant even on a plan without the marketplace (a free gift). Block hides it.">
          <select className="input" value={f.mp} onChange={(e) => setF({ ...f, mp: e.target.value })}>
            <option value="default">Follow the plan</option><option value="allow">Always allow</option><option value="deny">Block</option>
          </select>
        </Field>
        <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
          <span><span className="block text-sm font-semibold">Featured on the marketplace</span><span className="text-xs text-slate-500">Pins the restaurant to the top "Featured" row.</span></span>
          <Toggle checked={f.featured} onChange={(v) => setF({ ...f, featured: v })} label="Featured" />
        </label>
        <label className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
          <span><span className="block text-sm font-semibold">Account active</span><span className="text-xs text-slate-500">Turn off to suspend the restaurant and hide its menu.</span></span>
          <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Active" />
        </label>
      </form>
    </Modal>
  );
}

export default function Restaurants() {
  const { settings, plans, getPlan } = usePlatform();
  const { user } = useAuth();
  const rests = useCollection('restaurants');
  const users = useCollection('users');
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [edit, setEdit] = useState(null);

  const emailOf = (uid) => users?.find((u) => u.id === uid)?.email;

  const rows = useMemo(() => {
    if (!rests) return [];
    return rests.filter((r) => r.approval !== 'pending' && r.approval !== 'rejected').map((r) => ({ ...r, _s: accessInfo(r, settings) })).sort(byNewest);
  }, [rests, settings]);

  const counts = useMemo(() => rows.reduce((a, r) => ({ ...a, [r._s.status]: (a[r._s.status] || 0) + 1 }), {}), [rows]);

  if (!rests || !users) return <FullLoader />;

  const term = q.trim().toLowerCase();
  const list = rows.filter((r) => (tab === 'all' || r._s.status === tab) && (!term || `${r.name} ${r.slug} ${emailOf(r.ownerId) || ''} ${r.phone || ''}`.toLowerCase().includes(term)));

  const remove = async (r) => {
    if (!(await confirm({ title: `Delete "${r.name}"?`, text: 'This permanently deletes the restaurant, its menu and its public link. The owner login is not removed.', confirmText: 'Delete restaurant' }))) return;
    try {
      const [cs, is] = await Promise.all([getDocs(collection(db, 'restaurants', r.id, 'categories')), getDocs(collection(db, 'restaurants', r.id, 'items'))]);
      const docs = [...cs.docs, ...is.docs];
      for (let i = 0; i < docs.length; i += 400) {
        const b = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
        await b.commit();
      }
      const b = writeBatch(db);
      b.delete(doc(db, 'restaurants', r.id));
      await b.commit();
      logActivity(user, 'suspend', `Deleted restaurant ${r.name}`);
      toast('Restaurant deleted');
    } catch (e) { toast.error(friendlyError(e)); }
  };

  return (
    <>
      <PageHeader title="Restaurants" subtitle={`${rows.length} registered`} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" placeholder="Search name, link, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: rows.length }, { value: 'active', label: 'Paying', count: counts.active || 0 }, { value: 'trial', label: 'Trial', count: counts.trial || 0 }, { value: 'expired', label: 'Expired', count: counts.expired || 0 }, { value: 'suspended', label: 'Suspended', count: counts.suspended || 0 }]} />

      <div className="mt-4">
        {list.length === 0 ? <Empty icon={Store} title="No restaurants found" text="Try another search or filter." /> : (
          <div className="card divide-y divide-slate-100 overflow-hidden">
            {list.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-brand/10 font-display font-extrabold text-brand">
                  {r.logo ? <img src={r.logo} alt="" className="h-full w-full object-cover" /> : r.name?.[0]}
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-semibold">{r.name}</p>
                  <p className="truncate text-xs text-slate-500">{emailOf(r.ownerId) || '-'} · /{r.slug}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="dark">{getPlan(r.planId)?.name || r.planId}</Badge>
                  {r.featured && <Badge tone="amber">Featured</Badge>}
                  {listingStatus(r, settings, getPlan).listed && <Badge tone="blue">Marketplace</Badge>}
                  <Badge tone={tone[r._s.status]}>{{ active: 'Paying', trial: 'Trial', expired: 'Expired', suspended: 'Suspended' }[r._s.status]}</Badge>
                </div>
                <p className="w-32 text-xs text-slate-500">{r._s.expiresAt ? `${r._s.status === 'expired' ? 'Ended' : 'Until'} ${fmtDate(r._s.expiresAt)}` : ''}<br />{(r.views || 0).toLocaleString()} scans{r.orderCount ? `, ${r.orderCount} orders` : ''}</p>
                <div className="flex">
                  <a href={`/${r.slug}`} target="_blank" rel="noreferrer" aria-label="Open menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ExternalLink size={16} /></a>
                  <button aria-label="Manage" onClick={() => setEdit(r)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
                  <button aria-label="Delete" onClick={() => remove(r)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {edit && <EditModal key={edit.id} r={edit} onClose={() => setEdit(null)} plans={plans} ownerEmail={emailOf(edit.ownerId)} />}
    </>
  );
}
