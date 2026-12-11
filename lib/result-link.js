import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

// El enlace del correo lleva el resultado cifrado y autenticado (AES-256-GCM): nadie puede leerlo
// ni cambiarlo sin la clave. No lleva el correo, solo una huella con clave para comprobarlo al abrirlo.
export const linkLifetimeDays = 30;
const secret = () => process.env.RESULT_LINK_SECRET?.trim() ?? '';

export function resultLinksConfigured() {
  return secret().length >= 32;
}

const key = purpose => Buffer.from(hkdfSync('sha256', secret(), '', 'veritas-salud ' + purpose, 32));
const emailTag = email => createHmac('sha256', key('correo')).update(String(email).trim().toLowerCase()).digest().subarray(0, 16);

export function sealResult({ id, tier, agglomeration, age, email }, now = Date.now()) {
  const expires = new Date(now + linkLifetimeDays * 86400000);
  const payload = JSON.stringify({ i: id, t: tier, a: agglomeration, e: age, m: emailTag(email).toString('base64url'), x: Math.floor(expires / 1000) });
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key('resultado'), iv);
  const data = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return { token: Buffer.concat([iv, data, cipher.getAuthTag()]).toString('base64url'), expires };
}

export function openResult(token, email, now = Date.now()) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,400}$/.test(token)) return { status: 'invalid' };
  const raw = Buffer.from(token, 'base64url');
  let payload;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key('resultado'), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(-16));
    payload = JSON.parse(Buffer.concat([decipher.update(raw.subarray(12, -16)), decipher.final()]).toString('utf8'));
  } catch {
    return { status: 'invalid' };
  }
  if (!(payload.x * 1000 > now)) return { status: 'expired' };
  const expected = Buffer.from(String(payload.m), 'base64url');
  const given = emailTag(email);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { status: 'email' };
  return { status: 'ok', id: payload.i ?? null, tier: payload.t, agglomeration: payload.a, age: payload.e };
}
