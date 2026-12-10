import { randomUUID } from 'node:crypto';
import { makeConfigured, predict } from '../lib/make.js';
import { buildAnswers, validEmail, cityName } from '../public/schema.js';
import { recommend, validAge } from '../lib/recommendations.js';
import { emailConfigured, resultLinkUrl, sendResultsEmail } from '../lib/email.js';
import { resultLinksConfigured, sealResult } from '../lib/result-link.js';

const functionBudget = 58000;
const emailTimeout = 6000;

const demoAllowed = () => process.env.VERCEL_ENV !== 'production';

function mode() {
  if (makeConfigured()) return 'live';
  return demoAllowed() ? 'demo' : 'off';
}

async function sendEmail(id, to, result, recommendations, started) {
  const timeout = Math.min(emailTimeout, functionBudget - (Date.now() - started));
  if (!emailConfigured() || !['available', 'empty'].includes(recommendations.state) || timeout < 1500) return false;
  try {
    const sealed = resultLinksConfigured() && recommendations.state === 'available'
      ? sealResult({ tier: result.tier, agglomeration: result.agglomeration, age: recommendations.age, email: to })
      : null;
    await sendResultsEmail({
      id, to, location: result.location, recommendations,
      link: sealed ? resultLinkUrl(sealed.token) : null, linkExpires: sealed?.expires
    }, timeout);
    console.log('Respuestas enviadas por correo');
    return true;
  } catch (error) {
    console.error('Correo:', error.name, String(error.message).slice(0, 80));
    return false;
  }
}

function demoPrediction(answers) {
  return { status: 'ready', demo: true, tier: 2, agglomeration: Number(answers.aglomerado), location: cityName(answers.aglomerado) };
}

export default async function handler(req, res) {
  const started = Date.now();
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
    const id = 'web-' + randomUUID();
    const result = mode() === 'demo' ? demoPrediction(answers) : await predict(id, answers, email);
    if (result.status === 'invalid') return res.status(422).json(result);
    const recommendations = recommend(result, validAge(answers.edad));
    const emailSent = email && !result.demo ? await sendEmail(id, email, result, recommendations, started) : false;
    return res.json({ ...result, recommendations, emailSent });
  } catch (error) {
    console.error('Consulta:', error.name, String(error.message).slice(0, 80));
    return res.status(502).json({ error: 'No pudimos calcular tu orientación en este momento. Volvé a intentar en unos minutos.' });
  }
}
