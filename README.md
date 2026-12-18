# AUHS-MENU by AUHS Dynamics: QR menu SaaS (React + Firebase)

Runs in **local demo mode** by default (no Firebase needed, data lives in the browser). Connect Firebase later without changing code.

## Run
```
npm install
npm run dev
```

## Demo accounts (local mode)
| Role | Email | Password |
|---|---|---|
| Super admin | admin@demo.com | admin123 |
| Restaurant (Premium, with orders) | demo@demo.com | demo123 |
| Trial / Premium / Expired | biryani@, chargha@, tea@demo.com | demo123 |
| Waiting for approval | faisal@demo.com | demo123 |
| Rejected | zameen@demo.com | demo123 |

Customer menu: `/r/dera-cafe` (add `?t=4` for table 4). "Reset all demo data" is on the login page.

## What is new in v3
- **Marketplace** at `/explore`: customers browse restaurants, filter by cuisine, city, open now, delivery and rating, save favourites, then order from the restaurant they pick. The order goes to that restaurant's dashboard only.
- **Who is listed**: plans with the `marketplace` feature (Advance and Premium by default, editable in Plans). Super admin can *Always allow* (free gift) or *Block* any restaurant, and *Feature* it, from Restaurants > Manage. Owners switch listing on or off in their Marketplace page, which also has the direct menu link for customers who do not need the marketplace.
- **Ranking**: Featured first, then higher plan, then rating (a few ratings are averaged toward 4.0 so one 5-star vote cannot beat 200 ratings), then orders.
- **Payment proof**: restaurants must attach a payment screenshot when paying; transaction ID is optional. Super admin sees the screenshot next to each payment.
- **AUHS Dynamics branding**: company name, tagline, website and logo are editable in Super admin > Settings (built-in AUHS logo is the default). Product logo is editable too.
- **Delete demo data** button (Super admin > Settings, local demo mode): permanently removes all demo restaurants, orders, payments and logins. After that only the super admin login (admin@demo.com / admin123) remains.

## What was new in v2
- **Approval flow**: restaurants register themselves, the request appears in Super admin > Requests, and they cannot log in until approved (or rejected with a reason). Turn it off in Super admin > Settings.
- **Live orders**: customers order from the menu (dine-in, takeaway, delivery), restaurants get a live board with sound, KOT printing, reject-with-reason and CSV export.
- **Configurable item options**: menu items can have `optionGroups` (absolute/full prices or delta/extras, Urdu labels, availability, min/max selection, and half-and-half) and deals can have `dealSteps`. Legacy `variants` remain readable; they are normalized in memory into a required absolute Size group, with the first available size preselected. Nothing is written during migration; an owner edit saves the new group structure while keeping legacy fields compatible. Groups are available on Advance and Premium; Basic retains simple variants.
- **WhatsApp order receiver**: with `whatsappOrder`, each new order is saved to the restaurant dashboard first and then opens a prefilled WhatsApp message to the configured receiver number(s). The message can include option snapshots, the full bill, customer details, address/table, note and tracker link. With multiple receivers the guest chooses a recipient. This “Customer sends” mode is free and requires the guest to confirm/send in WhatsApp; it does not silently deliver messages.
- **WhatsApp settings**: Settings > Order alerts stores `waOnOrder`, up to three `waNumbers` and `waMessage` field preferences. If `waNumbers` is empty, the primary restaurant `phone` is used. “Automatic · Needs setup” is shown but disabled; sending via the WhatsApp Business Cloud API is not enabled.
- **Order tracking** page for customers, plus ratings after completion.
- **Coupons**, **analytics**, **opening hours**, **pause orders**, tax / service / delivery fee settings, dark customer menu, printable invoices.
- Super admin: activity log, renewal reminders with WhatsApp, broadcast notice.
- Plan feature flags: bilingual, whatsappOrder, liveOrders, delivery, tableQr, deals, variants, optionGroups, coupons, reviews, customTheme, analytics, removeBranding, prioritySupport. All editable in Super admin > Plans.
- 3D interface: parallax hero, tilt cards, pressable buttons, rotating QR cube.

## Connect Firebase
1. Create a Firebase project, enable **Email/Password** auth and **Firestore**.
2. Copy `.env.example` to `.env`, fill the keys and set `VITE_BACKEND=firebase`.
3. Publish `firestore.rules` (Firestore > Rules).
4. Sign up once, then in Firestore set your `users/{uid}` document to `role: "superadmin"` and `status: "approved"`.
5. `npm run build` and deploy (Firebase Hosting, Vercel, Netlify).

## Firebase rules
`firestore.rules` is ready to publish. Highlights: restaurants cannot log in or edit anything until approved; owners cannot change their plan, approval, featured flag or marketplace override; customers can only create valid orders for approved, active restaurants; public updates are limited to counters (+1) and one rating per completed order; payments need a screenshot; activity log and user list are super admin only.
The marketplace list query is `where('marketplaceOn','==',true)`. If Firestore asks for an index, open the link in the console error.

Order creation rules limit orders to 40 items, validate basic item snapshots and require non-negative numeric totals. Firestore Security Rules cannot recompute option prices or totals from the current menu. For tamper-resistant pricing, order validation and recalculation should ideally happen in a trusted Cloud Function before accepting/confirming the order.

## WhatsApp automatic delivery (future setup)

The `functions/index.js` file is a non-active Cloud Function skeleton only. To implement automatic delivery, configure a Meta Business account and WhatsApp Business Cloud API phone number, create and get approval for an appropriate message template, store the access token as a Google Secret Manager secret (never in Firestore or browser code), and enable a Firestore `onDocumentCreated` trigger for `restaurants/{rid}/orders/{oid}`. The function should respect `waOnOrder`, `waNumbers` and `waMessage`, make delivery idempotent, and record API outcomes. WhatsApp Business conversations/templates may incur per-message charges under Meta's current pricing; confirm rates for the account and destination before enabling. The current browser-based “Customer sends” flow is not automatic and requires the guest to press Send in WhatsApp.

## Known limits
- Ratings and view counters are updated from the browser (rules limit each update to +1). For tamper-proof numbers use a Cloud Function.
- Images (logos, covers, payment screenshots) are stored inside Firestore documents as compressed images (max about 900 KB each). For heavy use move them to Firebase Storage.
- Order totals are calculated in the browser; for hostile-proof pricing add a Cloud Function.
- Local mode stores plain-text passwords in localStorage (demo only) and is limited to about 5 MB, so keep photos small.
- Payments are manual (customer sends proof, super admin approves).
