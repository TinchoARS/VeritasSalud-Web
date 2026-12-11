const requestTimeout = 4000;

export const privacyVersion = '2026-12-11';

export const argentinaTime = (when = new Date()) =>
  when.toLocaleString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires', hour12: false });

function settings() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) return null;
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('Supabase URL');
  return { url: parsed.origin, key };
}

export const databaseConfigured = () => Boolean(settings());

async function rest(table, method, body, filter = '') {
  const { url, key } = settings();
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const response = await fetch(`${url}/rest/v1/${table}${filter}`, {
    method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(requestTimeout)
  });
  if (!response.ok) throw new Error(`Supabase ${table} HTTP ${response.status}`);
}

const logFailure = (action, error) => console.error(action + ':', error.name, String(error.message).slice(0, 80));

export async function saveConsultation(consultation, contact) {
  if (!databaseConfigured()) return false;
  try {
    await rest('consultas', 'POST', consultation);
    await rest('contactos', 'POST', contact);
    console.log('Consulta guardada en la base');
    return true;
  } catch (error) {
    logFailure('Base de datos', error);
    return false;
  }
}

export async function markLinkOpened(id, when = new Date()) {
  if (!id || !databaseConfigured()) return;
  try {
    const filter = `?id_consulta=eq.${encodeURIComponent(id)}&enlace_abierto_fecha=is.null`;
    await rest('contactos', 'PATCH', { enlace_abierto_fecha: argentinaTime(when) }, filter);
  } catch (error) {
    logFailure('Enlace abierto', error);
  }
}
