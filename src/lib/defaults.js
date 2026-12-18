// Everything in here is only a FALLBACK. The super admin can change all of it
// from the admin panel (Plans + Platform settings) and it is stored in Firestore.

export const DEFAULT_SETTINGS = {
  appName: 'Menu-QR',
  tagline: 'Digital menus for restaurants and cafes',
  heroTitle: 'Your menu on every table, one scan away.',
  heroSubtitle:
    'Put your whole menu on a QR code. Change a price in seconds, mark an item sold out, and take orders on WhatsApp. No app for your guests to install.',
  brandColor: '#e4572e',
  appLogo: '',
  companyName: 'AUHS Dynamics',
  companyTagline: 'Software that moves business forward',
  companyLogo: '',
  companyWebsite: '',
  marketplaceEnabled: true,
  cuisines: ['BBQ', 'Biryani', 'Karahi', 'Fast food', 'Burgers', 'Pizza', 'Chinese', 'Cafe', 'Desserts', 'Beverages', 'Breakfast', 'Seafood'],
  currency: 'Rs.',
  siteUrl: '',
  supportWhatsapp: '',
  supportEmail: '',
  trialDays: 14,
  allowSignup: true,
  requireApproval: true,
  broadcastOn: false,
  broadcast: '',
  defaultPlanId: 'basic',
  announcementOn: false,
  announcement: '',
  payments: {
    jazzcash: { enabled: true, title: 'JazzCash', accountName: '', number: '', extra: '' },
    easypaisa: { enabled: true, title: 'Easypaisa', accountName: '', number: '', extra: '' },
    bank: { enabled: false, title: 'Bank transfer', accountName: '', number: '', extra: '' },
  },
};

export function mergeSettings(stored = {}) {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    payments: {
      jazzcash: { ...DEFAULT_SETTINGS.payments.jazzcash, ...(stored.payments?.jazzcash || {}) },
      easypaisa: { ...DEFAULT_SETTINGS.payments.easypaisa, ...(stored.payments?.easypaisa || {}) },
      bank: { ...DEFAULT_SETTINGS.payments.bank, ...(stored.payments?.bank || {}) },
    },
  };
}

// Feature switches a plan can turn on or off
export const FEATURES = [
  { key: 'bilingual', label: 'Urdu + English menu' },
  { key: 'marketplace', label: 'Listed on the restaurant marketplace' },
  { key: 'whatsappOrder', label: 'WhatsApp ordering' },
  { key: 'liveOrders', label: 'Online ordering with live orders board' },
  { key: 'delivery', label: 'Takeaway and delivery orders' },
  { key: 'tableQr', label: 'Table-wise QR codes' },
  { key: 'deals', label: 'Deals and offers section' },
  { key: 'variants', label: 'Item sizes and variants' },
  { key: 'optionGroups', label: 'Advanced item options and deal choices' },
  { key: 'coupons', label: 'Discount coupons' },
  { key: 'reviews', label: 'Customer ratings and reviews' },
  { key: 'customTheme', label: 'Custom brand color and dark menu' },
  { key: 'analytics', label: 'Sales analytics and insights' },
  { key: 'removeBranding', label: 'Remove "Powered by" badge' },
  { key: 'prioritySupport', label: 'Priority support' },
];

// Numeric limits a plan can set. -1 means unlimited.
export const LIMITS = [
  { key: 'maxCategories', label: 'Categories', noun: 'categories' },
  { key: 'maxItems', label: 'Menu items', noun: 'menu items' },
  { key: 'maxTables', label: 'Table QR codes', noun: 'table QR codes' },
];

export function limitText(plan, key) {
  const def = LIMITS.find((l) => l.key === key);
  const v = plan?.limits?.[key] ?? 0;
  if (v === -1) return `Unlimited ${def.noun}`;
  if (v === 0) return null;
  return `Up to ${v} ${def.noun}`;
}

export const DEFAULT_PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    tagline: 'For a small cafe getting its first QR menu.',
    priceMonthly: 1000,
    priceYearly: 10000,
    popular: false,
    active: true,
    order: 1,
    limits: { maxCategories: 8, maxItems: 40, maxTables: 0 },
    features: {
      bilingual: true,
      marketplace: false,
      whatsappOrder: false,
      liveOrders: false,
      delivery: false,
      tableQr: false,
      deals: false,
      variants: true,
      optionGroups: false,
      coupons: false,
      reviews: false,
      customTheme: false,
      analytics: false,
      removeBranding: false,
      prioritySupport: false,
    },
  },
  {
    id: 'advance',
    name: 'Advance',
    tagline: 'For busy restaurants that take orders on WhatsApp.',
    priceMonthly: 2500,
    priceYearly: 25000,
    popular: true,
    active: true,
    order: 2,
    limits: { maxCategories: 20, maxItems: 150, maxTables: 20 },
    features: {
      bilingual: true,
      marketplace: true,
      whatsappOrder: true,
      liveOrders: true,
      delivery: true,
      tableQr: true,
      deals: true,
      variants: true,
      optionGroups: true,
      coupons: true,
      reviews: false,
      customTheme: true,
      analytics: false,
      removeBranding: false,
      prioritySupport: false,
    },
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline: 'No limits, your branding, priority help.',
    priceMonthly: 5000,
    priceYearly: 50000,
    popular: false,
    active: true,
    order: 3,
    limits: { maxCategories: -1, maxItems: -1, maxTables: -1 },
    features: {
      bilingual: true,
      marketplace: true,
      whatsappOrder: true,
      liveOrders: true,
      delivery: true,
      tableQr: true,
      deals: true,
      variants: true,
      optionGroups: true,
      coupons: true,
      reviews: true,
      customTheme: true,
      analytics: true,
      removeBranding: true,
      prioritySupport: true,
    },
  },
];

export const NEW_PLAN_TEMPLATE = {
  name: 'New plan',
  tagline: '',
  priceMonthly: 0,
  priceYearly: 0,
  popular: false,
  active: false,
  order: 99,
  limits: { maxCategories: 10, maxItems: 50, maxTables: 0 },
  features: Object.fromEntries(FEATURES.map((f) => [f.key, false])),
};
