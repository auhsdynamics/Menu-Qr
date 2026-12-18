export const cn = (...a) => a.flat(Infinity).filter(Boolean).join(' ');

export const slugify = (s = '') =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

export const formatPrice = (currency, n) =>
  `${currency || 'Rs.'} ${Number(n || 0).toLocaleString('en-PK')}`;

// ---- brand color -> CSS variables ----
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}
function hslToRgb(h, s, l) {
  h /= 360;
  const f = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map((v) => Math.round(v * 255));
}

export function brandVars(hex) {
  try {
    const [r, g, b] = hexToRgb(hex);
    const [h, s, l] = rgbToHsl(r, g, b);
    const [r2, g2, b2] = hslToRgb((h + 28) % 360, s, Math.min(0.62, l + 0.06));
    return { '--brand': `${r} ${g} ${b}`, '--brand-2': `${r2} ${g2} ${b2}` };
  } catch {
    return {};
  }
}

export function applyBrand(hex) {
  Object.entries(brandVars(hex)).forEach(([k, v]) =>
    document.documentElement.style.setProperty(k, v)
  );
}

// ---- images: resize in the browser and keep as a small data URL (no paid storage needed) ----
export function fileToDataUrl(file, max = 700, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve(c.toDataURL(type, quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file is not a valid image.'));
    };
    img.src = url;
  });
}

// ---- dates ----
export const toDate = (ts) => (ts?.toDate ? ts.toDate() : ts ? new Date(ts) : null);

export const fmtDate = (ts) => {
  const d = toDate(ts);
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
};

export const toInputDate = (ts) => {
  const d = toDate(ts);
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function timeAgo(ts) {
  const d = toDate(ts);
  if (!d) return '';
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

// Works out if a restaurant can currently use the product.
// paidUntil set  -> paid plan until that date
// paidUntil null -> free trial that starts at createdAt
export function accessInfo(r, settings) {
  if (!r) return { status: 'none', expiresAt: null, daysLeft: 0 };
  if (r.approval === 'pending') return { status: 'pending', expiresAt: null, daysLeft: 0 };
  if (r.approval === 'rejected') return { status: 'rejected', expiresAt: null, daysLeft: 0 };
  if (r.active === false) return { status: 'suspended', expiresAt: null, daysLeft: 0 };
  const now = Date.now();
  const paid = toDate(r.paidUntil);
  if (paid) {
    const left = Math.ceil((paid.getTime() - now) / 864e5);
    return { status: left > 0 ? 'active' : 'expired', expiresAt: paid, daysLeft: left };
  }
  const created = toDate(r.approvedAt) || toDate(r.createdAt) || new Date();
  const end = new Date(created.getTime() + (settings?.trialDays || 0) * 864e5);
  const left = Math.ceil((end.getTime() - now) / 864e5);
  return { status: left > 0 ? 'trial' : 'expired', expiresAt: end, daysLeft: left };
}

export function normalizePhone(v = '') {
  let d = v.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '92' + d.slice(1); // Pakistan default
  return d;
}

export const waLink = (phone, text) => `https://wa.me/${normalizePhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const menuUrl = (slug, settings) => {
  const cleanSlug = slugify(slug || '');
  let base = (settings?.siteUrl || '').trim().replace(/\/$/, '');
  if (base && !/^https?:\/\//i.test(base)) base = `https://${base}`;
  if (!base && typeof window !== 'undefined') base = window.location.origin;
  return `${base}/${cleanSlug}`;
};

export function friendlyError(e) {
  const code = e?.code || '';
  if (code.startsWith('account/')) return e.message;
  const map = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection. Check your network and try again.',
    'account/pending': 'Your registration is waiting for approval. You can log in as soon as it is approved.',
    'account/rejected': 'Your registration was not approved.',
    'permission-denied': 'You do not have permission to do this. Make sure the Firestore rules are published.',
  };
  return map[code] || e?.message || 'Something went wrong. Please try again.';
}
