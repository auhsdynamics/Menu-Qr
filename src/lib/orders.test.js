import test from 'node:test';
import assert from 'node:assert/strict';
import { calcTotals, orderWhatsAppMessage, orderWhatsAppUrl } from './orders.js';

const sample = {
  number: '7ZMW', type: 'delivery', customerName: 'Ali', phone: '0300 1234567', address: 'House 14, Street 6, Karachi', note: 'Less spicy please', currency: 'Rs.',
  items: [
    { qty: 1, name: 'Pizza', unitPrice: 1450, choices: [{ group: 'Options', options: ['Medium', 'Half Tikka', 'half Fajita', 'Stuffed crust', 'Extra cheese'] }] },
    { qty: 2, name: 'Chicken Biryani', unitPrice: 650, choices: [{ group: 'Options', options: ['Full plate', 'Medium spicy'] }] },
  ],
  subtotal: 2750, discount: 275, couponCode: 'WELCOME10', service: 0, tax: 138, deliveryFee: 120, total: 2733,
};

const rest = { id: 'restaurant-1', name: 'Dera Cafe', currency: 'Rs.', phone: '03001234567' };

test('WhatsApp message includes option snapshots and full bill', () => {
  const message = orderWhatsAppMessage(sample, rest, { restaurantId: rest.id, orderId: 'order-1', origin: 'https://menu.example' });
  assert.match(message, /\*New order #7ZMW\*/);
  assert.match(message, /Pizza \(Medium, Half Tikka, half Fajita, Stuffed crust, Extra cheese\)/);
  assert.match(message, /Discount \(WELCOME10\): -Rs\. 275/);
  assert.match(message, /Delivery: Rs\. 120/);
  assert.match(message, /\*Total: Rs\. 2,733\*/);
  assert.match(message, /Order page: https:\/\/menu\.example\/track\/restaurant-1\/order-1/);
});

test('WhatsApp message options suppress selected sections', () => {
  const message = orderWhatsAppMessage(sample, rest, { items: false, bill: false, customer: false, address: false, note: false, link: false });
  assert.doesNotMatch(message, /\*Items\*/);
  assert.doesNotMatch(message, /Subtotal|Total:|Name:|Phone:|Address:|Table|Note:|Order page:/);
  assert.match(message, /Delivery/);
});

test('WhatsApp URL normalizes Pakistan mobile numbers', () => {
  const url = orderWhatsAppUrl(sample, rest, { number: '0300 1234567' });
  assert.match(url, /^https:\/\/wa\.me\/923001234567\?text=/);
  assert.match(decodeURIComponent(url), /New order #7ZMW/);
});

test('long WhatsApp orders stay around 1500 characters and retain totals', () => {
  const large = { ...sample, items: Array.from({ length: 40 }, (_, i) => ({ qty: 2, name: `Very long item name ${i} `.repeat(8), unitPrice: 9999 })) };
  const message = orderWhatsAppMessage(large, rest, { restaurantId: rest.id, orderId: 'big-order', origin: 'https://menu.example' });
  assert.ok(message.length <= 1500);
  assert.match(message, /\*Total: Rs\. 2,733\*/);
});

test('calcTotals accepts unitPrice snapshots and legacy price fields', () => {
  const totals = calcTotals({ lines: [{ qty: 2, unitPrice: 300 }, { qty: 1, price: 250 }], rest: {}, type: 'takeaway' });
  assert.equal(totals.subtotal, 850);
  assert.equal(totals.total, 850);
});
