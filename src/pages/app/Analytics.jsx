import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BarChart3, Lock, Receipt, ShoppingBag, Star, TrendingUp, XCircle } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Empty, PageHeader, Spinner, StatCard, Tabs } from '../../components/ui';
import { BarChart, Donut, HBar, HourStrip, compact } from '../../components/Charts';
import Tilt from '../../components/Tilt';
import { itemChoicesText, ORDER_TYPES } from '../../lib/orders';
import { formatPrice, timeAgo, toDate } from '../../lib/utils';

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export default function Analytics() {
  const { restaurant: r } = useAuth();
  const P = useRestaurantPlan(r);
  const [orders, setOrders] = useState(null);
  const [days, setDays] = useState('14');
  const cur = r.currency || 'Rs.';

  useEffect(() => {
    if (!P.has('analytics')) return;
    const qy = query(collection(db, 'restaurants', r.id, 'orders'), orderBy('createdAt', 'desc'), limit(1500));
    return onSnapshot(qy, (s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setOrders([]));
  }, [r.id, P.has('analytics')]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = useMemo(() => {
    if (!orders) return null;
    const n = Number(days);
    const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (n - 1));
    const inRange = orders.filter((o) => (toDate(o.createdAt) || 0) >= since);
    const valid = inRange.filter((o) => o.status !== 'cancelled');
    const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
    const cancelled = inRange.length - valid.length;

    const daily = Array.from({ length: n }, (_, i) => { const d = new Date(since); d.setDate(since.getDate() + i); return { d, key: dayKey(d), value: 0, orders: 0 }; });
    const idx = Object.fromEntries(daily.map((x, i) => [x.key, i]));
    const hours = Array(24).fill(0);
    const types = { dinein: 0, takeaway: 0, delivery: 0 };
    const items = {};
    valid.forEach((o) => {
      const d = toDate(o.createdAt);
      const i = idx[dayKey(d)];
      if (i !== undefined) { daily[i].value += o.total || 0; daily[i].orders += 1; }
      hours[d.getHours()] += 1;
      types[o.type] = (types[o.type] || 0) + 1;
      (o.items || []).forEach((it) => { const choices = itemChoicesText(it); const k = choices ? `${it.name} (${choices})` : it.name; items[k] = items[k] || { qty: 0, sales: 0 }; items[k].qty += it.qty; items[k].sales += it.qty * (it.unitPrice ?? it.price); });
    });
    const top = Object.entries(items).map(([label, v]) => ({ label, value: v.qty, sub: formatPrice(cur, v.sales) })).sort((a, b) => b.value - a.value).slice(0, 8);
    const rated = inRange.filter((o) => o.rating);
    const avgRating = rated.length ? rated.reduce((s, o) => s + o.rating, 0) / rated.length : 0;
    const customers = {};
    valid.forEach((o) => { if (o.phone) customers[o.phone] = (customers[o.phone] || 0) + 1; });
    const repeat = Object.values(customers).filter((c) => c > 1).length;
    return {
      revenue, count: valid.length, avg: valid.length ? revenue / valid.length : 0, cancelled, cancelRate: inRange.length ? (cancelled / inRange.length) * 100 : 0,
      daily, hours, types, top, rated, avgRating, reviews: inRange.filter((o) => o.review).slice(0, 6), repeat, customers: Object.keys(customers).length,
      discounts: valid.reduce((s, o) => s + (o.discount || 0), 0),
    };
  }, [orders, days]);

  if (!P.has('analytics'))
    return (
      <>
        <PageHeader title="Analytics" />
        <Empty icon={Lock} title="Sales analytics is not in your plan" text="See daily sales, your busiest hours, best-selling dishes, order types and customer ratings. Available on higher plans."
          action={<Link to="/app/billing" className="btn-primary">See plans</Link>} />
      </>
    );
  if (!m) return <div className="grid place-items-center py-24"><Spinner className="text-brand" /></div>;

  const n = Number(days);
  const conv = r.views ? ((r.orderCount || 0) / r.views) * 100 : 0;

  return (
    <>
      <PageHeader title="Analytics" subtitle="How your restaurant is doing." actions={<Tabs value={days} onChange={setDays} tabs={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />} />

      {m.count === 0 ? (
        <Empty icon={BarChart3} title="No orders in this period" text="Once guests start ordering from your menu, your numbers will appear here." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              <StatCard key="1" icon={Receipt} label="Sales" value={formatPrice(cur, m.revenue)} sub={m.discounts ? `${formatPrice(cur, m.discounts)} given as discounts` : `Last ${n} days`} tone="green" />,
              <StatCard key="2" icon={ShoppingBag} label="Orders" value={m.count.toLocaleString()} sub={`${(m.count / n).toFixed(1)} per day`} tone="blue" />,
              <StatCard key="3" icon={TrendingUp} label="Average order" value={formatPrice(cur, Math.round(m.avg))} sub={m.repeat ? `${m.repeat} returning customers` : ''} />,
              m.rated.length
                ? <StatCard key="4" icon={Star} label="Customer rating" value={`${m.avgRating.toFixed(1)} / 5`} sub={`${m.rated.length} ratings`} tone="amber" />
                : <StatCard key="4" icon={XCircle} label="Cancelled" value={`${m.cancelRate.toFixed(0)}%`} sub={`${m.cancelled} orders`} tone="red" />,
            ].map((c) => <Tilt key={c.key} max={5} className="rounded-xl">{c}</Tilt>)}
          </div>

          <div className="card mt-4 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold">Sales per day</h2>
              <p className="text-xs text-slate-500">Cancelled orders are not counted</p>
            </div>
            <div className="mt-5">
              <BarChart
                data={m.daily.map((x) => ({ label: x.d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: x.value, sub: `${x.orders} orders` }))}
                format={(v) => formatPrice(cur, v)} labelEvery={n <= 14 ? 1 : n <= 30 ? 3 : 10} height={210} ariaLabel="Sales per day"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Busiest hours</h2>
              <p className="mb-4 text-sm text-slate-500">Darker means more orders. Use it to plan your staff.</p>
              <HourStrip values={m.hours} />
            </div>
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Order types</h2>
              <p className="mb-4 text-sm text-slate-500">How guests are ordering.</p>
              <Donut data={Object.entries(m.types).filter(([, v]) => v > 0).map(([k, v]) => ({ label: ORDER_TYPES[k], value: v }))} centerValue={m.count} centerLabel="orders" />
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Best sellers</h2>
              <p className="mb-4 text-sm text-slate-500">Most ordered dishes, with the sales they brought.</p>
              <HBar data={m.top} format={(v) => `${compact(v)} sold`} />
            </div>
            <div className="card p-5">
              <h2 className="font-display text-lg font-bold">Guests and reviews</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs font-semibold text-slate-500">Menu scans (all time)</dt><dd className="font-display text-xl font-extrabold">{(r.views || 0).toLocaleString()}</dd></div>
                <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs font-semibold text-slate-500">Scans that became orders</dt><dd className="font-display text-xl font-extrabold">{conv.toFixed(1)}%</dd></div>
              </dl>
              <ul className="mt-4 space-y-3">
                {m.reviews.length === 0 && <li className="text-sm text-slate-500">No written reviews in this period yet.</li>}
                {m.reviews.map((o) => (
                  <li key={o.id} className="rounded-xl border border-slate-100 p-3">
                    <p className="flex items-center gap-1 text-amber-500">{Array.from({ length: o.rating }, (_, i) => <Star key={i} size={13} fill="currentColor" />)}<span className="ml-2 text-xs text-slate-500">{o.customerName || 'Guest'}, {timeAgo(o.createdAt)}</span></p>
                    <p className="mt-1 text-sm">{o.review}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </>
  );
}
