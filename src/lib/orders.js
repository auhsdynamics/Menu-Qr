import { normalizePhone, toDate } from './utils.js';

export const ORDER_STATUS = {
  new: { label: 'New', tone: 'blue' },
  preparing: { label: 'Preparing', tone: 'amber' },
  ready: { label: 'Ready', tone: 'green' },
  completed: { label: 'Completed', tone: 'gray' },
  cancelled: { label: 'Cancelled', tone: 'red' },
};

export const ORDER_TYPES = { dinein: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };

export const DAYS = [
  ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'],
  ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday'],
];

export const defaultHours = () =>
  Object.fromEntries(DAYS.map(([k]) => [k, { open: true, from: '11:00', to: '23:00' }]));

export const orderTypesOf = (r) => ({ dinein: true, takeaway: true, delivery: false, ...(r?.orderTypes || {}) });

/* ---------- opening hours ---------- */
const mins = (t = '00:00') => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
const fmt12 = (t) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

// returns { enabled, open, text }
export function openStatus(r, now = new Date()) {
  if (!r?.hoursEnabled || !r.hours) return { enabled: false, open: true, text: '' };
  const idx = (now.getDay() + 6) % 7; // monday = 0
  const keys = DAYS.map((d) => d[0]);
  const cur = mins(`${now.getHours()}:${now.getMinutes()}`);
  const today = r.hours[keys[idx]];
  const yesterday = r.hours[keys[(idx + 6) % 7]];

  if (today?.open) {
    const f = mins(today.from), t = mins(today.to);
    if (t > f ? cur >= f && cur < t : cur >= f) return { enabled: true, open: true, text: `Open until ${fmt12(today.to)}` };
    if (cur < f) return { enabled: true, open: false, text: `Opens at ${fmt12(today.from)}` };
  }
  if (yesterday?.open && mins(yesterday.to) <= mins(yesterday.from) && cur < mins(yesterday.to))
    return { enabled: true, open: true, text: `Open until ${fmt12(yesterday.to)}` };
  for (let i = 1; i <= 7; i++) {
    const d = r.hours[keys[(idx + i) % 7]];
    if (d?.open) return { enabled: true, open: false, text: i === 1 ? `Opens tomorrow at ${fmt12(d.from)}` : `Opens ${DAYS[(idx + i) % 7][1]} at ${fmt12(d.from)}` };
  }
  return { enabled: true, open: false, text: 'Closed' };
}

/* ---------- coupons ---------- */
export function checkCoupon(c, subtotal, now = new Date()) {
  if (!c || c.active === false) return { ok: false, error: 'This coupon is not valid.' };
  const exp = toDate(c.expiresAt);
  if (exp && exp < now) return { ok: false, error: 'This coupon has expired.' };
  if (c.usageLimit > 0 && (c.used || 0) >= c.usageLimit) return { ok: false, error: 'This coupon has been fully used.' };
  if (c.minOrder > 0 && subtotal < c.minOrder) return { ok: false, error: `Add items worth ${c.minOrder} or more to use this coupon.` };
  let discount = c.type === 'percent' ? (subtotal * c.value) / 100 : c.value;
  if (c.type === 'percent' && c.maxDiscount > 0) discount = Math.min(discount, c.maxDiscount);
  discount = Math.max(0, Math.min(Math.round(discount), subtotal));
  return { ok: true, discount };
}

/* ---------- totals ---------- */
export function calcTotals({ lines, rest, type, coupon }) {
  const subtotal = lines.reduce((s, l) => s + (Number(l.unitPrice ?? l.price) || 0) * l.qty, 0);
  const c = coupon ? checkCoupon(coupon, subtotal) : null;
  const discount = c?.ok ? c.discount : 0;
  const base = subtotal - discount;
  const service = type === 'dinein' ? Math.round((base * (Number(rest?.servicePercent) || 0)) / 100) : 0;
  const tax = Math.round(((base + service) * (Number(rest?.taxPercent) || 0)) / 100);
  const free = Number(rest?.freeDeliveryAbove) || 0;
  const deliveryFee = type === 'delivery' && !(free > 0 && subtotal >= free) ? Number(rest?.deliveryFee) || 0 : 0;
  return { subtotal, discount, service, tax, deliveryFee, total: base + service + tax + deliveryFee, couponError: c && !c.ok ? c.error : '' };
}

export function itemChoicesText(item, separator = ' · ') {
  const choices = Array.isArray(item?.choices) ? item.choices.flatMap((choice) => choice.options || []) : [];
  return choices.length ? choices.join(separator) : (item?.variant || '');
}

export function orderWhatsAppMessage(order = {}, rest = {}, opts = {}) {
  const options = { items: true, bill: true, customer: true, address: true, note: true, link: true, ...opts };
  const currency = order.currency || rest.currency || 'Rs.';
  const price = (value) => `${currency} ${Number(value || 0).toLocaleString('en-PK')}`;
  const lines = [`*New order #${String(order.number || '').slice(0, 40)}*`];
  const orderType = ORDER_TYPES[order.type] || order.type || '';
  if (orderType) lines.push(`${orderType}${options.address && order.type === 'dinein' && order.table ? ` - Table ${String(order.table).slice(0, 80)}` : ''}`);
  if (options.customer && order.customerName) lines.push(`Name: ${String(order.customerName).slice(0, 100)}`);
  if (options.customer && order.phone) lines.push(`Phone: ${String(order.phone).slice(0, 50)}`);
  if (options.address && order.type === 'delivery' && order.address) lines.push(`Address: ${String(order.address).slice(0, 140)}`);
  const itemRows = options.items ? (order.items || []).map((item) => `${item.qty} x ${item.name}${itemChoicesText(item) ? ` (${itemChoicesText(item, ', ')})` : ''} - ${price((item.unitPrice ?? item.price) * item.qty)}`) : [];
  const shortItemRows = itemRows.map((line) => line.length > 110 ? `${line.slice(0, 107)}…` : line);
  const bill = [];
  if (options.bill) {
    bill.push(`Subtotal: ${price(order.subtotal)}`);
    if (Number(order.discount) > 0) bill.push(`Discount${order.couponCode ? ` (${String(order.couponCode).slice(0, 40)})` : ''}: -${price(order.discount)}`);
    if (Number(order.service) > 0) bill.push(`Service: ${price(order.service)}`);
    if (Number(order.tax) > 0) bill.push(`Tax: ${price(order.tax)}`);
    if (order.type === 'delivery') bill.push(`Delivery: ${price(order.deliveryFee)}`);
    bill.push(`*Total: ${price(order.total)}*`);
  }
  const note = options.note && order.note ? `Note: ${String(order.note).slice(0, 140)}` : '';
  let link = '';
  if (options.link && opts.orderId && (opts.restaurantId || rest.id)) {
    const origin = String(opts.origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '');
    if (origin) link = `Order page: ${origin}/track/${opts.restaurantId || rest.id}/${opts.orderId}`;
  }
  const compose = (rows, shortened = false, includeNote = true) => [
    ...lines,
    ...(rows.length ? ['', '*Items*', ...rows, ...(shortened ? ['…more items omitted'] : [])] : []),
    ...(bill.length ? ['', ...bill] : []),
    ...(includeNote && note ? ['', note] : []),
    ...(link ? [link] : []),
  ].join('\n');
  const message = compose(itemRows);
  if (message.length <= 1500) return message;
  let rows = shortItemRows;
  let shortened = true;
  let result = compose(rows, shortened);
  while (result.length > 1500 && rows.length) {
    rows = rows.slice(0, -1);
    result = compose(rows, shortened);
  }
  if (result.length > 1500) result = compose(rows, shortened, false);
  return result.length <= 1500 ? result : result.slice(0, 1500);
}

export function orderWhatsAppUrl(order, rest, opts = {}) {
  const number = normalizePhone(opts.number || rest?.phone || '');
  if (!number) return '';
  return `https://wa.me/${number}?text=${encodeURIComponent(orderWhatsAppMessage(order, rest, opts))}`;
}

export const shortCode = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join('');
};

/* ---------- CSV ---------- */
export function ordersToCsv(orders) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Order', 'Date', 'Type', 'Table', 'Customer', 'Phone', 'Items', 'Subtotal', 'Discount', 'Service', 'Tax', 'Delivery', 'Total', 'Status', 'Rating'];
  const rows = orders.map((o) => [
    o.number, toDate(o.createdAt)?.toLocaleString('en-GB') || '', ORDER_TYPES[o.type] || o.type, o.table || '', o.customerName, o.phone,
    (o.items || []).map((i) => `${i.qty}x ${i.name}${itemChoicesText(i) ? ` (${itemChoicesText(i)})` : ''}`).join('; '),
    o.subtotal, o.discount, o.service, o.tax, o.deliveryFee, o.total, o.status, o.rating || '',
  ]);
  return [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}

export function downloadText(filename, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

/* ---------- alert sound ---------- */
export function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.start(t); o.stop(t + 0.32);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* sound is optional */ }
}
