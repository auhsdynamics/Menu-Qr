import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Bell, BellOff, Bike, Check, ChefHat, Clock, Download, Lock, MessageCircle, PackageCheck, Printer, Search, ShoppingBag, Star, Store, Utensils, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Badge, Empty, Field, Modal, PageHeader, Spinner, Tabs, Toggle, useToast } from '../../components/ui';
import { ORDER_STATUS, ORDER_TYPES, beep, downloadText, itemChoicesText, orderWhatsAppUrl, ordersToCsv } from '../../lib/orders';
import { cn, fmtDate, formatPrice, friendlyError, normalizePhone, toDate, waLink } from '../../lib/utils';

const typeIcon = { dinein: Utensils, takeaway: ShoppingBag, delivery: Bike };

function useTick(ms = 30000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}
const ago = (ts) => {
  const m = Math.max(0, Math.floor((Date.now() - (toDate(ts)?.getTime() || Date.now())) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

function OrderCard({ o, cur, rest, onStatus, onCancel, onPrint, onResend, prep }) {
  const TI = typeIcon[o.type] || ShoppingBag;
  const mins = Math.floor((Date.now() - (toDate(o.createdAt)?.getTime() || Date.now())) / 60000);
  const late = (o.status === 'new' && mins >= 5) || (o.status === 'preparing' && mins >= (prep || 20) + 10);
  const next = { new: ['preparing', 'Accept', ChefHat], preparing: ['ready', 'Mark ready', PackageCheck], ready: ['completed', o.type === 'delivery' ? 'Handed to rider' : 'Complete', Check] }[o.status];
  return (
    <article className={cn('card p-4 transition', o.status === 'new' && 'border-sky-300 shadow-[0_0_0_3px_rgba(56,189,248,.15)]', late && 'border-red-300')}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-extrabold leading-tight">#{o.number}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500"><TI size={13} /> {ORDER_TYPES[o.type]}{o.table ? ` · Table ${o.table}` : ''}</p>
        </div>
        <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold', late ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-600')}><Clock size={12} /> {ago(o.createdAt)}</span>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {(o.items || []).map((i, k) => (
          <li key={k} className="flex gap-2"><span className="w-6 shrink-0 font-bold">{i.qty}x</span><span className="flex-1">{i.name}{itemChoicesText(i) && <span className="block text-xs text-slate-500">{itemChoicesText(i)}</span>}</span></li>
        ))}
      </ul>
      {o.note && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"><b>Note:</b> {o.note}</p>}
      {(o.customerName || o.phone || o.address) && (
        <div className="mt-2 text-xs text-slate-500">
          {o.customerName && <p className="font-semibold text-slate-700">{o.customerName}</p>}
          {o.phone && <p>{o.phone}</p>}
          {o.address && <p>{o.address}</p>}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="font-display text-lg font-extrabold">{formatPrice(cur, o.total)}</span>
        <div className="flex items-center gap-1">
          {o.phone && <a href={waLink(o.phone, `Your order #${o.number} is ready. Thank you for ordering from ${rest.name}!`)} target="_blank" rel="noreferrer" aria-label="WhatsApp customer" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"><MessageCircle size={16} /> WhatsApp customer</a>}
          {Boolean(rest.waNumbers?.some((entry) => normalizePhone(entry.number || '').length >= 10) || rest.phone) && <button type="button" onClick={() => onResend(o)} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"><MessageCircle size={16} /> Resend to WhatsApp</button>}
          <button aria-label="Print kitchen ticket" onClick={() => onPrint(o)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Printer size={16} /></button>
        </div>
      </div>
      {next && (
        <div className="mt-2 flex gap-2">
          {o.status === 'new' && <button className="btn-danger btn-sm" onClick={() => onCancel(o)}><X size={14} /> Reject</button>}
          {o.status !== 'new' && <button className="btn-ghost btn-sm" onClick={() => onCancel(o)}>Cancel</button>}
          <button className="btn-primary btn-sm flex-1" onClick={() => onStatus(o, next[0])}>{(() => { const I = next[2]; return <I size={15} />; })()} {next[1]}</button>
        </div>
      )}
    </article>
  );
}

export default function Orders() {
  const { restaurant: r } = useAuth();
  const P = useRestaurantPlan(r);
  const toast = useToast();
  const [orders, setOrders] = useState(null);
  const [view, setView] = useState('board');
  const [col, setCol] = useState('new');
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('menuqr-sound') !== 'off'; } catch { return true; } });
  const [cancelFor, setCancelFor] = useState(null);
  const [reason, setReason] = useState('');
  const [kot, setKot] = useState(null);
  const [range, setRange] = useState('7');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const seen = useRef(null);
  useTick();

  useEffect(() => {
    if (!P.has('liveOrders')) return;
    const qy = query(collection(db, 'restaurants', r.id, 'orders'), orderBy('createdAt', 'desc'), limit(400));
    return onSnapshot(qy, (s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setOrders([]));
  }, [r.id, P.has('liveOrders')]); // eslint-disable-line react-hooks/exhaustive-deps

  // sound + toast when a new order arrives
  useEffect(() => {
    if (!orders) return;
    const ids = new Set(orders.filter((o) => o.status === 'new').map((o) => o.id));
    if (seen.current) {
      const fresh = [...ids].filter((id) => !seen.current.has(id));
      if (fresh.length) {
        if (sound) beep();
        toast(`New order${fresh.length > 1 ? 's' : ''}: ${orders.find((o) => o.id === fresh[0])?.number}`, 'info');
      }
    }
    seen.current = ids;
    const n = ids.size;
    document.title = n ? `(${n}) New orders` : `${r.name} | Orders`;
    return () => { document.title = r.name; };
  }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps

  const setStatusOf = async (o, st, extra = {}) => {
    try { await updateDoc(doc(db, 'restaurants', r.id, 'orders', o.id), { status: st, updatedAt: serverTimestamp(), ...extra }); }
    catch (e) { toast.error(friendlyError(e)); }
  };

  const toggleSound = (v) => { setSound(v); try { localStorage.setItem('menuqr-sound', v ? 'on' : 'off'); } catch { /* ignore */ } if (v) beep(); };
  const toggleAccepting = (v) => updateDoc(doc(db, 'restaurants', r.id), { acceptingOrders: v }).then(() => toast(v ? 'You are accepting orders' : 'Orders paused. Customers can still see the menu.')).catch((e) => toast.error(friendlyError(e)));

  const print = (o) => { setKot(o); setTimeout(() => window.print(), 150); };
  const resendToWhatsApp = (o) => {
    const tab = window.open('', '_blank');
    const receiver = (r.waNumbers || []).find((entry) => normalizePhone(entry.number || '').length >= 10) || { number: r.phone };
    const href = orderWhatsAppUrl(o, r, { ...(r.waMessage || {}), number: receiver.number, restaurantId: r.id, orderId: o.id });
    if (tab && href) tab.location.href = href;
    else if (href) window.open(href, '_blank', 'noopener,noreferrer');
  };

  const board = useMemo(() => {
    const live = (orders || []).filter((o) => ['new', 'preparing', 'ready'].includes(o.status));
    const by = (s) => live.filter((o) => o.status === s).sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
    return { new: by('new'), preparing: by('preparing'), ready: by('ready') };
  }, [orders]);

  const history = useMemo(() => {
    const since = range === 'all' ? 0 : Date.now() - Number(range) * 864e5;
    const term = q.trim().toLowerCase();
    return (orders || []).filter((o) => ['completed', 'cancelled'].includes(o.status) && (toDate(o.createdAt)?.getTime() || 0) >= since && (status === 'all' || o.status === status)
      && (!term || `${o.number} ${o.customerName || ''} ${o.phone || ''}`.toLowerCase().includes(term)));
  }, [orders, range, status, q]);

  if (!P.has('liveOrders'))
    return (
      <>
        <PageHeader title="Live orders" />
        <Empty icon={Lock} title="Online ordering is not in your plan" text="Let guests order from their phone and see every order appear here in real time with a sound alert, kitchen ticket printing and order history."
          action={<Link to="/app/billing" className="btn-primary">See plans</Link>} />
      </>
    );
  if (!orders) return <div className="grid place-items-center py-24"><Spinner className="text-brand" /></div>;

  const cols = [['new', 'New', 'bg-sky-500'], ['preparing', 'Preparing', 'bg-amber-500'], ['ready', 'Ready', 'bg-emerald-500']];
  const accepting = r.acceptingOrders !== false;
  const today = orders.filter((o) => o.status !== 'cancelled' && toDate(o.createdAt)?.toDateString() === new Date().toDateString());

  return (
    <>
      <PageHeader
        title="Live orders"
        subtitle={`${today.length} orders today, ${formatPrice(r.currency, today.reduce((s, o) => s + (o.total || 0), 0))} sales`}
        actions={
          <>
            <label className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold ring-1 ring-slate-200">
              <Store size={16} className={accepting ? 'text-emerald-600' : 'text-slate-400'} /> {accepting ? 'Accepting orders' : 'Orders paused'}
              <Toggle checked={accepting} onChange={toggleAccepting} label="Accepting orders" />
            </label>
            <button className="btn-ghost" onClick={() => toggleSound(!sound)} aria-pressed={sound}>{sound ? <Bell size={16} /> : <BellOff size={16} />} Sound {sound ? 'on' : 'off'}</button>
          </>
        }
      />

      <Tabs value={view} onChange={setView} tabs={[{ value: 'board', label: 'Board', count: board.new.length + board.preparing.length + board.ready.length }, { value: 'history', label: 'History' }]} />

      {view === 'board' ? (
        <>
          <div className="mt-4 lg:hidden">
            <Tabs value={col} onChange={setCol} tabs={cols.map(([k, l]) => ({ value: k, label: l, count: board[k].length }))} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {cols.map(([k, label, dot]) => (
              <section key={k} className={cn(col !== k && 'hidden lg:block')}>
                <h2 className="mb-3 hidden items-center gap-2 font-display text-base font-bold lg:flex"><span className={cn('h-2.5 w-2.5 rounded-full', dot)} />{label}<span className="text-slate-400">{board[k].length}</span></h2>
                <div className="space-y-3">
                  {board[k].length === 0 && <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-400">{k === 'new' ? 'Waiting for new orders...' : 'Nothing here'}</p>}
                  {board[k].map((o) => <OrderCard key={o.id} o={o} cur={r.currency} rest={r} prep={r.prepTime} onStatus={setStatusOf} onCancel={(x) => { setCancelFor(x); setReason(''); }} onPrint={print} onResend={resendToWhatsApp} />)}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-10" placeholder="Search number, name or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input w-auto" value={range} onChange={(e) => setRange(e.target.value)}><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option></select>
            <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">All results</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>
            <button className="btn-ghost" disabled={!history.length} onClick={() => downloadText(`${r.slug}-orders.csv`, ordersToCsv(history))}><Download size={16} /> Export CSV</button>
          </div>
          <div className="mt-4">
            {history.length === 0 ? <Empty icon={ShoppingBag} title="No orders found" text="Finished orders will be listed here." /> : (
              <div className="card divide-y divide-slate-100 overflow-hidden">
                {history.slice(0, 150).map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="font-semibold">#{o.number} <span className="font-normal text-slate-500">{ORDER_TYPES[o.type]}{o.table ? ` · T${o.table}` : ''}</span></p>
                      <p className="truncate text-xs text-slate-500">{(o.items || []).map((i) => `${i.qty}x ${i.name}${itemChoicesText(i) ? ` (${itemChoicesText(i)})` : ''}`).join(', ')}</p>
                    </div>
                    <p className="w-28 text-xs text-slate-500">{fmtDate(o.createdAt)}<br />{o.customerName}</p>
                    {o.rating ? <span className="flex items-center gap-1 text-sm font-semibold text-amber-600"><Star size={14} fill="currentColor" />{o.rating}</span> : <span className="w-8" />}
                    <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                    <span className="w-24 text-right font-bold">{formatPrice(r.currency, o.total)}</span>
                    {o.phone && <a href={waLink(o.phone, `Your order #${o.number} is ready. Thank you for ordering from ${r.name}!`)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"><MessageCircle size={15} /> WhatsApp customer</a>}
                    {(r.waNumbers?.some((entry) => normalizePhone(entry.number || '').length >= 10) || r.phone) && <button type="button" onClick={() => resendToWhatsApp(o)} className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"><MessageCircle size={15} /> Resend</button>}
                    <button aria-label="Print" onClick={() => print(o)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><Printer size={15} /></button>
                  </div>
                ))}
              </div>
            )}
            {history.length > 150 && <p className="mt-2 text-xs text-slate-500">Showing the latest 150. Export to CSV to get everything.</p>}
          </div>
        </>
      )}

      <Modal open={Boolean(cancelFor)} onClose={() => setCancelFor(null)} title={`Cancel order #${cancelFor?.number || ''}`}
        footer={<><button className="btn-ghost" onClick={() => setCancelFor(null)}>Keep order</button><button className="btn-danger" onClick={async () => { await setStatusOf(cancelFor, 'cancelled', { cancelReason: reason.trim() || 'Cancelled by the restaurant' }); setCancelFor(null); }}>Cancel order</button></>}>
        <Field label="Reason (the customer will see this)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sorry, this item just ran out" /></Field>
      </Modal>

      {kot && (
        <div className="print-area hidden print:block">
          <div style={{ width: '72mm', fontFamily: 'monospace', fontSize: 13, color: '#000' }}>
            <p style={{ textAlign: 'center', fontWeight: 700, fontSize: 16 }}>{r.name}</p>
            <p style={{ textAlign: 'center' }}>KITCHEN ORDER</p>
            <hr />
            <p style={{ fontSize: 20, fontWeight: 700 }}>#{kot.number}</p>
            <p>{ORDER_TYPES[kot.type]}{kot.table ? ` - TABLE ${kot.table}` : ''}</p>
            <p>{toDate(kot.createdAt)?.toLocaleString('en-GB')}</p>
            {kot.customerName && <p>{kot.customerName} {kot.phone}</p>}
            {kot.address && <p>{kot.address}</p>}
            <hr />
            {(kot.items || []).map((i, k) => <p key={k} style={{ fontSize: 15, fontWeight: 700 }}>{i.qty} x {i.name}{itemChoicesText(i) ? ` (${itemChoicesText(i)})` : ''}</p>)}
            {kot.note && (<><hr /><p>NOTE: {kot.note}</p></>)}
            <hr />
            <p style={{ textAlign: 'right', fontWeight: 700 }}>TOTAL {formatPrice(r.currency, kot.total)}</p>
          </div>
        </div>
      )}
    </>
  );
}
