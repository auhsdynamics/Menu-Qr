import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, MessageCircle, QrCode, Smartphone, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { Brand, CompanyLockup, Field, Spinner, useToast } from '../components/ui';
import { friendlyError, slugify, waLink } from '../lib/utils';
import { isMock } from '../lib/firebase';
import { QrCube } from '../components/Hero3D';
import { isDemoWiped, resetLocalData } from '../mock/reset';

function Shell({ title, subtitle, children, footer }) {
  const { settings } = usePlatform();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-brand/30 blur-[100px]" />
        <Link to="/for-restaurants"><Brand name={settings.appName} light /></Link>
        <div className="pointer-events-none absolute right-14 top-28 animate-floaty"><QrCube size={84} value={`${window.location.origin}/dera-cafe`} /></div>
        <div className="relative">
          <h2 className="font-display text-4xl font-extrabold leading-tight tracking-tight">{settings.tagline}</h2>
          <ul className="mt-8 space-y-4 text-white/75">
            {[[QrCode, 'One QR code that always shows your latest menu'], [Zap, 'Change prices and sold-out items in seconds'], [Smartphone, 'Guests order on WhatsApp, no app to install']].map(([I, t]) => (
              <li key={t} className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"><I size={18} className="text-brand" /></span>{t}</li>
            ))}
          </ul>
        </div>
        <div className="relative flex items-center gap-3 text-xs text-white/40"><span>A product of</span><CompanyLockup light size={28} /></div>
      </aside>

      <main className="flex items-center justify-center bg-paper px-5 py-10">
        <div className="w-full max-w-md">
          <Link to="/for-restaurants" className="mb-8 inline-block lg:hidden"><Brand name={settings.appName} /></Link>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-slate-500">{subtitle}</p>
          <div className="mt-7">{children}</div>
          <p className="mt-6 text-center text-sm text-slate-500">{footer}</p>
        </div>
      </main>
    </div>
  );
}

export function Login() {
  const { login, user, loading, resetPassword } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [errTone, setErrTone] = useState('error');

  if (!loading && user) return <Navigate to={loc.state?.from || '/app'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await login(email.trim(), password);
      nav(loc.state?.from || '/app', { replace: true });
    } catch (e2) {
      setErrTone(e2?.code === 'account/pending' ? 'wait' : 'error');
      setErr(friendlyError(e2));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!email) return setErr('Enter your email above first, then tap "Forgot password".');
    try {
      await resetPassword(email.trim());
      toast('Password reset email sent. Check your inbox.');
    } catch (e2) {
      setErr(friendlyError(e2));
    }
  };

  return (
    <Shell
      title="Welcome back"
      subtitle="Log in to manage your menu."
      footer={<>New here? <Link to="/signup" className="font-semibold text-brand">Create an account</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && (
          <p className={`rounded-lg px-3 py-2.5 text-sm ${errTone === 'wait' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-600'}`} role="alert">{err}</p>
        )}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy && <Spinner />} Log in</button>
        <button type="button" onClick={forgot} className="w-full text-center text-sm font-medium text-slate-500 hover:text-ink">Forgot password?</button>
      </form>

      {isMock && !isDemoWiped() && (
        <div className="mt-6 rounded-xl border border-dashed border-brand/40 bg-brand/5 p-4">
          <p className="text-sm font-bold">Local demo mode</p>
          <p className="mt-0.5 text-xs text-slate-600">No Firebase is connected. Data is saved in this browser only. Tap an account to fill it in.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setEmail('aushdynamics@gmail.com'); setPassword('admin123'); }}>Project owner</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setEmail('demo@demo.com'); setPassword('demo123'); }}>Restaurant (Dera Cafe)</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setEmail('faisal@demo.com'); setPassword('demo123'); }}>Pending account</button>
            <a href="/dera-cafe" className="btn-ghost btn-sm">Customer menu</a>
          </div>
          <button type="button" onClick={resetLocalData} className="mt-3 text-xs font-semibold text-slate-500 underline">Reset all demo data</button>
        </div>
      )}
      {isMock && isDemoWiped() && (
        <p className="mt-6 rounded-xl bg-slate-100 p-3 text-xs text-slate-600">Demo data was deleted. Project owner login: <b>aushdynamics@gmail.com</b> / <b>admin123</b>. Connect Firebase for real accounts.</p>
      )}
    </Shell>
  );
}

export function Signup() {
  const { signup, user, loading } = useAuth();
  const { settings } = usePlatform();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', restaurantName: '', slug: '', phone: '', email: '', password: '' });
  const [slugEdited, setSlugEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);

  if (!loading && user && !busy && !sent) return <Navigate to="/app" replace />;

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const onRestaurant = (e) => {
    const v = e.target.value;
    setF((s) => ({ ...s, restaurantName: v, slug: slugEdited ? s.slug : slugify(v) }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const slug = slugify(f.slug);
    if (slug.length < 3) return setErr('Menu link must be at least 3 letters or numbers.');
    setBusy(true);
    try {
      const res = await signup({ ...f, email: f.email.trim(), slug, name: f.name.trim(), restaurantName: f.restaurantName.trim() });
      if (res?.pending) { setSent(true); setBusy(false); } else nav('/app', { replace: true });
    } catch (e2) {
      setErr(friendlyError(e2));
      setBusy(false);
    }
  };

  if (sent)
    return (
      <Shell title="Request received" subtitle="Thank you for registering." footer={<Link to="/login" className="font-semibold text-brand">Back to log in</Link>}>
        <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-slate-200">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={30} /></span>
          <p className="mt-4 font-display text-xl font-extrabold">{f.restaurantName} is waiting for approval</p>
          <p className="mt-2 text-sm text-slate-600">We will review your registration soon. You cannot log in until it is approved, and we will use <b>{f.phone}</b> to contact you.</p>
          {settings.supportWhatsapp && (
            <a className="btn-ghost mt-5" href={waLink(settings.supportWhatsapp, `Hello, I registered ${f.restaurantName} on ${settings.appName}. Please approve my account.`)} target="_blank" rel="noreferrer">
              <MessageCircle size={16} /> Message us on WhatsApp
            </a>
          )}
        </div>
      </Shell>
    );

  if (!settings.allowSignup)
    return (
      <Shell title="Sign-ups are closed" subtitle="New accounts are not being accepted right now." footer={<Link to="/login" className="font-semibold text-brand">Log in instead</Link>}>
        <p className="text-sm text-slate-600">Please contact support to get an account.</p>
      </Shell>
    );

  return (
    <Shell
      title="Create your menu"
      subtitle={`Free for ${settings.trialDays} days. ${settings.requireApproval !== false ? 'New accounts are checked before activation.' : 'No card needed.'}`}
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-brand">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name"><input className="input" required value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label="WhatsApp number"><input className="input" required inputMode="tel" placeholder="03001234567" value={f.phone} onChange={set('phone')} /></Field>
        </div>
        <Field label="Restaurant name"><input className="input" required value={f.restaurantName} onChange={onRestaurant} placeholder="Dera Cafe" /></Field>
        <Field label="Menu link" hint={`${window.location.host}/${slugify(f.slug) || 'your-name'}`}>
          <input className="input" required value={f.slug} onChange={(e) => { setSlugEdited(true); setF((s) => ({ ...s, slug: e.target.value })); }} />
        </Field>
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Password"><input className="input" type="password" minLength={6} required autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy && <Spinner />} {settings.requireApproval !== false ? 'Send registration request' : 'Create account'}</button>
      </form>
    </Shell>
  );
}
