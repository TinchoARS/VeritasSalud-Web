import { randomUUID } from 'node:crypto';
import { makeConfigured, predict } from '../lib/make.js';
import { buildAnswers, validEmail, cityName } from '../public/schema.js';
import { recommend, validAge } from '../lib/recommendations.js';

const demoAllowed = () => process.env.VERCEL_ENV !== 'production';

function mode() {
  if (makeConfigured()) return 'live';
  return demoAllowed() ? 'demo' : 'off';
}

function demoPrediction(answers) {
  return { status: 'ready', demo: true, tier: 2, agglomeration: Number(answers.aglomerado), location: cityName(answers.aglomerado) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'GET') return res.json({ mode: mode() });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  if (mode() === 'off') return res.status(503).json({ error: 'El servicio todavía no está disponible.' });
  if (!req.headers['content-type']?.startsWith('application/json')) return res.status(415).end();
  const { answers: raw, email: rawEmail, consent } = req.body ?? {};
  let answers;
  let email;
  try {
    answers = buildAnswers(raw);
    email = validEmail(rawEmail);
  } catch (error) {
    return res.status(422).json({ error: error.message });
  }
  if (email && consent !== true) return res.status(422).json({ error: 'Para guardar tu correo necesitamos tu autorización.' });
  try {
    const result = mode() === 'demo' ? demoPrediction(answers) : await predict('web-' + randomUUID(), answers, email);
    if (result.status === 'invalid') return res.status(422).json(result);
    return res.json({ ...result, recommendations: recommend(result, validAge(answers.edad)) });
  } catch (error) {
    console.error('Consulta:', error.name, String(error.message).slice(0, 80));
    return res.status(502).json({ error: 'No pudimos calcular tu orientación en este momento. Volvé a intentar en unos minutos.' });
  }
}
