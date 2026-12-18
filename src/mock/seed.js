import { DEFAULT_PLANS } from '../lib/defaults';

// Demo logins shown on the login page in local mode
export const SEED_USERS = [
  { uid: 'admin-1', email: 'aushdynamics@gmail.com', password: 'admin123', name: 'Project Owner', role: 'superadmin', status: 'approved' },
  { uid: 'demo-1', email: 'demo@demo.com', password: 'demo123', name: 'Ali Raza', role: 'client', status: 'approved' },
  { uid: 'u-3', email: 'biryani@demo.com', password: 'demo123', name: 'Hamza Khan', role: 'client', status: 'approved' },
  { uid: 'u-4', email: 'chargha@demo.com', password: 'demo123', name: 'Bilal Ahmed', role: 'client', status: 'approved' },
  { uid: 'u-5', email: 'tea@demo.com', password: 'demo123', name: 'Usman Ali', role: 'client', status: 'approved' },
  { uid: 'u-6', email: 'faisal@demo.com', password: 'demo123', name: 'Faisal Mehmood', role: 'client', status: 'pending' },
  { uid: 'u-7', email: 'zameen@demo.com', password: 'demo123', name: 'Sana Iqbal', role: 'client', status: 'rejected' },
];

// tiny fake payment receipt so the admin payments screen has something to show in the demo
const shot = (app, amount, tid) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560"><rect width="360" height="560" fill="#f4f6f5"/><rect width="360" height="90" fill="#0c1f1e"/><text x="24" y="55" font-family="Arial" font-size="24" font-weight="700" fill="#fff">${app}</text><circle cx="180" cy="190" r="44" fill="#d9f4e6"/><path d="M160 190l14 14 28-30" stroke="#0a9d5c" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="180" y="278" text-anchor="middle" font-family="Arial" font-size="22" fill="#0c1f1e">Transfer successful</text><text x="180" y="326" text-anchor="middle" font-family="Arial" font-size="38" font-weight="700" fill="#0c1f1e">${amount}</text><text x="180" y="372" text-anchor="middle" font-family="Arial" font-size="16" fill="#5b6b69">Demo receipt</text><text x="180" y="420" text-anchor="middle" font-family="monospace" font-size="18" fill="#0c1f1e">${tid}</text></svg>`)}`;

const DAY = 864e5;
const MIN = 6e4;
const ts = (offsetDays) => ({ __ts: Date.now() + offsetDays * DAY });
const tsMs = (ms) => ({ __ts: ms });

// small deterministic random generator so the demo looks the same every time
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What a freshly wiped system contains: the admin login and your plans, nothing else.
export function buildEmpty() {
  const d = {};
  d['settings/platform'] = { requireApproval: true, payments: { jazzcash: { enabled: true, title: 'JazzCash', accountName: '', number: '', extra: '' }, easypaisa: { enabled: true, title: 'Easypaisa', accountName: '', number: '', extra: '' }, bank: { enabled: false, title: 'Bank transfer', accountName: '', number: '', extra: '' } } };
  DEFAULT_PLANS.forEach(({ id, ...p }) => { d[`plans/${id}`] = p; });
  const a = SEED_USERS[0];
  d[`users/${a.uid}`] = { name: a.name, email: a.email, role: a.role, status: a.status, createdAt: { __ts: Date.now() } };
  return d;
}

export function buildSeed() {
  const d = {};
  const rand = rng(42);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  d['settings/platform'] = {
    supportWhatsapp: '923001234567',
    supportEmail: 'support@example.com',
    requireApproval: true,
    payments: {
      jazzcash: { enabled: true, title: 'JazzCash', accountName: 'Menu-QR Demo', number: '0300 1234567', extra: '' },
      easypaisa: { enabled: true, title: 'Easypaisa', accountName: 'Menu-QR Demo', number: '0345 7654321', extra: '' },
      bank: { enabled: false, title: 'Bank transfer', accountName: '', number: '', extra: '' },
    },
  };

  DEFAULT_PLANS.forEach(({ id, ...p }) => { d[`plans/${id}`] = p; });

  SEED_USERS.forEach((u) => {
    d[`users/${u.uid}`] = { name: u.name, email: u.email, role: u.role, status: u.status, createdAt: ts(-30) };
  });

  const hours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((k) => [k, { open: true, from: '11:00', to: '23:30' }]));

  const rest = (uid, o) => ({
    ownerId: uid, description: '', logo: '', address: '', brandColor: '', currency: 'Rs.', menuTheme: 'light',
    languageMode: 'en', tableCount: 0, active: true, views: 0, orderClicks: 0, orderCount: 0,
    approval: 'approved', approvedAt: null, marketplaceOn: false, cuisines: [], city: '', area: '', coverImage: '', ratingSum: 0, ratingCount: 0, mpClicks: 0, featured: false, acceptingOrders: true, orderTypes: { dinein: true, takeaway: true, delivery: false },
    taxPercent: 0, servicePercent: 0, deliveryFee: 0, freeDeliveryAbove: 0, minOrder: 0, prepTime: 20, hoursEnabled: false, hours,
    ...o,
  });

  d['restaurants/demo-1'] = rest('demo-1', {
    name: 'Dera Cafe', slug: 'dera-cafe', description: 'Burgers, fries and cold drinks', address: 'Clifton, Karachi',
    phone: '03001234567', languageMode: 'both', tableCount: 6, planId: 'premium', paidUntil: ts(20),
    views: 1284, orderClicks: 23, createdAt: ts(-30), approvedAt: ts(-30),
    orderTypes: { dinein: true, takeaway: true, delivery: true }, taxPercent: 5, deliveryFee: 150, freeDeliveryAbove: 2000, minOrder: 300, prepTime: 20,
    marketplaceOn: true, cuisines: ['Burgers', 'Fast food', 'Cafe'], city: 'Karachi', area: 'Clifton', mpClicks: 41,
  });
  d['restaurants/u-3'] = rest('u-3', {
    name: 'Karachi Biryani House', slug: 'karachi-biryani-house', phone: '03211234567', planId: 'basic', paidUntil: null,
    views: 12, createdAt: ts(-3), approvedAt: ts(-3), marketplaceOn: true, cuisines: ['Biryani'], city: 'Karachi', area: 'Saddar',
  });
  d['restaurants/u-4'] = rest('u-4', {
    name: 'Lahori Chargha', slug: 'lahori-chargha', phone: '03331234567', planId: 'premium', paidUntil: ts(200),
    views: 540, orderClicks: 96, orderCount: 212, createdAt: ts(-120), approvedAt: ts(-120),
    marketplaceOn: true, cuisines: ['BBQ', 'Karahi'], city: 'Lahore', area: 'Gulberg', ratingSum: 846, ratingCount: 180, mpClicks: 120, featured: true,
  });
  d['restaurants/u-5'] = rest('u-5', {
    name: 'Old Tea Stall', slug: 'old-tea-stall', phone: '03451234567', planId: 'basic', paidUntil: ts(-5),
    views: 70, createdAt: ts(-60), approvedAt: ts(-60),
  });
  d['restaurants/u-6'] = rest('u-6', {
    name: 'Faisal Shawarma', slug: 'faisal-shawarma', phone: '03121234567', address: 'Gulberg, Lahore', planId: 'basic', paidUntil: null,
    approval: 'pending', createdAt: ts(-0.2),
  });
  d['restaurants/u-7'] = rest('u-7', {
    name: 'Cafe Zameen', slug: 'cafe-zameen', phone: '03021234567', planId: 'basic', paidUntil: null,
    approval: 'rejected', rejectReason: 'This looks like a duplicate of an existing registration.', createdAt: ts(-6),
  });

  /* ---- menu for Dera Cafe ---- */
  const cats = [['burgers', 'Burgers', 'برگر', '🍔'], ['sides', 'Sides', 'سائیڈز', '🍟'], ['drinks', 'Drinks', 'مشروبات', '🥤'], ['specials', 'Pizza, Biryani & Deals', 'خصوصی ڈشز', '🍕']];
  cats.forEach(([id, name, nameUr, emoji], i) => {
    d[`restaurants/demo-1/categories/${id}`] = { name, nameUr, emoji, order: i + 1, createdAt: ts(-30) };
  });

  const items = [
        ['demo-pizza', 'specials', 'Signature Pizza', 'اسپیشل پیزا', 'Choose your size, flavour, crust and extras', 1100, {
          optionGroups: [
            { id: 'pizza-size', name: 'Size', nameUr: 'سائز', required: true, min: 1, max: 1, priceMode: 'absolute', options: [
              { id: 'pizza-small', name: 'Small', nameUr: 'چھوٹا', price: 1100 },
              { id: 'pizza-medium', name: 'Medium', nameUr: 'درمیانہ', price: 1450 },
              { id: 'pizza-large', name: 'Large', nameUr: 'بڑا', price: 1850 },
            ] },
            { id: 'pizza-flavour', name: 'Flavour', nameUr: 'فلیور', required: true, min: 1, max: 1, priceMode: 'delta', halfAndHalf: true, options: [
              { id: 'flavour-tikka', name: 'Tikka', nameUr: 'تکہ', price: 150 },
              { id: 'flavour-fajita', name: 'Fajita', nameUr: 'فجیتا', price: 200 },
              { id: 'flavour-cheese', name: 'Cheese Lover', nameUr: 'چیز لوور', price: 250 },
            ] },
            { id: 'pizza-crust', name: 'Crust', nameUr: 'کرسٹ', required: false, min: 0, max: 1, priceMode: 'delta', options: [
              { id: 'crust-thin', name: 'Thin crust', nameUr: 'تھِن کرسٹ', price: 0 },
              { id: 'crust-stuffed', name: 'Stuffed crust', nameUr: 'اسٹفڈ کرسٹ', price: 180 },
            ] },
            { id: 'pizza-extras', name: 'Extras', nameUr: 'اضافی چیزیں', required: false, min: 0, max: 0, priceMode: 'delta', options: [
              { id: 'extra-cheese', name: 'Extra cheese', nameUr: 'اضافی چیز', price: 120 },
              { id: 'extra-olives', name: 'Olives', nameUr: 'زیتون', price: 80 },
            ] },
          ],
        }],
        ['demo-biryani', 'specials', 'Chicken Biryani', 'چکن بریانی', 'Aromatic basmati rice with chicken', 420, {
          optionGroups: [{ id: 'biryani-size', name: 'Portion', nameUr: 'پورشن', required: true, min: 1, max: 1, priceMode: 'absolute', options: [
            { id: 'biryani-half', name: 'Half plate', nameUr: 'آدھی پلیٹ', price: 420 },
            { id: 'biryani-full', name: 'Full plate', nameUr: 'فل پلیٹ', price: 760 },
          ] }],
        }],
        ['demo-family-deal', 'specials', 'Family Deal', 'فیملی ڈیل', 'A feast for the whole family', 2490, {
          isDeal: true,
          dealSteps: [
            { id: 'deal-side', title: 'Choose 1 side', required: true, min: 1, max: 1, options: [
              { id: 'deal-fries', name: 'Masala fries', price: 0 },
              { id: 'deal-rings', name: 'Onion rings', price: 50 },
            ] },
            { id: 'deal-drinks', title: 'Choose 2 drinks', required: true, min: 2, max: 2, options: [
              { id: 'deal-cola', name: 'Cola', price: 0 },
              { id: 'deal-lime', name: 'Fresh lime', price: 0 },
              { id: 'deal-coffee', name: 'Cold coffee', price: 100 },
            ] },
          ],
        }],
    ['zinger', 'burgers', 'Zinger Stack', 'زنگر اسٹیک', 'Crispy chicken, lettuce, house sauce', 690, { popular: true }],
    ['smash', 'burgers', 'Beef Smash Burger', 'بیف سمیش برگر', 'Two smashed patties, cheddar, pickles', 850, { variants: [{ name: 'Single', price: 850 }, { name: 'Double', price: 1190 }] }],
    ['cheese', 'burgers', 'Classic Cheese Burger', 'کلاسک چیز برگر', 'Grilled patty with melted cheese', 590, {}],
    ['combo', 'burgers', 'Family Combo', 'فیملی کومبو', '2 burgers, 2 fries and 4 drinks', 2490, { isDeal: true }],
    ['fries', 'sides', 'Masala Fries', 'مصالحہ فرائز', 'Spicy seasoned fries', 320, {}],
    ['garlic', 'sides', 'Garlic Mayo Fries', '', 'Fries with creamy garlic dip', 380, {}],
    ['rings', 'sides', 'Onion Rings', 'پیاز کے رنگ', 'Crunchy battered rings', 350, { available: false }],
    ['mint', 'drinks', 'Mint Margarita', 'منٹ مارگریٹا', 'Fresh mint and lemon', 280, { variants: [{ name: 'Regular', price: 280 }, { name: 'Large', price: 380 }] }],
    ['coffee', 'drinks', 'Cold Coffee', 'کولڈ کافی', 'Blended with ice cream', 420, { popular: true }],
    ['lime', 'drinks', 'Fresh Lime', 'فریش لائم', '', 220, {}],
  ];
  items.forEach(([id, categoryId, name, nameUr, description, price, extra], i) => {
    d[`restaurants/demo-1/items/${id}`] = {
      name, nameUr, description, descriptionUr: '', price, categoryId, image: '', available: true, popular: false, isDeal: false,
      variants: [], order: i + 1, createdAt: ts(-30), ...extra,
    };
  });

  /* ---- coupons ---- */
  d['restaurants/demo-1/coupons/WELCOME10'] = { code: 'WELCOME10', type: 'percent', value: 10, minOrder: 500, maxDiscount: 300, usageLimit: 0, used: 18, expiresAt: null, active: true, createdAt: ts(-20) };
  d['restaurants/demo-1/coupons/EID100'] = { code: 'EID100', type: 'fixed', value: 100, minOrder: 800, maxDiscount: 0, usageLimit: 50, used: 7, expiresAt: ts(30), active: true, createdAt: ts(-5) };

  /* ---- more demo restaurants so the marketplace looks alive ---- */
  const more = [
    ['m-1', 'Pizza Corner', 'pizza-corner', 'advance', ['Pizza', 'Fast food'], 'Karachi', 'Gulshan', 252, 64, 88, '🍕', 'Wood-fired pizza and garlic bread'],
    ['m-2', 'Sultan BBQ Grill', 'sultan-bbq-grill', 'premium', ['BBQ', 'Karahi'], 'Lahore', 'DHA', 598, 130, 240, '🍖', 'Charcoal tikka, malai boti and naan'],
    ['m-3', 'Chai Wala Cafe', 'chai-wala-cafe', 'advance', ['Cafe', 'Breakfast'], 'Islamabad', 'F-7', 106, 22, 40, '☕', 'Doodh patti, paratha and desi breakfast'],
    ['m-4', 'Dragon Wok', 'dragon-wok', 'advance', ['Chinese'], 'Karachi', 'Bahadurabad', 187, 48, 70, '🥡', 'Chowmein, manchurian and soup'],
    ['m-5', 'Sweet Tooth', 'sweet-tooth', 'basic', ['Desserts', 'Beverages'], 'Karachi', 'Clifton', 136, 31, 22, '🍰', 'Cakes, waffles and shakes'],
  ];
  more.forEach(([id, name, slug, planId, cuisines, city, area, sum, count, orders, emoji, description], i) => {
    d[`restaurants/${id}`] = rest(id, {
      name, slug, planId, cuisines, city, area, description, phone: '03001230000', paidUntil: ts(40 + i * 10), createdAt: ts(-60 + i * 9), approvedAt: ts(-60 + i * 9),
      marketplaceOn: true, ratingSum: sum, ratingCount: count, orderCount: orders, views: 200 + i * 50, mpClicks: 20 + i * 9,
      orderTypes: { dinein: true, takeaway: true, delivery: planId !== 'basic' }, deliveryFee: 120, prepTime: 25, taxPercent: 5,
      ...(planId === 'basic' ? { marketplaceOverride: 'allow' } : {}),
    });
    d[`restaurants/${id}/categories/main`] = { name: 'Favourites', nameUr: '', emoji, order: 1, createdAt: ts(-30) };
    [['Signature special', 780], ['House classic', 560], ['Combo for two', 1450], ['Cold drink', 150]].forEach(([n, price], k) => {
      d[`restaurants/${id}/items/i${k + 1}`] = { name: n, nameUr: '', description: description, descriptionUr: '', price, categoryId: 'main', image: '', available: true, popular: k === 0, isDeal: k === 2, variants: [], order: k + 1, createdAt: ts(-30) };
    });
  });

  /* ---- orders: 14 days of history + a few live ones ---- */
  const sellable = items.filter((i) => i[6].available !== false && !i[6].isDeal);
  const names = ['Ahmed', 'Sara', 'Hassan', 'Ayesha', 'Zain', 'Maryam', 'Omar', 'Hira', 'Fahad', 'Noor', 'Bilal', 'Iqra'];
  const reviews = ['Great taste and quick service.', 'Burger was juicy, fries a bit cold.', 'Loved the cold coffee!', 'Will order again.', 'Delivery took a little long but food was hot.'];
  let n = 0;
  const makeOrder = (createdMs, status, statusAgeMin) => {
    const lines = [];
    const count = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      const it = pick(sellable);
      const v = it[6].variants?.length ? pick(it[6].variants) : null;
      lines.push({ name: it[2], variant: v ? v.name : '', price: v ? v.price : it[5], qty: 1 + Math.floor(rand() * 2) });
    }
    const r = rand();
    const type = r < 0.55 ? 'dinein' : r < 0.8 ? 'takeaway' : 'delivery';
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const useCoupon = rand() < 0.12 && subtotal >= 500;
    const discount = useCoupon ? Math.min(300, Math.round(subtotal * 0.1)) : 0;
    const tax = Math.round((subtotal - discount) * 0.05);
    const deliveryFee = type === 'delivery' && subtotal < 2000 ? 150 : 0;
    const id = `o${++n}`;
    const o = {
      number: `${'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.floor(rand() * 23)]}${Math.floor(1000 + rand() * 8999)}`,
      type, table: type === 'dinein' ? String(1 + Math.floor(rand() * 6)) : '', customerName: pick(names),
      phone: type === 'dinein' ? '' : `03${Math.floor(100000000 + rand() * 899999999)}`,
      address: type === 'delivery' ? 'House 14, Street 6, DHA Phase 5, Karachi' : '', note: '',
      items: lines, subtotal, discount, couponCode: useCoupon ? 'WELCOME10' : '', service: 0, tax, deliveryFee,
      total: subtotal - discount + tax + deliveryFee, currency: 'Rs.', status, createdAt: tsMs(createdMs), updatedAt: tsMs(createdMs + (statusAgeMin || 20) * MIN),
    };
    if (status === 'completed' && rand() < 0.55) {
      o.rating = rand() < 0.65 ? 5 : rand() < 0.6 ? 4 : 3;
      if (rand() < 0.5) o.review = pick(reviews);
    }
    if (status === 'cancelled') o.cancelReason = 'Item not available';
    d[`restaurants/demo-1/orders/${id}`] = o;
  };

  const now = Date.now();
  for (let day = 14; day >= 0; day--) {
    const base = new Date(now - day * DAY);
    const perDay = 4 + Math.floor(rand() * 7) + (base.getDay() === 5 || base.getDay() === 6 ? 4 : 0);
    for (let k = 0; k < perDay; k++) {
      const hr = rand() < 0.5 ? 12 + Math.floor(rand() * 3) : 19 + Math.floor(rand() * 4);
      const at = new Date(base); at.setHours(hr, Math.floor(rand() * 60), 0, 0);
      if (at.getTime() > now - 40 * MIN) continue; // keep recent minutes for the live orders below
      makeOrder(at.getTime(), rand() < 0.06 ? 'cancelled' : 'completed');
    }
  }
  makeOrder(now - 4 * MIN, 'new');
  makeOrder(now - 9 * MIN, 'new');
  makeOrder(now - 17 * MIN, 'preparing');
  makeOrder(now - 28 * MIN, 'ready');
  d['restaurants/demo-1'].orderCount = n;
  const rated = Object.entries(d).filter(([k, v]) => k.startsWith('restaurants/demo-1/orders/') && v.rating).map(([, v]) => v.rating);
  d['restaurants/demo-1'].ratingSum = rated.reduce((a, b) => a + b, 0);
  d['restaurants/demo-1'].ratingCount = rated.length;

  /* ---- subscription payments ---- */
  d['payments/pay-1'] = {
    restaurantId: 'u-4', ownerId: 'u-4', restaurantName: 'Lahori Chargha', ownerEmail: 'chargha@demo.com', planId: 'premium',
    planName: 'Premium', period: 'yearly', amount: 50000, method: 'jazzcash', txnId: 'TID771204', sender: '03331234567', note: '',
    screenshot: shot('JazzCash', 'Rs. 50,000', 'TID771204'), status: 'approved', createdAt: ts(-120), reviewedAt: ts(-119),
  };
  d['payments/pay-2'] = {
    restaurantId: 'demo-1', ownerId: 'demo-1', restaurantName: 'Dera Cafe', ownerEmail: 'demo@demo.com', planId: 'premium',
    planName: 'Premium', period: 'monthly', amount: 5000, method: 'easypaisa', txnId: 'TID650011', sender: '03001234567', note: '',
    screenshot: shot('Easypaisa', 'Rs. 5,000', 'TID650011'), status: 'approved', createdAt: ts(-10), reviewedAt: ts(-10),
  };
  d['payments/pay-3'] = {
    restaurantId: 'u-3', ownerId: 'u-3', restaurantName: 'Karachi Biryani House', ownerEmail: 'biryani@demo.com', planId: 'advance',
    planName: 'Advance', period: 'monthly', amount: 2500, method: 'jazzcash', txnId: 'TID882913', sender: '03211234567', note: 'Please activate today',
    screenshot: shot('JazzCash', 'Rs. 2,500', 'TID882913'), status: 'pending', createdAt: ts(-0.1),
  };

  /* ---- activity log ---- */
  [
    ['approve', 'Approved registration of Karachi Biryani House', -3],
    ['payment', 'Approved payment Rs. 5,000 from Dera Cafe (Premium, monthly)', -10],
    ['reject', 'Rejected registration of Cafe Zameen: duplicate registration', -6],
    ['plan', 'Changed price of Advance plan', -14],
  ].forEach(([type, text, off], i) => { d[`activity/a${i + 1}`] = { type, text, by: 'aushdynamics@gmail.com', at: ts(off) }; });

  return d;
}
