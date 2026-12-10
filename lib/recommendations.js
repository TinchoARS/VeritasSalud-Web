import catalog from './plans.json' with { type: 'json' };
import { ageRange, extraGroup } from '../public/schema.js';

const groupsByTier = new Map();

// Segmento del modelo → rango de precio del catálogo: el 1 ve planes de entrada; el 2 y el 3, intermedios
// (al 3 la página además le ofrece elegir extras).
export const priceRangeOf = tier => (Number(tier) === 1 ? 1 : 2);

// Extras del catálogo para un tier, de los más comunes a los menos.
function tierExtras(tier) {
  if (!groupsByTier.has(tier)) {
    const count = new Map();
    for (const { rates, extras } of catalog.plans) {
      if (!rates.some(([level]) => level === priceRangeOf(tier))) continue;
      for (const group of new Set(extras.map(extraGroup))) count.set(group, (count.get(group) ?? 0) + 1);
    }
    groupsByTier.set(tier, [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([group]) => group));
  }
  return groupsByTier.get(tier);
}

export function validAge(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d{1,3}$/.test(String(value))) return null;
  const age = Number(value);
  return age >= ageRange[0] && age <= ageRange[1] ? age : null;
}

export function recommend({ tier, agglomeration }, age) {
  if (!agglomeration) return { state: 'missing-location' };
  if (!age) return { state: 'needs-age' };

  const options = catalog.plans.flatMap(({ provider, name, rates, extras }) => {
    const matched = rates.filter(([level, from, to, , , areas]) =>
      level === priceRangeOf(tier) && age >= from && age <= to && areas.includes(agglomeration)
    );
    if (!matched.length) return [];
    const prices = matched.map(rate => rate[3]);
    return [{
      provider, name, extras, minPrice: Math.min(...prices), maxPrice: Math.max(...prices),
      copay: matched.some(rate => rate[4])
    }];
  }).sort((a, b) => a.minPrice - b.minPrice || a.provider.localeCompare(b.provider, 'es') || a.name.localeCompare(b.name, 'es'));
  return { state: options.length ? 'available' : 'empty', period: catalog.period, age, options, extraGroups: tierExtras(tier) };
}
