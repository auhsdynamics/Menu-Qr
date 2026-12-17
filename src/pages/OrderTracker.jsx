import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc, increment, onSnapshot, updateDoc } from 'firebase/firestore';
import { Check, ChefHat, MessageCircle, PackageCheck, Receipt, Star, ThumbsUp, XCircle } from 'lucide-react';
import { db } from '../lib/firebase';
import { useRestaurantPlan } from '../context/useRestaurantPlan';
import { FullLoader, Spinner, useToast } from '../components/ui';
import { ORDER_TYPES } from '../lib/orders';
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
  const [order, setOrder] = useState(undefined); // undefined = loading, null = missing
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
  if (order === undefined) return <FullLoader />;
  if (order === null)
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6 text-center"><div><p className="font-display text-2xl font-extrabold">Order not found</p><p className="mt-2 text-sm text-slate-500">The link may be wrong or the order was removed.</p></div></div>
    );

  const cur = order.currency || rest?.currency || 'Rs.';
  const cancelled = order.status === 'cancelled';
  const stepIdx = STEPS.findIndex((s) => s.key === order.status);
  const canReview = order.status === 'completed' && !order.rating && P.has('reviews');

  const submit = async () => {
    if (!rating) return toast.error('Tap a star to rate your order.');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', rid, 'orders', oid), { rating, ...(review.trim() ? { review: review.trim().slice(0, 400) } : {}) });
      // keep the restaurant's running average for the marketplace (best effort)
      updateDoc(doc(db, 'restaurants', rid), { ratingSum: increment(rating), ratingCount: increment(1) }).catch(() => {});
      toast('Thank you for your feedback!');
    }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  const eta = toDate(order.createdAt) ? new Date(toDate(order.createdAt).getTime() + (rest?.prepTime || 20) * 60000) : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-ink to-[#143b38] px-4 py-8">
      <div className="mx-auto max-w-md">
        <p className="text-center text-sm font-semibold text-white/60">{rest?.name}</p>
        <h1 className="mt-1 text-center font-display text-3xl font-extrabold text-white">Order #{order.number}</h1>
        <p className="mt-1 text-center text-sm text-white/60">{ORDER_TYPES[order.type]}{order.table ? `, table ${order.table}` : ''} · placed {timeAgo(order.createdAt)}</p>

        <div className="mt-6 rounded-3xl bg-white p-6 shadow-[0_8px_0_0_rgba(0,0,0,.25),0_30px_60px_-20px_rgba(0,0,0,.6)]">
          {cancelled ? (
            <div className="text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-red-50 text-red-600"><XCircle size={34} /></span>
              <p className="mt-3 font-display text-xl font-extrabold">Order cancelled</p>
              <p className="mt-1 text-sm text-slate-600">{order.cancelReason || 'The restaurant could not take this order.'}</p>
            </div>
          ) : (
            <>
              <ol className="relative space-y-5">
                <span className="absolute left-[19px] top-3 h-[calc(100%-24px)] w-0.5 bg-slate-100" aria-hidden="true" />
                <span className="absolute left-[19px] top-3 w-0.5 bg-brand transition-all duration-700" style={{ height: `${(Math.max(0, stepIdx) / (STEPS.length - 1)) * 100 * 0.88}%` }} aria-hidden="true" />
                {STEPS.map((s, i) => {
                  const done = i < stepIdx || order.status === 'completed';
                  const now = i === stepIdx && order.status !== 'completed';
                  const I = s.icon;
                  return (
                    <li key={s.key} className="relative flex items-center gap-4">
                      <span className={cn('relative z-10 grid h-10 w-10 place-items-center rounded-full transition', done ? 'bg-brand text-white' : now ? 'bg-brand text-white ring-8 ring-brand/15' : 'bg-slate-100 text-slate-400')}>{done ? <Check size={18} /> : <I size={18} />}</span>
                      <div>
                        <p className={cn('font-semibold', !done && !now && 'text-slate-400')}>{s.label(order.type)}</p>
                        {now && s.key !== 'completed' && <p className="text-xs text-slate-500">{s.key === 'new' ? 'Waiting for the restaurant to accept' : s.key === 'preparing' && eta ? `Expected around ${eta.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Please collect it now'}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500"><Spinner className="text-brand" /> This page updates by itself. Keep it open.</p>
            </>
          )}
        </div>

        <div className="mt-4 rounded-3xl bg-white p-6">
          <h2 className="font-display text-lg font-bold">Your order</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {(order.items || []).map((i, k) => <li key={k} className="flex justify-between gap-3 py-2"><span>{i.qty} x {i.name}{i.variant && <span className="text-slate-500"> ({i.variant})</span>}</span><span className="font-semibold">{formatPrice(cur, i.qty * i.price)}</span></li>)}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
            {order.discount > 0 && <div className="flex justify-between text-emerald-600"><dt>Discount {order.couponCode && `(${order.couponCode})`}</dt><dd>- {formatPrice(cur, order.discount)}</dd></div>}
            {order.service > 0 && <div className="flex justify-between"><dt className="text-slate-500">Service charge</dt><dd>{formatPrice(cur, order.service)}</dd></div>}
            {order.tax > 0 && <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{formatPrice(cur, order.tax)}</dd></div>}
            {order.deliveryFee > 0 && <div className="flex justify-between"><dt className="text-slate-500">Delivery</dt><dd>{formatPrice(cur, order.deliveryFee)}</dd></div>}
            <div className="flex justify-between pt-1 text-base font-extrabold"><dt>Total</dt><dd className="font-display text-xl">{formatPrice(cur, order.total)}</dd></div>
          </dl>
          {order.type === 'delivery' && order.address && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Delivering to: {order.address}</p>}
          <p className="mt-3 text-xs text-slate-500">Pay at the restaurant or to the rider when you receive your order.</p>
        </div>

        {order.rating ? (
          <div className="mt-4 rounded-3xl bg-white p-6 text-center">
            <p className="flex justify-center gap-1 text-amber-500">{Array.from({ length: order.rating }, (_, i) => <Star key={i} size={22} fill="currentColor" />)}</p>
            <p className="mt-2 text-sm font-semibold">Thanks for rating your order!</p>
          </div>
        ) : canReview && (
          <div className="mt-4 rounded-3xl bg-white p-6">
            <h2 className="font-display text-lg font-bold">How was your order?</h2>
            <div className="mt-3 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={cn('transition active:scale-90', n <= rating ? 'text-amber-500' : 'text-slate-300')}><Star size={34} fill="currentColor" /></button>
              ))}
            </div>
            <textarea className="input mt-3" rows={2} maxLength={400} placeholder="Tell us more (optional)" value={review} onChange={(e) => setReview(e.target.value)} />
            <button className="btn-primary mt-3 w-full" disabled={busy} onClick={submit}>{busy && <Spinner />} Send feedback</button>
          </div>
        )}

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {rest && <Link to={`/${rest.slug}`} className="btn border border-white/25 text-white hover:bg-white/10">Back to menu</Link>}
          {rest?.phone && <a href={waLink(rest.phone, `Hello, about my order #${order.number}`)} target="_blank" rel="noreferrer" className="btn bg-[#25d366] text-white"><MessageCircle size={16} /> WhatsApp the restaurant</a>}
        </div>
      </div>
    </div>
  );
}
