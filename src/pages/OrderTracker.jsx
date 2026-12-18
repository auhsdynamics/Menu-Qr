import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc, increment, onSnapshot, updateDoc } from 'firebase/firestore';
import { Check, ChefHat, MessageCircle, PackageCheck, Receipt, Star, ThumbsUp, XCircle } from 'lucide-react';
import { db } from '../lib/firebase';
import { useRestaurantPlan } from '../context/useRestaurantPlan';
import { FullLoader, Spinner, useToast } from '../components/ui';
import { itemChoicesText, ORDER_TYPES } from '../lib/orders';
import { cn, formatPrice, friendlyError, timeAgo, toDate, waLink } from '../lib/utils';

const STEPS = [
  { key: 'new', icon: Receipt, label: () => 'Order received' },
  { key: 'preparing', icon: ChefHat, label: () => 'Being prepared' },
  { key: 'ready', icon: PackageCheck, label: (t) => (t === 'delivery' ? 'Out for delivery' : t === 'takeaway' ? 'Ready for pickup' : 'Ready to serve') },
  { key: 'completed', icon: ThumbsUp, label: () => 'Completed' },
];

export default function OrderTracker() {
  const { rid, oid } = useParams();
  const toast = useToast();
  const [order, setOrder] = useState(undefined);
  const [rest, setRest] = useState(null);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const un = onSnapshot(doc(db, 'restaurants', rid, 'orders', oid), (s) => setOrder(s.exists() ? { id: s.id, ...s.data() } : null), () => setOrder(null));
    getDoc(doc(db, 'restaurants', rid)).then((s) => s.exists() && setRest({ id: s.id, ...s.data() })).catch(() => {});
    return un;
  }, [rid, oid]);

  const P = useRestaurantPlan(rest);
  if (order === undefined) return <div className="mx-auto min-h-screen max-w-[480px] bg-[#f7f4ee] p-4"><div className="h-40 animate-pulse rounded-[18px] bg-white" /><div className="mt-4 h-56 animate-pulse rounded-[18px] bg-white" /></div>;
  if (order === null) return <div className="grid min-h-screen place-items-center bg-[#f7f4ee] p-6 text-center"><div><p className="text-2xl font-extrabold">Order not found</p><p className="mt-2 text-sm text-slate-500">The link may be wrong or the order was removed.</p></div></div>;

  const cur = order.currency || rest?.currency || 'Rs.';
  const cancelled = order.status === 'cancelled';
  const stepIdx = STEPS.findIndex((s) => s.key === order.status);
  const canReview = order.status === 'completed' && !order.rating && P.has('reviews');
  const eta = toDate(order.createdAt) ? new Date(toDate(order.createdAt).getTime() + (rest?.prepTime || 20) * 60000) : null;

  const submit = async () => {
    if (!rating) return toast.error('Tap a star to rate your order.');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', rid, 'orders', oid), { rating, ...(review.trim() ? { review: review.trim().slice(0, 400) } : {}) });
      updateDoc(doc(db, 'restaurants', rid), { ratingSum: increment(rating), ratingCount: increment(1) }).catch(() => {});
      toast('Thank you for your feedback!');
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto min-h-screen max-w-[480px] bg-[#f7f4ee] pb-8">
      <header className="bg-[#10201f] px-4 pb-8 pt-5 text-white">
        <div className="flex items-center justify-between"><Link to={rest ? `/${rest.slug}` : '/'} className="grid h-11 w-11 place-items-center rounded-[14px] bg-white/10" aria-label="Back to menu"><span aria-hidden="true">←</span></Link><p className="text-sm font-bold">{rest?.name}</p><span className="h-11 w-11" /></div>
        <h1 className="mt-5 text-center text-3xl font-extrabold">Order #{order.number}</h1>
        <p className="mt-1 text-center text-xs text-white/60">{ORDER_TYPES[order.type]}{order.table ? ` · Table ${order.table}` : ''} · placed {timeAgo(order.createdAt)}</p>
      </header>

      <main className="-mt-4 space-y-4 px-3">
        <section className="rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]">
          {cancelled ? <div className="py-4 text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-red-50 text-red-600"><XCircle size={32} /></span><p className="mt-3 text-lg font-extrabold">Order cancelled</p><p className="mt-1 text-sm text-slate-500">{order.cancelReason || 'The restaurant could not take this order.'}</p></div> : (
            <ol className="space-y-4">{STEPS.map((s, i) => { const done = i < stepIdx || order.status === 'completed'; const now = i === stepIdx && order.status !== 'completed'; const I = s.icon; return (
              <li key={s.key} className="flex items-center gap-3"><span className={cn('grid h-11 w-11 place-items-center rounded-full', done || now ? 'bg-[#e4572e] text-white' : 'bg-[#f1eee7] text-slate-400')}>{done ? <Check size={18} /> : <I size={18} />}</span><div><p className={cn('text-sm font-bold', !done && !now && 'text-slate-400')}>{s.label(order.type)}</p>{now && s.key !== 'completed' && <p className="mt-0.5 text-xs text-slate-500">{s.key === 'new' ? 'Waiting for the restaurant to accept' : s.key === 'preparing' && eta ? `Expected around ${eta.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Please collect it now'}</p>}</div></li>
            ); })}</ol>
          )}
        </section>

        <section className="rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><h2 className="text-sm font-extrabold">Your order</h2><ul className="mt-3 divide-y divide-[#ece7dd]">{(order.items || []).map((i, k) => <li key={k} className="flex justify-between gap-3 py-3 text-sm"><span>{i.qty} × {i.name}{itemChoicesText(i) && <span className="block text-xs text-[#6b7a78]">{itemChoicesText(i)}</span>}</span><span className="font-bold">{formatPrice(cur, i.qty * (i.unitPrice ?? i.price))}</span></li>)}</ul><dl className="mt-2 space-y-2 border-t border-[#ece7dd] pt-3 text-sm"><div className="flex justify-between"><dt className="text-[#6b7a78]">Subtotal</dt><dd>{formatPrice(cur, order.subtotal || 0)}</dd></div>{order.discount > 0 && <div className="flex justify-between text-[#0a9d5c]"><dt>Discount</dt><dd>- {formatPrice(cur, order.discount)}</dd></div>}{order.service > 0 && <div className="flex justify-between"><dt className="text-[#6b7a78]">Service</dt><dd>{formatPrice(cur, order.service)}</dd></div>}{order.tax > 0 && <div className="flex justify-between"><dt className="text-[#6b7a78]">Tax</dt><dd>{formatPrice(cur, order.tax)}</dd></div>}{order.deliveryFee > 0 && <div className="flex justify-between"><dt className="text-[#6b7a78]">Delivery</dt><dd>{formatPrice(cur, order.deliveryFee)}</dd></div>}<div className="flex justify-between border-t border-[#ece7dd] pt-3 text-base font-extrabold"><dt>Total</dt><dd>{formatPrice(cur, order.total)}</dd></div></dl>{order.type === 'delivery' && order.address && <p className="mt-3 rounded-[14px] bg-[#f7f4ee] p-3 text-xs text-[#6b7a78]">Delivering to: {order.address}</p>}</section>

        {order.rating ? <section className="rounded-[18px] bg-white p-5 text-center ring-1 ring-[#ece7dd]"><p className="flex justify-center gap-1 text-[#e4572e]">{Array.from({ length: order.rating }, (_, i) => <Star key={i} size={22} fill="currentColor" />)}</p><p className="mt-2 text-sm font-bold">Thanks for rating your order!</p></section> : canReview && <section className="rounded-[18px] bg-white p-4 ring-1 ring-[#ece7dd]"><h2 className="font-extrabold">How was your order?</h2><div className="mt-3 flex gap-1">{[1,2,3,4,5].map((n) => <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} stars`} className={n <= rating ? 'text-[#e4572e]' : 'text-slate-300'}><Star size={32} fill="currentColor" /></button>)}</div><textarea className="mt-3 w-full resize-none rounded-[14px] border-0 bg-[#f7f4ee] p-3 text-sm outline-none focus:ring-2 focus:ring-[#e4572e]" rows={2} maxLength={400} placeholder="Tell us more (optional)" value={review} onChange={(e) => setReview(e.target.value)} /><button type="button" className="mt-3 h-12 w-full rounded-[14px] bg-[#e4572e] text-sm font-extrabold text-white" disabled={busy} onClick={submit}>{busy ? <Spinner /> : 'Send feedback'}</button></section>}

        <div className="flex gap-2 pt-1">{rest && <Link to={`/${rest.slug}`} className="h-12 flex-1 rounded-[14px] bg-white text-center text-sm font-bold leading-[48px] ring-1 ring-[#ece7dd]">Back to menu</Link>}{rest?.phone && <a href={waLink(rest.phone, `Hello, about my order #${order.number}`)} target="_blank" rel="noreferrer" className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#25d366] text-sm font-bold text-white"><MessageCircle size={16} /> WhatsApp</a>}</div>
      </main>
    </div>
  );
}
