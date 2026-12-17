import { useMemo, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Check, MessageCircle, Phone, UserCheck, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { Badge, Empty, Field, FullLoader, Modal, PageHeader, Spinner, Tabs, useToast } from '../../components/ui';
import { fmtDate, friendlyError, timeAgo, waLink } from '../../lib/utils';
import { logActivity } from '../../lib/log';
import { byNewest, useCollection } from './data';

export default function Requests() {
  const { user } = useAuth();
  const { settings, plans } = usePlatform();
  const rests = useCollection('restaurants');
  const users = useCollection('users');
  const toast = useToast();
  const [tab, setTab] = useState('pending');
  const [planFor, setPlanFor] = useState({}); // restaurantId -> planId chosen by the admin
  const [reject, setReject] = useState(null);
  const [reason, setReason] = useState('');
  const [done, setDone] = useState(null); // approved restaurant, to offer a WhatsApp message
  const [busy, setBusy] = useState('');

  const rows = useMemo(() => (rests || []).filter((r) => r.approval === 'pending' || r.approval === 'rejected').sort(byNewest), [rests]);
  if (!rests || !users) return <FullLoader />;

  const owner = (r) => users.find((u) => u.id === r.ownerId);
  const list = rows.filter((r) => r.approval === tab);
  const count = (s) => rows.filter((r) => r.approval === s).length;

  const approve = async (r) => {
    setBusy(r.id);
    try {
      const planId = planFor[r.id] || r.planId;
      const b = writeBatch(db);
      b.update(doc(db, 'users', r.ownerId), { status: 'approved' });
      b.update(doc(db, 'restaurants', r.id), { approval: 'approved', approvedAt: serverTimestamp(), rejectReason: '', planId });
      await b.commit();
      logActivity(user, 'approve', `Approved registration of ${r.name}`);
      toast(`${r.name} approved. They can log in now.`);
      setDone({ ...r, planId });
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(''); }
  };

  const doReject = async () => {
    setBusy(reject.id);
    try {
      const b = writeBatch(db);
      b.update(doc(db, 'users', reject.ownerId), { status: 'rejected' });
      b.update(doc(db, 'restaurants', reject.id), { approval: 'rejected', rejectReason: reason.trim() });
      await b.commit();
      logActivity(user, 'reject', `Rejected registration of ${reject.name}${reason.trim() ? `: ${reason.trim()}` : ''}`);
      toast('Registration rejected');
      setReject(null); setReason('');
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(''); }
  };

  const reopen = async (r) => {
    try {
      const b = writeBatch(db);
      b.update(doc(db, 'users', r.ownerId), { status: 'pending' });
      b.update(doc(db, 'restaurants', r.id), { approval: 'pending', rejectReason: '' });
      await b.commit();
      toast('Moved back to waiting');
    } catch (e) { toast.error(friendlyError(e)); }
  };

  return (
    <>
      <PageHeader title="Registration requests" subtitle={settings.requireApproval !== false ? 'New restaurants cannot log in until you approve them.' : 'Automatic approval is ON in Settings, so new restaurants skip this list.'} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'pending', label: 'Waiting', count: count('pending') }, { value: 'rejected', label: 'Rejected', count: count('rejected') }]} />

      <div className="mt-4">
        {list.length === 0 ? (
          <Empty icon={UserCheck} title={tab === 'pending' ? 'No requests waiting' : 'No rejected requests'} text={tab === 'pending' ? 'When a restaurant registers, it will show up here for your approval.' : ''} />
        ) : (
          <div className="space-y-3">
            {list.map((r) => {
              const o = owner(r);
              return (
                <div key={r.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-extrabold">{r.name}</h3>
                        <Badge tone={r.approval === 'pending' ? 'amber' : 'red'}>{r.approval === 'pending' ? 'Waiting' : 'Rejected'}</Badge>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-500">Asked {timeAgo(r.createdAt)} ({fmtDate(r.createdAt)})</p>
                    </div>
                    {r.phone && <a href={waLink(r.phone)} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><MessageCircle size={15} /> WhatsApp owner</a>}
                  </div>

                  <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    <div><dt className="text-xs font-semibold text-slate-500">Owner</dt><dd className="font-medium">{o?.name || '-'}</dd></div>
                    <div><dt className="text-xs font-semibold text-slate-500">Email</dt><dd className="font-medium">{o?.email || '-'}</dd></div>
                    <div><dt className="text-xs font-semibold text-slate-500">Phone</dt><dd className="flex items-center gap-1.5 font-medium"><Phone size={13} />{r.phone || '-'}</dd></div>
                    <div><dt className="text-xs font-semibold text-slate-500">Menu link</dt><dd className="font-medium">/{r.slug}</dd></div>
                  </dl>
                  {r.approval === 'rejected' && r.rejectReason && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Reason: {r.rejectReason}</p>}

                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                    {r.approval === 'pending' ? (
                      <>
                        <Field label="Start on plan" className="w-44">
                          <select className="input" value={planFor[r.id] || r.planId} onChange={(e) => setPlanFor({ ...planFor, [r.id]: e.target.value })}>
                            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </Field>
                        <button className="btn-primary" disabled={busy === r.id} onClick={() => approve(r)}>{busy === r.id ? <Spinner /> : <Check size={16} />} Approve</button>
                        <button className="btn-danger" onClick={() => setReject(r)}><X size={16} /> Reject</button>
                      </>
                    ) : (
                      <button className="btn-ghost" onClick={() => reopen(r)}>Move back to waiting</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={Boolean(reject)} onClose={() => setReject(null)} title={`Reject ${reject?.name || ''}`}
        footer={<><button className="btn-ghost" onClick={() => setReject(null)}>Cancel</button><button className="btn-danger" onClick={doReject} disabled={busy === reject?.id}>Reject registration</button></>}>
        <Field label="Reason shown when they try to log in (optional)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Could not verify the restaurant" /></Field>
      </Modal>

      <Modal open={Boolean(done)} onClose={() => setDone(null)} title="Approved"
        footer={<><button className="btn-ghost" onClick={() => setDone(null)}>Close</button>{done?.phone && <a className="btn-primary" target="_blank" rel="noreferrer" onClick={() => setDone(null)} href={waLink(done.phone, `Hello! Your restaurant "${done.name}" is approved on ${settings.appName}. You can log in now: ${window.location.origin}/login`)}><MessageCircle size={16} /> Tell them on WhatsApp</a>}</>}>
        <p className="text-sm text-slate-600"><b>{done?.name}</b> can log in now and their free trial has started. Send them a quick message so they know.</p>
      </Modal>
    </>
  );
}
