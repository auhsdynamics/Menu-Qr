import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { cn } from '../lib/utils';

/* ---------- Logo ---------- */
export function LogoMark({ size = 32, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0c1f1e" />
      <g fill="rgb(var(--brand))">
        <rect x="14" y="14" width="14" height="14" rx="3" />
        <rect x="36" y="14" width="14" height="14" rx="3" />
        <rect x="14" y="36" width="14" height="14" rx="3" />
        <rect x="36" y="36" width="6" height="6" rx="1.5" />
        <rect x="44" y="44" width="6" height="6" rx="1.5" />
      </g>
    </svg>
  );
}

export function Brand({ name, light = false, size = 32 }) {
  const logo = usePlatform()?.settings?.appLogo;
  return (
    <span className="inline-flex items-center gap-2.5">
      {logo ? <img src={logo} alt="" style={{ width: size, height: size }} className="rounded-[22%] bg-white object-contain" /> : <LogoMark size={size} />}
      <span className={cn('font-display text-xl font-extrabold tracking-tight', light ? 'text-white' : 'text-ink')}>
        {name}
      </span>
    </span>
  );
}

/* ---------- Company (AUHS Dynamics) ---------- */
export function AuhsMark({ size = 36, className }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#12306b" />
          <stop offset="1" stopColor="#060f26" />
        </linearGradient>
        <linearGradient id={`o${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ff9a3c" />
          <stop offset="1" stopColor="#ff5a1f" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#g${id})`} />
      <path d="M17 47 L32 15 L47 47" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 45 C 24 56, 44 54, 54 30" fill="none" stroke={`url(#o${id})`} strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="54" cy="29" r="4.6" fill={`url(#o${id})`} />
    </svg>
  );
}

// The company logo from platform settings, or the built-in AUHS mark when none is uploaded.
export function CompanyMark({ size = 36, className }) {
  const logo = usePlatform()?.settings?.companyLogo;
  return logo
    ? <img src={logo} alt="" style={{ width: size, height: size }} className={cn('rounded-[22%] bg-white object-contain', className)} />
    : <AuhsMark size={size} className={className} />;
}

export function CompanyLockup({ light = false, size = 34, tagline = false }) {
  const s = usePlatform()?.settings || {};
  const name = (s.companyName || 'AUHS Dynamics').trim();
  const [first, ...rest] = name.split(' ');
  return (
    <span className="inline-flex items-center gap-2.5">
      <CompanyMark size={size} />
      <span className="leading-none">
        <span className={cn('block font-display text-[19px] font-extrabold tracking-tight', light ? 'text-white' : 'text-ink')}>{first}</span>
        {rest.length > 0 && <span className={cn('mt-[3px] block text-[9.5px] font-bold uppercase tracking-[0.32em]', light ? 'text-white/60' : 'text-slate-500')}>{rest.join(' ')}</span>}
        {tagline && s.companyTagline && <span className={cn('mt-1.5 block text-[11px] font-medium tracking-normal', light ? 'text-white/50' : 'text-slate-400')}>{s.companyTagline}</span>}
      </span>
    </span>
  );
}

/* ---------- Loaders ---------- */
export const Spinner = ({ className }) => <Loader2 className={cn('animate-spin', className)} size={18} />;

export function FullLoader({ label }) {
  return (
    <div className="grid min-h-screen place-items-center bg-paper">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <Spinner className="text-brand" />
        {label && <p className="text-sm">{label}</p>}
      </div>
    </div>
  );
}

/* ---------- Small pieces ---------- */
const tones = {
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-600',
  amber: 'bg-amber-50 text-amber-700',
  blue: 'bg-sky-50 text-sky-700',
  brand: 'bg-brand/10 text-brand',
  dark: 'bg-ink text-white',
};
export const Badge = ({ tone = 'gray', children, className }) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone], className)}>
    {children}
  </span>
);

export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50',
        checked ? 'bg-brand' : 'bg-slate-300'
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-5'
        )}
      />
    </button>
  );
}

export const Field = ({ label, hint, children, className }) => (
  <div className={className}>
    {label && <label className="label">{label}</label>}
    {children}
    {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
  </div>
);

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = 'brand' }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-slate-500">{label}</p>
        {Icon && (
          <span className={cn('grid h-8 w-8 place-items-center rounded-lg', tones[tone])}>
            <Icon size={16} />
          </span>
        )}
      </div>
      <p className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
      {Icon && (
        <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-brand/10 text-brand">
          <Icon size={22} />
        </span>
      )}
      <p className="font-display text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, footer, wide, dragToClose = false }) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') { onCloseRef.current?.(); return; }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => !el.hasAttribute('hidden'));
      if (!focusable.length) { e.preventDefault(); dialogRef.current.focus(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const previousFocus = document.activeElement;
    const focusTimer = setTimeout(() => dialogRef.current?.querySelector('button, input, select, textarea, a[href]')?.focus(), 0);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      clearTimeout(focusTimer);
      previousFocus?.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onCloseRef.current?.()}
        >
          <motion.div
            ref={dialogRef}
            drag={dragToClose ? 'y' : false}
            dragConstraints={dragToClose ? { top: 0, bottom: 0 } : undefined}
            dragElastic={dragToClose ? 0.15 : undefined}
            onDragEnd={dragToClose ? (_, info) => { if (info.offset.y > 110 || info.velocity.y > 500) onCloseRef.current?.(); } : undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            tabIndex={-1}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className={cn(
              'flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl',
              wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
            )}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 id="modal-title" className="font-display text-lg font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-5">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Toasts + confirm ---------- */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx).toast;
export const useConfirm = () => useContext(ToastCtx).confirm;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const [dlg, setDlg] = useState(null);
  const id = useRef(0);

  const toast = useCallback((message, type = 'success') => {
    const key = ++id.current;
    setItems((l) => [...l, { key, message, type }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.key !== key)), 3800);
  }, []);
  toast.error = (m) => toast(m, 'error');

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setDlg({ ...(typeof opts === 'string' ? { title: opts } : opts), resolve });
      }),
    []
  );
  const close = (v) => {
    dlg?.resolve(v);
    setDlg(null);
  };

  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };

  return (
    <ToastCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const I = Icon[t.type] || Info;
            return (
              <motion.div
                key={t.key}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ opacity: 0 }}
                className={cn(
                  'pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl',
                  t.type === 'error' ? 'bg-red-600' : 'bg-ink'
                )}
              >
                <I size={18} className="mt-0.5 shrink-0" />
                <span>{t.message}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <Modal
        open={Boolean(dlg)}
        onClose={() => close(false)}
        title={dlg?.title || 'Are you sure?'}
        footer={
          <>
            <button className="btn-ghost" onClick={() => close(false)}>Cancel</button>
            <button className={dlg?.danger === false ? 'btn-primary' : 'btn-danger'} onClick={() => close(true)}>
              {dlg?.confirmText || 'Delete'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{dlg?.text}</p>
      </Modal>
    </ToastCtx.Provider>
  );
}

/* ---------- Tabs ---------- */
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="scroll-hide -mx-1 flex gap-1 overflow-x-auto px-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            'whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition',
            value === t.value ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
          )}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 opacity-60">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Upgrade nudge ---------- */
export function LockedNote({ children }) {
  return (
    <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
      <Info size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
