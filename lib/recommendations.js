import catalog from './plans.json' with { type: 'json' };
import { ageRange } from '../public/schema.js';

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
      level === tier && age >= from && age <= to && areas.includes(agglomeration)
    );
    if (!matched.length) return [];
    const prices = matched.map(rate => rate[3]);
    return [{
      provider, name, extras, minPrice: Math.min(...prices), maxPrice: Math.max(...prices),
      copay: matched.some(rate => rate[4])
    }];
  }).sort((a, b) => a.minPrice - b.minPrice || a.provider.localeCompare(b.provider, 'es') || a.name.localeCompare(b.name, 'es'));
  return { state: options.length ? 'available' : 'empty', period: catalog.period, age, options };
}
