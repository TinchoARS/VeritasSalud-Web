import { recommend, validAge } from '../lib/recommendations.js';
import { cityName } from '../public/schema.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  const tier = Number(req.query.tier);
  const location = /^\d{1,2}$/.test(String(req.query.aglomerado ?? '')) ? cityName(req.query.aglomerado) : null;
  const age = validAge(req.query.edad);
  if (![1, 2, 3].includes(tier) || !location || !age) {
    return res.status(422).json({ error: 'Revisá tier (1 a 3), aglomerado y edad.' });
  }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
  return res.json({ tier, location, ...recommend({ tier, agglomeration: Number(req.query.aglomerado) }, age) });
}
