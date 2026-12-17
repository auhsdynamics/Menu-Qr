import { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { Check, Clock, Copy, FileText, MessageCircle, Minus, Printer, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Badge, Brand, Empty, Field, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { FEATURES, LIMITS, limitText } from '../../lib/defaults';
import { cn, fmtDate, formatPrice, friendlyError, toDate } from '../../lib/utils';

const statusTone = { pending: 'amber', approved: 'green', rejected: 'red' };

export default function Billing() {
  const { restaurant: r, profile } = useAuth();
  const { plans, settings } = usePlatform();
  const P = useRestaurantPlan(r);
  const toast = useToast();
  const [yearly, setYearly] = useState(false);
  const [payments, setPayments] = useState([]);
  const [pick, setPick] = useState(null);
  const [f, setF] = useState({ method: '', txnId: '', sender: '', note: '', screenshot: '' });
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'payments'), where('ownerId', '==', r.ownerId));
    return onSnapshot(q, (s) => setPayments(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0))), () => {});
  }, [r.ownerId]);

  const methods = Object.entries(settings.payments || {}).filter(([, m]) => m.enabled);
  const active = plans.filter((p) => p.active !== false);
  const hasPending = payments.some((p) => p.status === 'pending');
  const wa = settings.supportWhatsapp?.replace(/\D/g, '');

  const price = (p) => (yearly && p.priceYearly > 0 ? p.priceYearly : p.priceMonthly);

  const open = (p) => {
    setPick(p);
    setF({ method: methods[0]?.[0] || '', txnId: '', sender: '', note: '', screenshot: '' });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!f.screenshot) return toast.error('Please attach a screenshot of your payment.');
    setBusy(true);
    try {
      const period = yearly && pick.priceYearly > 0 ? 'yearly' : 'monthly';
      await addDoc(collection(db, 'payments'), {
        restaurantId: r.id, ownerId: r.ownerId, restaurantName: r.name, ownerEmail: profile?.email || '',
        planId: pick.id, planName: pick.name, period, amount: price(pick),
        method: f.method, txnId: f.txnId.trim(), sender: f.sender.trim(), note: f.note.trim(), screenshot: f.screenshot,
        status: 'pending', createdAt: serverTimestamp(),
      });
      toast('Payment sent for checking. We will activate your plan shortly.');
      setPick(null);
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  const copy = (t) => navigator.clipboard?.writeText(t).then(() => toast('Copied')).catch(() => {});
  const m = methods.find(([k]) => k === f.method)?.[1];
  const { status, expiresAt } = P.access;

  return (
    <>
      <PageHeader title="Billing" subtitle="Your plan, payments and renewals." />

      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-[13px] font-semibold text-slate-500">Current plan</p>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="font-display text-2xl font-extrabold">{P.plan.name}</span>
            <Badge tone={{ active: 'green', trial: 'amber', expired: 'red', suspended: 'red' }[status]}>{{ active: 'Active', trial: 'Free trial', expired: 'Expired', suspended: 'Suspended' }[status]}</Badge>
          </div>
          {expiresAt && <p className="mt-1 text-sm text-slate-500">{status === 'expired' ? 'Ended on' : status === 'trial' ? 'Trial ends on' : 'Paid until'} {fmtDate(expiresAt)}</p>}
        </div>
        {hasPending && <Badge tone="amber"><Clock size={13} /> Payment waiting for approval</Badge>}
      </div>

      {status === 'suspended' ? (
        <div className="mt-5"><Empty title="Account suspended" text="Please contact support to reactivate your account." action={wa && <a className="btn-primary" href={`https://wa.me/${wa}`}><MessageCircle size={16} /> WhatsApp support</a>} /></div>
      ) : (
        <>
          <div className="mt-6 flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold">Choose a plan</h2>
            {active.some((p) => p.priceYearly > 0) && (
              <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200">
                {[['Monthly', false], ['Yearly', true]].map(([l, v]) => (
                  <button key={l} onClick={() => setYearly(v)} className={cn('rounded-full px-4 py-1.5 text-[13px] font-semibold', yearly === v ? 'bg-ink text-white' : 'text-slate-600')}>{l}</button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {active.map((p) => {
              const current = p.id === r.planId && (status === 'active' || status === 'trial');
              return (
                <div key={p.id} className={cn('card flex flex-col p-5', p.popular && 'ring-2 ring-brand')}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold">{p.name}</h3>
                    {p.popular && <Badge tone="brand">Most chosen</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{p.tagline}</p>
                  <p className="mt-4"><span className="font-display text-3xl font-extrabold">{formatPrice(settings.currency, price(p))}</span> <span className="text-sm text-slate-500">/ {yearly && p.priceYearly > 0 ? 'year' : 'month'}</span></p>
                  <ul className="my-5 flex-1 space-y-2 text-sm">
                    {LIMITS.map((l) => limitText(p, l.key) && <li key={l.key} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand" />{limitText(p, l.key)}</li>)}
                    {FEATURES.map((ft) => (
                      <li key={ft.key} className={cn('flex gap-2', !p.features?.[ft.key] && 'text-slate-400')}>
                        {p.features?.[ft.key] ? <Check size={16} className="mt-0.5 shrink-0 text-brand" /> : <Minus size={16} className="mt-0.5 shrink-0" />}{ft.label}
                      </li>
                    ))}
                  </ul>
                  <button className={p.popular ? 'btn-primary' : 'btn-dark'} disabled={hasPending} onClick={() => open(p)}>
                    {current && status === 'active' ? 'Renew this plan' : current ? 'Choose and pay' : status === 'active' ? 'Switch to this plan' : 'Choose plan'}
                  </button>
                </div>
              );
            })}
          </div>
          {hasPending && <p className="mt-3 text-sm text-slate-500">You can choose another plan after your pending payment is checked.</p>}
        </>
      )}

      <h2 className="mb-3 mt-9 font-display text-xl font-extrabold">Payment history</h2>
      {payments.length === 0 ? <p className="text-sm text-slate-500">No payments yet.</p> : (
        <div className="card divide-y divide-slate-100">
          {payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <p className="font-semibold">{p.planName} <span className="font-normal text-slate-500">({p.period})</span></p>
                <p className="text-xs text-slate-500">{fmtDate(p.createdAt)} · {settings.payments?.[p.method]?.title || p.method}{p.txnId ? ` · ID ${p.txnId}` : ''}</p>
                {p.status === 'rejected' && p.adminNote && <p className="mt-1 text-xs text-red-600">{p.adminNote}</p>}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold">{formatPrice(settings.currency, p.amount)}</span>
                <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                {p.status === 'approved' && <button className="btn-ghost btn-sm" onClick={() => setInvoice(p)}><FileText size={14} /> Invoice</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(invoice)} onClose={() => setInvoice(null)} wide title="Invoice"
        footer={<><button className="btn-ghost" onClick={() => setInvoice(null)}>Close</button><button className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></>}>
        {invoice && (
          <div className="print-area rounded-xl border border-slate-200 p-6 text-sm">
            <div className="flex items-start justify-between">
              <div><Brand name={settings.appName} /><p className="mt-2 text-xs text-slate-500">Issued by {settings.companyName}{settings.companyWebsite ? ` · ${settings.companyWebsite}` : ''}</p></div>
              <div className="text-right"><p className="font-display text-2xl font-extrabold">INVOICE</p><p className="text-slate-500">#{invoice.txnId || invoice.id.slice(0, 8).toUpperCase()}</p></div>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div><p className="text-xs font-semibold text-slate-500">Billed to</p><p className="font-semibold">{r.name}</p><p>{profile?.name}</p><p className="text-slate-500">{profile?.email}</p></div>
              <div className="sm:text-right"><p className="text-xs font-semibold text-slate-500">Date</p><p className="font-semibold">{fmtDate(invoice.reviewedAt || invoice.createdAt)}</p><p className="mt-2 text-xs font-semibold text-slate-500">Paid via</p><p>{settings.payments?.[invoice.method]?.title || invoice.method}</p></div>
            </div>
            <table className="mt-6 w-full">
              <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
              <tbody><tr className="border-b border-slate-100"><td className="py-3">{invoice.planName} plan, {invoice.period === 'yearly' ? '1 year' : '1 month'}</td><td className="py-3 text-right">{formatPrice(settings.currency, invoice.amount)}</td></tr></tbody>
              <tfoot><tr><td className="pt-3 font-bold">Total paid</td><td className="pt-3 text-right font-display text-xl font-extrabold">{formatPrice(settings.currency, invoice.amount)}</td></tr></tfoot>
            </table>
            <p className="mt-6 text-xs text-slate-500">{invoice.txnId ? `Transaction ID: ${invoice.txnId}. ` : ''}Thank you for your payment.</p>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(pick)} onClose={() => setPick(null)} title={pick ? `Pay for ${pick.name}` : ''}
        footer={<><button className="btn-ghost" onClick={() => setPick(null)}>Cancel</button><button form="pay-form" className="btn-primary" disabled={busy || !f.method || !f.screenshot}>{busy && <Spinner />} I have paid, submit</button></>}>
        {pick && (
          <form id="pay-form" onSubmit={submit} className="space-y-4">
            <div className="rounded-xl bg-ink p-4 text-white">
              <p className="text-sm text-white/60">Amount to send</p>
              <p className="font-display text-3xl font-extrabold">{formatPrice(settings.currency, price(pick))}</p>
              <p className="text-xs text-white/50">{pick.name} plan, {yearly && pick.priceYearly > 0 ? '1 year' : '1 month'}</p>
            </div>
            {methods.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Payment details are not set up yet. Please contact support.</p>
            ) : (
              <>
                <Field label="1. Send money using">
                  <div className="flex flex-wrap gap-2">
                    {methods.map(([k, mm]) => (
                      <button type="button" key={k} onClick={() => setF({ ...f, method: k })} className={cn('rounded-lg px-3.5 py-2 text-sm font-semibold ring-1', f.method === k ? 'bg-brand/10 text-brand ring-brand' : 'ring-slate-200')}>{mm.title}</button>
                    ))}
                  </div>
                </Field>
                {m && (
                  <div className="rounded-xl bg-slate-50 p-4 text-sm">
                    <p className="font-semibold">{m.accountName}</p>
                    <button type="button" onClick={() => copy(m.number)} className="mt-1 flex items-center gap-2 font-display text-xl font-extrabold">{m.number} <Copy size={15} className="text-slate-400" /></button>
                    {m.extra && <p className="mt-1 text-slate-500">{m.extra}</p>}
                  </div>
                )}
                <Field label="2. Payment screenshot URL" hint="Paste a live HTTPS image URL. It is saved as a URL and no image bytes are stored in the database.">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="grid h-32 w-24 place-items-center overflow-hidden rounded-xl border border-slate-300 bg-slate-50">
                      {f.screenshot ? <img src={f.screenshot} alt="Payment screenshot" className="h-full w-full object-cover" /> : <span className="px-2 text-center text-xs font-semibold text-slate-400">Preview</span>}
                    </div>
                    <input className="input min-w-56 flex-1" type="url" required value={f.screenshot} onChange={(e) => setF((s) => ({ ...s, screenshot: e.target.value.trim() }))} placeholder="https://example.com/payment.png" />
                    {f.screenshot && <button type="button" className="flex items-center gap-1 text-xs font-semibold text-red-600" onClick={() => setF({ ...f, screenshot: '' })}><X size={14} /> Remove</button>}
                  </div>
                </Field>
                <Field label="3. Extra details (optional)">
                  <div className="space-y-3">
                    <input className="input" placeholder="Transaction ID (optional)" value={f.txnId} onChange={(e) => setF({ ...f, txnId: e.target.value })} />
                    <input className="input" placeholder="Number you paid from (optional)" value={f.sender} onChange={(e) => setF({ ...f, sender: e.target.value })} />
                    <input className="input" placeholder="Note (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
                  </div>
                </Field>
              </>
            )}
          </form>
        )}
      </Modal>
    </>
  );
}
