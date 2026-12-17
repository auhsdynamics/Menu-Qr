import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Clock, Hourglass, MessageCircle, ShoppingBag, Store, TrendingUp, UserCheck, UserPlus, Wallet } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { Badge, FullLoader, PageHeader, StatCard } from '../../components/ui';
import Tilt from '../../components/Tilt';
import { accessInfo, fmtDate, formatPrice, timeAgo, toDate, waLink } from '../../lib/utils';
import { byNewest, useCollection } from './data';

export default function Dashboard() {
  const { settings, getPlan } = usePlatform();
  const rests = useCollection('restaurants');
  const pays = useCollection('payments');

  const d = useMemo(() => {
    if (!rests || !pays) return null;
    const st = { active: 0, trial: 0, expired: 0, suspended: 0, pending: 0, rejected: 0 };
    const planCount = {};
    const reminders = [];
    rests.forEach((r) => {
      const a = accessInfo(r, settings);
      st[a.status] = (st[a.status] || 0) + 1;
      if (a.status === 'active') planCount[r.planId] = (planCount[r.planId] || 0) + 1;
      if ((a.status === 'active' && a.daysLeft <= 7) || (a.status === 'trial' && a.daysLeft <= 3) || (a.status === 'expired' && a.daysLeft >= -14))
        reminders.push({ r, a });
    });
    const approved = pays.filter((p) => p.status === 'approved');
    const revenue = approved.reduce((s, p) => s + Number(p.amount || 0), 0);
    const months = Array.from({ length: 6 }, (_, i) => {
      const dt = new Date(); dt.setDate(1); dt.setMonth(dt.getMonth() - (5 - i));
      return { key: `${dt.getFullYear()}-${dt.getMonth()}`, label: dt.toLocaleString('en', { month: 'short' }), total: 0 };
    });
    approved.forEach((p) => {
      const dt = toDate(p.reviewedAt || p.createdAt);
      const m = dt && months.find((x) => x.key === `${dt.getFullYear()}-${dt.getMonth()}`);
      if (m) m.total += Number(p.amount || 0);
    });
    const mrr = rests.reduce((s, r) => (accessInfo(r, settings).status === 'active' ? s + Number(getPlan(r.planId)?.priceMonthly || 0) : s), 0);
    return {
      st, planCount, revenue, months, mrr, reminders: reminders.sort((a, b) => a.a.daysLeft - b.a.daysLeft),
      orders: rests.reduce((s, r) => s + (r.orderCount || 0), 0),
      pending: pays.filter((p) => p.status === 'pending'),
      latest: [...rests].filter((r) => r.approval !== 'pending' && r.approval !== 'rejected').sort(byNewest).slice(0, 6),
      latestPays: [...pays].sort(byNewest).slice(0, 6),
    };
  }, [rests, pays, settings, getPlan]);

  if (!d) return <FullLoader />;
  const max = Math.max(1, ...d.months.map((m) => m.total));
  const total = rests.filter((r) => r.approval !== 'pending' && r.approval !== 'rejected').length;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Everything happening across your platform." />

      <div className="space-y-3">
        {d.st.pending > 0 && (
          <Link to="/admin/requests" className="flex items-center justify-between rounded-xl bg-ink px-5 py-3.5 text-white shadow-[0_5px_0_0_rgba(0,0,0,.25)]">
            <span className="flex items-center gap-2.5 font-semibold"><UserPlus size={18} className="text-brand" /> {d.st.pending} new restaurant{d.st.pending > 1 ? 's are' : ' is'} waiting for approval</span>
            <span className="text-sm font-bold underline underline-offset-2">Review</span>
          </Link>
        )}
        {d.pending.length > 0 && (
          <Link to="/admin/payments" className="flex items-center justify-between rounded-xl bg-brand px-5 py-3.5 text-white shadow-[0_5px_0_0_rgba(0,0,0,.2)]">
            <span className="flex items-center gap-2.5 font-semibold"><Clock size={18} /> {d.pending.length} payment{d.pending.length > 1 ? 's' : ''} waiting for your approval</span>
            <span className="text-sm font-bold underline underline-offset-2">Review</span>
          </Link>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          <StatCard key="a" icon={Store} label="Restaurants" value={total} />,
          <StatCard key="b" icon={UserCheck} label="Paying" value={d.st.active} tone="green" />,
          <StatCard key="c" icon={Hourglass} label="On trial" value={d.st.trial} tone="amber" />,
          <StatCard key="d" icon={Clock} label="Expired" value={d.st.expired + d.st.suspended} tone="red" />,
          <StatCard key="e" icon={TrendingUp} label="Monthly value" value={formatPrice(settings.currency, d.mrr)} sub="From active plans" tone="blue" />,
          <StatCard key="f" icon={Wallet} label="Total revenue" value={formatPrice(settings.currency, d.revenue)} tone="green" />,
          <StatCard key="g" icon={ShoppingBag} label="Orders placed" value={d.orders.toLocaleString()} sub="Through all menus" tone="blue" />,
          <StatCard key="h" icon={UserPlus} label="Waiting to join" value={d.st.pending} tone="amber" />,
        ].map((c) => <Tilt key={c.key} max={5} className="rounded-xl">{c}</Tilt>)}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-5">
          <h2 className="font-display text-lg font-bold">Revenue, last 6 months</h2>
          <div className="mt-5 flex h-48 items-end gap-3">
            {d.months.map((m) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-2" title={`${m.label}: ${formatPrice(settings.currency, m.total)}`}>
                <span className="text-[11px] font-semibold text-slate-500">{m.total ? m.total.toLocaleString() : ''}</span>
                <div className="w-full rounded-t-lg bg-gradient-to-b from-brand2 to-brand shadow-[inset_0_1px_0_rgba(255,255,255,.35)]" style={{ height: `${Math.max(m.total ? 6 : 2, (m.total / max) * 140)}px`, opacity: m.total ? 1 : 0.2 }} />
                <span className="text-xs font-semibold text-slate-500">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-display text-lg font-bold">Paying customers by plan</h2>
          <div className="mt-4 space-y-3">
            {Object.keys(d.planCount).length === 0 && <p className="text-sm text-slate-500">No paying customers yet.</p>}
            {Object.entries(d.planCount).map(([id, n]) => (
              <div key={id}>
                <div className="flex justify-between text-sm"><span className="font-semibold">{getPlan(id)?.name || id}</span><span className="text-slate-500">{n}</span></div>
                <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-ink" style={{ width: `${(n / Math.max(1, d.st.active)) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {d.reminders.length > 0 && (
        <div className="card mt-4 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><BellRing size={18} className="text-brand" /> Renewal reminders</h2>
          <p className="text-sm text-slate-500">Plans ending within 7 days, trials ending within 3 days and recently expired accounts. Tap to send a ready message on WhatsApp.</p>
          <ul className="mt-3 divide-y divide-slate-100">
            {d.reminders.slice(0, 8).map(({ r, a }) => {
              const label = a.status === 'expired' ? `Ended ${Math.abs(a.daysLeft)} day${Math.abs(a.daysLeft) === 1 ? '' : 's'} ago` : `${a.status === 'trial' ? 'Trial' : 'Plan'} ends in ${Math.max(0, a.daysLeft)} day${a.daysLeft === 1 ? '' : 's'}`;
              const msg = a.status === 'expired'
                ? `Hello ${r.name}, your ${settings.appName} plan has ended and your menu is hidden. Renew from your Billing page to switch it back on.`
                : `Hello ${r.name}, your ${settings.appName} ${a.status === 'trial' ? 'free trial' : 'plan'} ends on ${fmtDate(a.expiresAt)}. Renew from your Billing page to keep your menu online.`;
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-500">{getPlan(r.planId)?.name} · {label}</p></div>
                  <div className="flex items-center gap-2">
                    <Badge tone={a.status === 'expired' ? 'red' : 'amber'}>{a.status === 'expired' ? 'Expired' : 'Ending soon'}</Badge>
                    {r.phone && <a className="btn-ghost btn-sm" target="_blank" rel="noreferrer" href={waLink(r.phone, msg)}><MessageCircle size={14} /> Remind</a>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">New restaurants</h2><Link to="/admin/restaurants" className="text-sm font-semibold text-brand">View all</Link></div>
          <ul className="mt-3 divide-y divide-slate-100">
            {d.latest.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5">
                <div><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-500">/{r.slug} · {timeAgo(r.createdAt)}</p></div>
                <Badge tone="gray">{getPlan(r.planId)?.name}</Badge>
              </li>
            ))}
            {!d.latest.length && <p className="py-4 text-sm text-slate-500">No restaurants yet.</p>}
          </ul>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Recent payments</h2><Link to="/admin/payments" className="text-sm font-semibold text-brand">View all</Link></div>
          <ul className="mt-3 divide-y divide-slate-100">
            {d.latestPays.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <div><p className="font-semibold">{p.restaurantName}</p><p className="text-xs text-slate-500">{p.planName} · {fmtDate(p.createdAt)}</p></div>
                <div className="flex items-center gap-2"><span className="text-sm font-bold">{formatPrice(settings.currency, p.amount)}</span><Badge tone={{ pending: 'amber', approved: 'green', rejected: 'red' }[p.status]}>{p.status}</Badge></div>
              </li>
            ))}
            {!d.latestPays.length && <p className="py-4 text-sm text-slate-500">No payments yet.</p>}
          </ul>
        </div>
      </div>
    </>
  );
}
