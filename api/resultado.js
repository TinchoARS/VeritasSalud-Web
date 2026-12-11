import { recommend } from '../lib/recommendations.js';
import { openResult, resultLinksConfigured } from '../lib/result-link.js';
import { cityName, validEmail } from '../public/schema.js';
import { markLinkOpened } from '../lib/db.js';

const problems = {
  invalid: [404, 'Este enlace no es válido. Hacé una consulta nueva para ver tus planes.'],
  expired: [410, 'Este enlace venció. Hacé una consulta nueva para ver tus planes.'],
  email: [403, 'Ese correo no coincide con el del enlace. Escribí el correo al que te llegó.']
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }
  if (!req.headers['content-type']?.startsWith('application/json')) return res.status(415).end();
  if (!resultLinksConfigured()) return res.status(503).json({ error: 'Los enlaces del correo no están disponibles en este momento.' });
  const { token, email: rawEmail } = req.body ?? {};
  let email;
  try {
    email = validEmail(rawEmail);
  } catch (error) {
    return res.status(422).json({ error: error.message });
  }
  if (!email) return res.status(422).json({ error: 'Escribí el correo al que te llegó el enlace.' });
  const opened = openResult(token, email);
  if (opened.status !== 'ok') {
    const [status, error] = problems[opened.status];
    return res.status(status).json({ error });
  }
  await markLinkOpened(opened.id);
  return res.json({
    tier: opened.tier,
    location: cityName(opened.agglomeration),
    recommendations: recommend({ tier: opened.tier, agglomeration: opened.agglomeration }, opened.age)
  });
}
