const numeric = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const slug = (value) => String(value || 'option')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '') || 'option';

const stableId = (value, fallback) => String(value || fallback);

function normalizeOption(option = {}, index = 0, prefix = 'option') {
  return {
    ...option,
    id: stableId(option.id, `${prefix}-${index + 1}-${slug(option.name)}`),
    name: String(option.name || ''),
    nameUr: String(option.nameUr || ''),
    price: numeric(option.price),
    available: option.available !== false,
  };
}

function normalizeGroup(group = {}, index = 0, prefix = 'group') {
  const id = stableId(group.id, `${prefix}-${index + 1}-${slug(group.name)}`);
  const required = Boolean(group.required);
  const min = Math.max(0, Math.floor(numeric(group.min, required ? 1 : 0)));
  const rawMax = group.max;
  const max = rawMax === '' || rawMax === 0 || rawMax == null
    ? 0
    : Math.max(0, Math.floor(numeric(rawMax)));
  const halfAndHalf = Boolean(group.halfAndHalf) && max === 1 && (rawMax === 1 || rawMax === '1');
  return {
    ...group,
    id,
    name: String(group.name || ''),
    nameUr: String(group.nameUr || ''),
    required,
    min: required ? Math.max(1, min) : min,
    max,
    priceMode: group.priceMode === 'absolute' ? 'absolute' : 'delta',
    ...(halfAndHalf ? { halfAndHalf: true, halfPriceRule: 'higher' } : { halfAndHalf: false }),
    options: (Array.isArray(group.options) ? group.options : []).map((option, i) => normalizeOption(option, i, id)),
  };
}

/** Normalize old menu items in memory; this function never persists its result. */
export function normalizeItem(item = {}) {
  const source = Array.isArray(item.optionGroups) && item.optionGroups.length
    ? item.optionGroups.map((group, i) => normalizeGroup(group, i, 'group'))
    : Array.isArray(item.variants) && item.variants.length
      ? [normalizeGroup({
        id: 'legacy-size',
        name: 'Size',
        required: true,
        min: 1,
        max: 1,
        priceMode: 'absolute',
        options: item.variants.map((variant, i) => ({
          ...variant,
          id: variant.id || `legacy-size-${i + 1}-${slug(variant.name)}`,
          available: variant.available !== false,
        })),
      }, 0, 'legacy')]
      : [];
  const dealSteps = (Array.isArray(item.dealSteps) ? item.dealSteps : []).map((step, index) => {
    const id = stableId(step.id, `deal-step-${index + 1}-${slug(step.title)}`);
    const required = Boolean(step.required);
    const rawMax = step.max;
    return {
      ...step,
      id,
      title: String(step.title || ''),
      required,
      min: Math.max(required ? 1 : 0, Math.floor(numeric(step.min, required ? 1 : 0))),
      max: rawMax === '' || rawMax === 0 || rawMax == null
        ? 0
        : Math.max(0, Math.floor(numeric(rawMax))),
      options: (Array.isArray(step.options) ? step.options : []).map((option, i) => normalizeOption(option, i, id)),
    };
  });
  return { ...item, optionGroups: source, dealSteps };
}

function selectedValue(selection, id) {
  if (!selection || typeof selection !== 'object') return undefined;
  return selection[id];
}

function optionIds(value) {
  if (Array.isArray(value)) return value.map((v) => typeof v === 'object' && v ? v.id : v).filter((v) => v != null).map(String);
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (!value || typeof value !== 'object') return [];
  if (value.mode === 'halves' || value.halfAndHalf) {
    return [value.left, value.right].filter((v) => v != null && v !== '').map((v) => typeof v === 'object' ? String(v.id) : String(v));
  }
  if (Array.isArray(value.options)) return optionIds(value.options);
  if (value.optionId != null) return [String(value.optionId)];
  return [];
}

function halfPair(value) {
  return Boolean(value && !Array.isArray(value) && typeof value === 'object' && (value.mode === 'halves' || value.halfAndHalf));
}

function priceOfGroup(group, value) {
  const ids = optionIds(value);
  const prices = ids.map((id) => group.options.find((option) => option.id === id)?.price).filter(Number.isFinite);
  if (!prices.length) return null;
  if (group.halfAndHalf && halfPair(value)) return Math.max(...prices);
  return group.priceMode === 'absolute' ? prices[0] : prices.reduce((sum, price) => sum + price, 0);
}

/** Returns the price for one item unit, including selected option/deal prices. */
export function priceLine(item, selection = {}) {
  const normalized = normalizeItem(item);
  let price = numeric(normalized.price);
  const groups = [
    ...normalized.optionGroups.filter((group) => group.priceMode === 'absolute'),
    ...normalized.optionGroups.filter((group) => group.priceMode !== 'absolute'),
  ];
  for (const group of groups) {
    const groupPrice = priceOfGroup(group, selectedValue(selection, group.id));
    if (groupPrice == null) continue;
    if (group.priceMode === 'absolute') price = groupPrice;
    else price += groupPrice;
  }
  for (const step of normalized.dealSteps) {
    const ids = optionIds(selectedValue(selection, step.id));
    for (const id of ids) {
      const option = step.options.find((candidate) => candidate.id === id);
      if (option) price += numeric(option.price);
    }
  }
  return Math.max(0, price);
}

function validateChoiceSet({ id, label, options, value, min, max, required, halfAndHalf = false }) {
  const errors = [];
  const ids = optionIds(value);
  const isHalfPair = halfAndHalf && halfPair(value);
  const chosenCount = isHalfPair ? (ids.length === 2 ? 1 : ids.length) : ids.length;
  const optionIdsSet = new Set(options.map((option) => option.id));
  const unknown = ids.filter((optionId) => !optionIdsSet.has(optionId));
  const unavailable = ids.filter((optionId) => options.some((option) => option.id === optionId && option.available === false));

  if (required && chosenCount === 0) errors.push({ code: 'required', message: `Choose ${label}.` });
  if (required && chosenCount > 0 && chosenCount < min) errors.push({ code: 'below_min', message: `Choose at least ${min} option${min === 1 ? '' : 's'} for ${label}.` });
  if (chosenCount < min && !(required && chosenCount === 0)) errors.push({ code: 'below_min', message: `Choose at least ${min} option${min === 1 ? '' : 's'} for ${label}.` });
  if (max > 0 && chosenCount > max) errors.push({ code: 'above_max', message: `Choose no more than ${max} option${max === 1 ? '' : 's'} for ${label}.` });
  if (isHalfPair && ids.length !== 2) errors.push({ code: 'half_incomplete', message: `Choose both halves for ${label}.` });
  if (unknown.length) errors.push({ code: 'unknown_option', optionIds: unknown, message: `A selected option for ${label} is no longer available.` });
  if (unavailable.length) errors.push({ code: 'unavailable_option', optionIds: unavailable, message: `A selected option for ${label} is sold out.` });
  return errors;
}

/** Returns a map of group/step IDs to validation errors. */
export function validateSelection(item, selection = {}) {
  const normalized = normalizeItem(item);
  const errors = {};
  for (const group of normalized.optionGroups) {
    const groupErrors = validateChoiceSet({
      id: group.id,
      label: group.name || 'this option',
      options: group.options,
      value: selectedValue(selection, group.id),
      min: group.min,
      max: group.max,
      required: group.required,
      halfAndHalf: group.halfAndHalf,
    });
    if (groupErrors.length) errors[group.id] = groupErrors;
  }
  for (const step of normalized.dealSteps) {
    const stepErrors = validateChoiceSet({
      id: step.id,
      label: step.title || 'this deal choice',
      options: step.options,
      value: selectedValue(selection, step.id),
      min: step.min,
      max: step.max,
      required: step.required,
    });
    if (stepErrors.length) errors[step.id] = stepErrors;
  }
  return errors;
}

/** Stable cart key: an item's ID plus sorted group/step option IDs. */
export function cartLineKey(itemId, selection = {}) {
  const selected = Object.entries(selection || {}).map(([groupId, value]) => [
    groupId,
    optionIds(value).sort(),
  ]).filter(([, ids]) => ids.length).sort(([a], [b]) => a.localeCompare(b));
  return `${String(itemId)}:${JSON.stringify(selected)}`;
}

/** Preselect the first available option in required groups (including migrated sizes). */
export function initialSelection(item) {
  const normalized = normalizeItem(item);
  const selection = {};
  [...normalized.optionGroups, ...normalized.dealSteps].forEach((group) => {
    if (group.required && group.min > 0) {
      const available = group.options.filter((option) => option.available !== false);
      if (group.halfAndHalf) selection[group.id] = [available[0]?.id].filter(Boolean);
      else selection[group.id] = available.slice(0, group.min).map((option) => option.id);
    }
  });
  return selection;
}

/** Snapshot human-readable choices so old orders remain understandable after menu edits. */
export function selectionChoices(item, selection = {}, language = 'en') {
  const normalized = normalizeItem(item);
  return [...normalized.optionGroups, ...normalized.dealSteps].flatMap((group) => {
    const value = selectedValue(selection, group.id);
    const half = group.halfAndHalf && halfPair(value) ? value : null;
    const localizedName = (option) => language === 'ur' && option.nameUr ? option.nameUr : option.name;
    const names = half
      ? [[language === 'ur' ? 'بایاں حصہ' : 'Left half', half.left], [language === 'ur' ? 'دایاں حصہ' : 'Right half', half.right]].map(([label, id]) => {
        const option = group.options.find((candidate) => candidate.id === String(id));
        return option ? `${label}: ${localizedName(option)}` : '';
      }).filter(Boolean)
      : optionIds(value).map((id) => group.options.find((option) => option.id === id)).filter(Boolean).map((option) => `${language === 'ur' && group.nameUr ? group.nameUr : (group.name || group.title || '')}: ${localizedName(option)}`);
    const groupName = language === 'ur' && group.nameUr ? group.nameUr : (group.name || group.title || '');
    return names.length ? [{ group: groupName, options: names }] : [];
  });
}
