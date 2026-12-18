import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { usePlatform } from './context/PlatformContext';
import { isConfigured } from './lib/firebase';
import { FullLoader } from './components/ui';
import SetupNeeded from './pages/SetupNeeded';
import { Login, Signup } from './pages/AuthPages';

const Explore = lazy(() => import('./pages/Explore'));
const Landing = lazy(() => import('./pages/Landing'));
const Marketplace = lazy(() => import('./pages/app/Marketplace'));
const PublicMenu = lazy(() => import('./pages/PublicMenuComplete'));
const AppLayout = lazy(() => import('./pages/app/AppLayout'));
const Overview = lazy(() => import('./pages/app/Overview'));
const Orders = lazy(() => import('./pages/app/Orders'));
const Analytics = lazy(() => import('./pages/app/Analytics'));
const Coupons = lazy(() => import('./pages/app/Coupons'));
const OrderTracker = lazy(() => import('./pages/OrderTracker'));
const MenuManager = lazy(() => import('./pages/app/MenuManager'));
const QrPage = lazy(() => import('./pages/app/QrPage'));
const Settings = lazy(() => import('./pages/app/Settings'));
const Billing = lazy(() => import('./pages/app/Billing'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminRequests = lazy(() => import('./pages/admin/Requests'));
const AdminActivity = lazy(() => import('./pages/admin/Activity'));
const AdminRestaurants = lazy(() => import('./pages/admin/Restaurants'));
const AdminPlans = lazy(() => import('./pages/admin/Plans'));
const AdminPayments = lazy(() => import('./pages/admin/Payments'));
const AdminSettings = lazy(() => import('./pages/admin/PlatformSettings'));

function RequireClient({ children }) {
  const { user, loading, isAdmin } = useAuth();
  const loc = useLocation();
  if (loading) return <FullLoader />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (isAdmin) return <Navigate to="/admin" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const { user, loading, isAdmin } = useAuth();
  if (loading) return <FullLoader />;
  if (!user) return <Navigate to="/login" state={{ from: '/admin' }} replace />;
  if (!isAdmin)
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6 text-center">
        <div className="max-w-sm">
          <h1 className="font-display text-2xl font-extrabold">Admins only</h1>
          <p className="mt-2 text-sm text-slate-500">
            This account is not a super admin. Set <code className="rounded bg-slate-100 px-1">role: "superadmin"</code> on
            your document in the Firestore <code className="rounded bg-slate-100 px-1">users</code> collection.
          </p>
          <Link to="/app" className="btn-primary mt-5">Go to my restaurant</Link>
        </div>
      </div>
    );
  return children;
}

function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-paper p-6 text-center">
      <div>
        <p className="font-display text-7xl font-extrabold text-brand">404</p>
        <p className="mt-2 text-slate-500">This page does not exist.</p>
        <Link to="/" className="btn-dark mt-5">Back to home</Link>
      </div>
    </div>
  );
}

export default function App() {
  const { loading } = usePlatform();
  if (!isConfigured) return <SetupNeeded />;
  if (loading) return <FullLoader />;

  return (
    <Suspense fallback={<FullLoader />}>
      <Routes>
        <Route path="/" element={<Explore />} />
        <Route path="/for-restaurants" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/explore" element={<Navigate to="/" replace />} />
        <Route path="/r/:slug" element={<PublicMenu />} />
        <Route path="/:slug" element={<PublicMenu />} />
        <Route path="/track/:rid/:oid" element={<OrderTracker />} />

        <Route path="/app" element={<RequireClient><AppLayout /></RequireClient>}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="menu" element={<MenuManager />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="marketplace" element={<Marketplace />} />
          <Route path="coupons" element={<Coupons />} />
          <Route path="qr" element={<QrPage />} />
          <Route path="settings" element={<Settings />} />
          <Route path="billing" element={<Billing />} />
        </Route>

        <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
          <Route index element={<AdminDashboard />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="restaurants" element={<AdminRestaurants />} />
          <Route path="activity" element={<AdminActivity />} />
          <Route path="plans" element={<AdminPlans />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
