import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight, BarChart3, BellRing, Check, ChevronDown, Languages, MessageCircle, Minus, Palette, QrCode, ShieldCheck, Smartphone, Tag, Truck, Zap,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Brand, CompanyLockup } from '../components/ui';
import Hero3D from '../components/Hero3D';
import Tilt from '../components/Tilt';
import { FEATURES, LIMITS, limitText } from '../lib/defaults';
import { cn, formatPrice } from '../lib/utils';

const steps = [
  { t: 'Send your registration', d: 'Add your restaurant name and WhatsApp number. We check every new restaurant and approve it, usually within a day.' },
  { t: 'Add your menu', d: 'Type in categories and dishes, upload photos, set prices. Reorder anything later.' },
  { t: 'Print the QR code', d: 'Download a ready-to-print card for the counter, or one per table.' },
];

const faqs = [
  ['Do my customers need to install an app?', 'No. They scan the QR code with the normal phone camera and your menu opens in the browser.'],
  ['Can I change prices after printing the QR?', 'Yes. The QR code always opens your latest menu, so price changes and sold-out items show up instantly.'],
  ['How do customers order?', 'They add items to a cart and tap Order. A ready-written message opens in your WhatsApp. No payment gateway needed.'],
  ['How do I pay for my plan?', 'Send the amount by JazzCash, Easypaisa or bank transfer, then enter the transaction ID in your Billing page. We activate your plan after checking.'],
  ['Why do I wait for approval after registering?', 'We approve every new restaurant by hand to keep the platform trustworthy. You can log in as soon as it is approved, and your free trial starts on that day.'],
  ['Can I switch plans later?', 'Yes. You can upgrade or change plan whenever you like from the Billing page.'],
];

function Pricing() {
  const { plans, settings } = usePlatform();
  const [yearly, setYearly] = useState(false);
  const active = plans.filter((p) => p.active !== false);
  const hasYearly = active.some((p) => p.priceYearly > 0);

  return (
    <section id="pricing" className="bg-paper py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">Pick the plan that fits your kitchen</h2>
          <p className="mt-3 text-slate-600">Start with a {settings.trialDays}-day free trial. Upgrade or change plan any time.</p>
          {hasYearly && (
            <div className="mt-6 inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200">
              {[['Monthly', false], ['Yearly', true]].map(([l, v]) => (
                <button
                  key={l}
                  onClick={() => setYearly(v)}
                  className={cn('rounded-full px-5 py-2 text-sm font-semibold transition', yearly === v ? 'bg-ink text-white' : 'text-slate-600')}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={cn('mt-12 grid gap-5', active.length >= 3 ? 'lg:grid-cols-3' : active.length === 2 ? 'lg:grid-cols-2 lg:mx-auto lg:max-w-3xl' : '')}>
          {active.map((p) => {
            const price = yearly && p.priceYearly > 0 ? p.priceYearly : p.priceMonthly;
            return (
              <Tilt key={p.id} max={4} lift={6} className="rounded-2xl" glare={false}>
              <div
                className={cn(
                  'relative flex h-full flex-col rounded-2xl p-7',
                  p.popular ? 'bg-ink text-white shadow-2xl shadow-ink/30 lg:-my-3 lg:py-10' : 'bg-white ring-1 ring-slate-200'
                )}
              >
                {p.popular && (
                  <span className="absolute -top-3 left-7 rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">Most chosen</span>
                )}
                <h3 className="font-display text-xl font-extrabold">{p.name}</h3>
                <p className={cn('mt-1 min-h-[40px] text-sm', p.popular ? 'text-white/65' : 'text-slate-500')}>{p.tagline}</p>
                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-extrabold tracking-tight">{price > 0 ? formatPrice(settings.currency, price) : 'Free'}</span>
                  {price > 0 && <span className={cn('text-sm', p.popular ? 'text-white/60' : 'text-slate-500')}>/ {yearly && p.priceYearly > 0 ? 'year' : 'month'}</span>}
                </p>
                <Link to="/signup" className={cn('mt-6', p.popular ? 'btn-primary' : 'btn-dark')}>
                  Start {settings.trialDays}-day trial
                </Link>
                <ul className="mt-7 space-y-3 text-sm">
                  {LIMITS.map((l) => {
                    const t = limitText(p, l.key);
                    return t ? (
                      <li key={l.key} className="flex gap-2.5"><Check size={17} className="mt-0.5 shrink-0 text-brand" />{t}</li>
                    ) : null;
                  })}
                  {FEATURES.map((f) => {
                    const on = p.features?.[f.key];
                    return (
                      <li key={f.key} className={cn('flex gap-2.5', !on && (p.popular ? 'text-white/35' : 'text-slate-400'))}>
                        {on ? <Check size={17} className="mt-0.5 shrink-0 text-brand" /> : <Minus size={17} className="mt-0.5 shrink-0" />}
                        {f.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
              </Tilt>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const { settings } = usePlatform();
  const wa = settings.supportWhatsapp?.replace(/\D/g, '');

  return (
    <div>
      {settings.announcementOn && settings.announcement && (
        <div className="bg-brand px-4 py-2 text-center text-sm font-semibold text-white">{settings.announcement}</div>
      )}

      {/* HERO */}
      <header className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand/25 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-52 left-1/4 h-[420px] w-[420px] rounded-full bg-brand2/10 blur-[110px]" />
        <nav className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link to="/for-restaurants"><Brand name={settings.appName} light /></Link>
          <div className="hidden items-center gap-8 text-sm font-medium text-white/70 md:flex">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            {settings.marketplaceEnabled !== false && <Link to="/" className="hover:text-white">Browse restaurants</Link>}
            <a href="#faq" className="hover:text-white">FAQ</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-lg px-3.5 py-2 text-sm font-semibold text-white/80 hover:text-white">Log in</Link>
            {settings.allowSignup && <Link to="/signup" className="btn-primary btn-sm">Start free</Link>}
          </div>
        </nav>

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-10 lg:grid-cols-[1.15fr_1fr] lg:pb-28 lg:pt-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <h1 className="font-display text-[2.6rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              {settings.heroTitle}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">{settings.heroSubtitle}</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              {settings.allowSignup && (
                <Link to="/signup" className="btn-primary px-6 py-3.5 text-base">
                  Start {settings.trialDays}-day free trial <ArrowRight size={18} />
                </Link>
              )}
              <a href="#pricing" className="btn border border-white/20 px-6 py-3.5 text-base text-white hover:bg-white/10">See pricing</a>
            </div>
            <p className="mt-4 text-sm text-white/50">No card needed. Set up in about 10 minutes.</p>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15 }}>
            <Hero3D />
          </motion.div>
        </div>
      </header>

      {/* HOW */}
      <section id="how" className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="max-w-xl font-display text-3xl font-extrabold tracking-tight sm:text-5xl">Live in three steps</h2>
          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.t} className="relative">
                <span className="font-display text-6xl font-extrabold text-brand/20">{i + 1}</span>
                <h3 className="mt-1 font-display text-xl font-bold">{s.t}</h3>
                <p className="mt-2 text-slate-600">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="bg-paper py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-5xl">More than a menu. A way to run the dining room.</h2>
          <div className="mt-12 grid gap-4 md:grid-cols-6">
            <Tilt className="rounded-2xl md:col-span-4" max={4}>
              <div className="h-full rounded-2xl bg-ink p-7 text-white shadow-[0_8px_0_0_rgba(0,0,0,.25)]">
                <BellRing className="text-brand" />
                <h3 className="mt-4 font-display text-2xl font-bold">Live orders board with a sound alert</h3>
                <p className="mt-2 max-w-xl text-white/65">Guests order from their phone and the order pops up on your screen: New, Preparing, Ready. Print a kitchen ticket in one tap. Guests watch their order progress live, and rate it when done.</p>
                <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-full bg-sky-500 px-3 py-1">New 2</span><span className="rounded-full bg-amber-500 px-3 py-1">Preparing 3</span><span className="rounded-full bg-emerald-500 px-3 py-1">Ready 1</span></div>
              </div>
            </Tilt>
            <Tilt className="rounded-2xl md:col-span-2" max={4}>
              <div className="h-full rounded-2xl bg-brand p-7 text-white shadow-[0_8px_0_0_rgba(0,0,0,.2)]">
                <QrCode />
                <h3 className="mt-4 font-display text-xl font-bold">A QR code for every table</h3>
                <p className="mt-2 text-sm text-white/85">Orders arrive tagged with the table number.</p>
              </div>
            </Tilt>
            {[
              [Truck, 'Dine-in, takeaway and delivery', 'Set your delivery fee, minimum order, tax and service charge once. Totals are worked out for every guest.'],
              [Tag, 'Coupons that bring guests back', 'Create codes like EID100 with limits, minimum orders and end dates.'],
              [BarChart3, 'Know what sells', 'Daily sales, busiest hours, best sellers, order types and ratings in clear charts.'],
              [MessageCircle, 'WhatsApp when you want it', 'Prefer WhatsApp only? Guests send a ready-written order to your number.'],
              [Languages, 'Urdu and English', 'Guests switch language with one tap. Urdu shows in proper Nastaliq.'],
              [Palette, 'Your brand, light or dark', 'Logo, colors and a dark menu style so it looks like your restaurant.'],
              [Zap, 'Instant updates', 'Change a price or mark a dish sold out and every guest sees it on the next scan.'],
              [ShieldCheck, 'Opening hours and pause', 'Show Open or Closed automatically, or pause orders when the kitchen is slammed.'],
              [Smartphone, 'Fast on any phone', 'Light pages that load quickly even on a weak 4G connection.'],
            ].map(([I, t, d]) => (
              <Tilt key={t} className="rounded-2xl md:col-span-2" max={5}>
                <div className="h-full rounded-2xl bg-white p-6 ring-1 ring-slate-200 shadow-[0_6px_0_0_rgba(12,31,30,.06)]">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><I size={20} /></span>
                  <h3 className="mt-3 font-display text-lg font-bold">{t}</h3>
                  <p className="mt-1.5 text-sm text-slate-600">{d}</p>
                </div>
              </Tilt>
            ))}
          </div>
        </div>
      </section>

      <Pricing />

      {/* FAQ */}
      <section id="faq" className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">Questions owners ask</h2>
          <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
            {faqs.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold">
                  {q}
                  <ChevronDown className="shrink-0 transition group-open:rotate-180" size={20} />
                </summary>
                <p className="mt-3 text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-ink py-20 text-center text-white">
        <div className="mx-auto max-w-2xl px-5">
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">Replace the paper menu this week</h2>
          <p className="mt-4 text-white/65">Your first {settings.trialDays} days are free.</p>
          {settings.allowSignup && <Link to="/signup" className="btn-primary mt-8 px-7 py-3.5 text-base">Create my menu <ArrowRight size={18} /></Link>}
        </div>
      </section>

      <footer className="bg-ink pb-10 text-sm text-white/50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/10 px-5 pt-8">
          <Brand name={settings.appName} light size={26} />
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {wa && <a href={`https://wa.me/${wa}`} className="hover:text-white">WhatsApp support</a>}
            {settings.supportEmail && <a href={`mailto:${settings.supportEmail}`} className="hover:text-white">{settings.supportEmail}</a>}
            <Link to="/login" className="hover:text-white">Log in</Link>
          </div>
          <p>© {new Date().getFullYear()} {settings.appName}</p>
        </div>
        <div className="mx-auto mt-6 flex max-w-6xl items-center justify-center gap-3 px-5 text-xs text-white/40">
          <span>A product of</span><CompanyLockup light size={26} />
        </div>
      </footer>
    </div>
  );
}
