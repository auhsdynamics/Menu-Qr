import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { AlertTriangle, BarChart3, CreditCard, ExternalLink, Globe2, LayoutDashboard, LogOut, Megaphone, QrCode, Settings as Cog, ShoppingBag, Tag, UtensilsCrossed, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Badge, Brand, FullLoader } from '../../components/ui';
import MobileNav from '../../components/MobileNav';
import { cn, menuUrl } from '../../lib/utils';

export default function AppLayout() {
  const { restaurant, logout, profile } = useAuth();
  const { settings } = usePlatform();
  const loc = useLocation();
  const P = useRestaurantPlan(restaurant);
  const menuLink = restaurant?.slug ? menuUrl(restaurant.slug, settings) : '';
  const [newOrders, setNewOrders] = useState(0);
  const [hideNotice, setHideNotice] = useState(() => { try { return sessionStorage.getItem('menuqr-notice') === settings.broadcast; } catch { return false; } });

  const live = Boolean(restaurant) && P.has('liveOrders');
  useEffect(() => {
    if (!live) { setNewOrders(0); return; }
    const qy = query(collection(db, 'restaurants', restaurant.id, 'orders'), orderBy('createdAt', 'desc'), limit(60));
    return onSnapshot(qy, (s) => setNewOrders(s.docs.filter((d) => d.data().status === 'new').length), () => {});
  }, [live, restaurant?.id]);

  if (!restaurant) return <FullLoader label="Setting up your restaurant..." />;
  if (!P.usable && loc.pathname !== '/app/billing') return <Navigate to="/app/billing" replace />;

  const { status, daysLeft } = P.access;
  let banner = null;
  if (status === 'suspended') banner = { tone: 'red', text: 'Your account is suspended. Please contact support to get it reactivated.' };
  else if (status === 'expired') banner = { tone: 'red', text: 'Your subscription has ended and your public menu is hidden. Choose a plan to switch it back on.', cta: true };
  else if (status === 'trial') banner = { tone: 'amber', text: `Free trial: ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left.`, cta: true };
  else if (status === 'active' && daysLeft <= 5) banner = { tone: 'amber', text: `Your plan ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}. Renew to keep your menu online.`, cta: true };

  const nav = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/orders', label: 'Orders', icon: ShoppingBag, badge: newOrders },
    { to: '/app/menu', label: 'Menu', icon: UtensilsCrossed },
    { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
    ...(settings.marketplaceEnabled !== false ? [{ to: '/app/marketplace', label: 'Marketplace', icon: Globe2 }] : []),
    { to: '/app/coupons', label: 'Coupons', icon: Tag },
    { to: '/app/qr', label: 'QR codes', icon: QrCode },
    { to: '/app/settings', label: 'Settings', icon: Cog },
    { to: '/app/billing', label: 'Billing', icon: CreditCard },
  ];

  const dismissNotice = () => { setHideNotice(true); try { sessionStorage.setItem('menuqr-notice', settings.broadcast); } catch { /* ignore */ } };

  return (
    <div className="min-h-screen bg-paper lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-white/5 bg-gradient-to-b from-[#12302e] to-[#0a1c1b] p-4 text-white shadow-[8px_0_30px_-12px_rgba(0,0,0,.5)] lg:flex">
        <Link to="/app" className="px-2 py-3"><Brand name={settings.appName} light /></Link>
        <div className="mt-4 rounded-2xl bg-white/[.07] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,.1)]">
          <p className="truncate font-display font-bold">{restaurant.name}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <Badge tone="brand">{P.plan.name}</Badge>
            {status === 'trial' && <span className="text-xs text-white/50">Trial</span>}
          </div>
        </div>
        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto">
          {nav.map(({ to, label, icon: I, end, badge }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-brand text-white shadow-[0_4px_0_0_rgba(0,0,0,.28),0_10px_20px_-8px_rgb(var(--brand)/.6)]' : 'text-white/65 hover:bg-white/10 hover:text-white')}>
              <I size={18} /> <span className="flex-1">{label}</span>
              {badge > 0 && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand">{badge}</span>}
            </NavLink>
          ))}
        </nav>
        <a href={menuLink} target="_blank" rel="noreferrer" className="mb-2 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-white/70 hover:bg-white/10"><ExternalLink size={17} /> View my menu</a>
        <button onClick={logout} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-white/50 hover:bg-white/10 hover:text-white"><LogOut size={17} /> Log out</button>
        <p className="mt-2 truncate px-3 text-xs text-white/30">{profile?.email}</p>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand name={settings.appName} size={28} />
        <div className="flex items-center gap-2">
          <Badge tone="brand">{P.plan.name}</Badge>
          <a href={menuLink} target="_blank" rel="noreferrer" aria-label="View my menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><ExternalLink size={18} /></a>
          <button onClick={logout} aria-label="Log out" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><LogOut size={18} /></button>
        </div>
      </header>

      {settings.broadcastOn && settings.broadcast && !hideNotice && (
        <div className="flex items-center justify-center gap-3 bg-ink px-4 py-2.5 text-center text-sm font-medium text-white">
          <Megaphone size={15} className="shrink-0 text-brand" /><span>{settings.broadcast}</span>
          <button onClick={dismissNotice} aria-label="Dismiss" className="rounded p-0.5 text-white/60 hover:text-white"><X size={15} /></button>
        </div>
      )}
      {banner && (
        <div className={cn('flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-center text-sm font-medium', banner.tone === 'red' ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-900')}>
          <AlertTriangle size={16} className="shrink-0" />
          <span>{banner.text}</span>
          {banner.cta && <Link to="/app/billing" className="font-bold underline underline-offset-2">Choose a plan</Link>}
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-6 pb-28 sm:px-6 lg:py-8 lg:pb-10"><Outlet /></main>

      <MobileNav items={nav} extra={<><a href={menuLink} target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink size={16} /> View my menu</a><button onClick={logout} className="btn-ghost"><LogOut size={16} /> Log out</button></>} />
    </div>
  );
}
