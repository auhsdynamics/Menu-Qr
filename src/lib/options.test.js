import test from 'node:test';
import assert from 'node:assert/strict';
import { cartLineKey, initialSelection, normalizeItem, priceLine, selectionChoices, validateSelection } from './options.js';

const pizza = {
  id: 'pizza',
  price: 1000,
  optionGroups: [
    { id: 'size', name: 'Size', required: true, min: 1, max: 1, priceMode: 'absolute', options: [
      { id: 'small', name: 'Small', price: 1000 },
      { id: 'large', name: 'Large', price: 1500 },
    ] },
    { id: 'flavour', name: 'Flavour', required: true, min: 1, max: 1, priceMode: 'delta', halfAndHalf: true, options: [
      { id: 'tikka', name: 'Tikka', price: 100 },
      { id: 'fajita', name: 'Fajita', price: 180 },
      { id: 'sold', name: 'Sold out', price: 50, available: false },
    ] },
    { id: 'extras', name: 'Extras', required: false, min: 0, max: 2, priceMode: 'delta', options: [
      { id: 'cheese', name: 'Extra cheese', price: 90 },
      { id: 'olives', name: 'Olives', price: 40 },
      { id: 'mushroom', name: 'Mushrooms', price: 60 },
    ] },
  ],
};

test('normalizes legacy variants to a required absolute Size group and preselects the first', () => {
  const item = normalizeItem({ id: 'tea', price: 200, variants: [
    { name: 'Regular', price: 200 },
    { name: 'Large', price: 300 },
  ] });
  assert.equal(item.optionGroups.length, 1);
  assert.equal(item.optionGroups[0].name, 'Size');
  assert.equal(item.optionGroups[0].required, true);
  assert.equal(item.optionGroups[0].priceMode, 'absolute');
  assert.deepEqual(initialSelection(item), { 'legacy-size': ['legacy-size-1-regular'] });
  assert.equal(priceLine(item, initialSelection(item)), 200);
});

test('prices absolute groups, delta groups, and half-and-half at the higher option price', () => {
  assert.equal(priceLine(pizza, {
    size: ['large'],
    flavour: { mode: 'halves', left: 'tikka', right: 'fajita' },
    extras: ['cheese', 'olives'],
  }), 1810);
  assert.deepEqual(selectionChoices(pizza, { flavour: { mode: 'halves', left: 'tikka', right: 'fajita' } })[0].options, ['Left half: Tikka', 'Right half: Fajita']);
  const reordered = { ...pizza, optionGroups: [...pizza.optionGroups].reverse() };
  assert.equal(priceLine(reordered, { size: ['large'], flavour: ['tikka'], extras: ['cheese'] }), 1690);
});

test('validates required, bounds, sold-out and unknown option choices per group', () => {
  const missing = validateSelection(pizza, {});
  assert.ok(missing.size.some((error) => error.code === 'required'));
  assert.ok(missing.flavour.some((error) => error.code === 'required'));

  const invalid = validateSelection(pizza, {
    size: ['not-real', 'large'],
    flavour: ['sold'],
    extras: ['cheese', 'olives', 'mushroom'],
  });
  assert.ok(invalid.size.some((error) => error.code === 'unknown_option'));
  assert.ok(invalid.flavour.some((error) => error.code === 'unavailable_option'));
  assert.ok(invalid.extras.some((error) => error.code === 'above_max'));
});

test('requires both halves when half-and-half mode is selected', () => {
  const errors = validateSelection(pizza, {
    size: ['small'],
    flavour: { mode: 'halves', left: 'tikka' },
  });
  assert.ok(errors.flavour.some((error) => error.code === 'half_incomplete'));
});

test('choice snapshots localize option names and half labels', () => {
  const choices = selectionChoices({ ...pizza, optionGroups: [{ ...pizza.optionGroups[1], nameUr: 'ذائقہ', options: [{ id: 'tikka', name: 'Tikka', nameUr: 'تکہ', price: 100 }, { id: 'fajita', name: 'Fajita', nameUr: 'فجیتا', price: 180 }] }] }, {
    flavour: { mode: 'halves', left: 'tikka', right: 'fajita' },
  }, 'ur');
  assert.deepEqual(choices[0], { group: 'ذائقہ', options: ['بایاں حصہ: تکہ', 'دایاں حصہ: فجیتا'] });
});

test('cart line keys are stable regardless of option selection order', () => {
  const a = cartLineKey('pizza', { extras: ['olives', 'cheese'], size: ['large'] });
  const b = cartLineKey('pizza', { size: ['large'], extras: ['cheese', 'olives'] });
  assert.equal(a, b);
  assert.notEqual(a, cartLineKey('pizza', { size: ['small'], extras: ['cheese', 'olives'] }));
});

test('validates deal choices and includes priced deal selections in unit price', () => {
  const deal = {
    id: 'family', price: 2000, isDeal: true,
    dealSteps: [{ id: 'drinks', title: 'Choose 2 drinks', required: true, min: 2, max: 2, options: [
      { id: 'cola', name: 'Cola', price: 0 },
      { id: 'coffee', name: 'Coffee', price: 120 },
    ] }],
  };
  assert.equal(priceLine(deal, { drinks: ['cola', 'coffee'] }), 2120);
  assert.ok(validateSelection(deal, { drinks: ['cola'] }).drinks.some((error) => error.code === 'below_min'));
});
