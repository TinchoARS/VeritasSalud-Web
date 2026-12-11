const budget = 56000;
const probeTimeout = 3000;
const quickFailure = 10000;

export function makeConfigured() {
  return Boolean(process.env.MAKE_WEBHOOK_URL?.trim() || process.env.N8N_WEBHOOK_URL?.trim());
}

function webhookUrl(name) {
  const value = process.env[name]?.trim();
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Webhook URL');
  return url;
}

async function n8nAvailable(url) {
  try {
    const response = await fetch(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(probeTimeout) });
    return response.status === 404 && (await response.text()).includes('POST request');
  } catch {
    return false;
  }
}

async function send(url, payload, deadline) {
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(Math.max(deadline - Date.now(), 1000))
  });
  if (!response.ok) throw new Error('Webhook HTTP ' + response.status);
  return readPrediction(await response.json());
}

export async function predict(id, answers, email) {
  const deadline = Date.now() + budget;
  const covered = answers.cobertura_salud === 'Sí';
  // El modelo agrupa obra social y prepaga como «con cobertura»: al Actor le da lo mismo cuál de las dos recibe.
  const respuestas = { ...answers, cobertura_salud: covered ? 'Obra social' : 'Sin cobertura' };
  const payload = {
    id_consulta: id,
    entrada: JSON.stringify({ formularios: [{ id_respuesta: id, respuestas }] }),
    email,
    edad: answers.edad,
    cobertura: covered ? 'Con cobertura' : 'Sin cobertura'
  };
  const n8n = webhookUrl('N8N_WEBHOOK_URL');
  const make = webhookUrl('MAKE_WEBHOOK_URL');
  if (n8n && await n8nAvailable(n8n)) {
    const start = Date.now();
    try {
      const result = await send(n8n, payload, deadline);
      console.log('Consulta resuelta por n8n');
      return { ...result, via: 'n8n' };
    } catch (error) {
      if (!make || Date.now() - start > quickFailure) throw error;
      console.error('n8n falló, sigue Make:', error.name, String(error.message).slice(0, 80));
    }
  }
  if (!make) throw new Error('Sin servidor disponible');
  const result = await send(make, payload, deadline);
  console.log('Consulta resuelta por Make');
  return { ...result, via: 'make' };
}

export function readPrediction(body) {
  if (body?.estado === 'invalido') {
    return { status: 'invalid', fields: String(body.campos_con_error ?? '').split(',').filter(Boolean) };
  }
  if (body?.estado !== 'ok' || !/^[12]$/.test(String(body.clase_ingreso)) || !/^[123]$/.test(String(body.segmento))) {
    throw new Error('Formato de respuesta incompatible');
  }
  const probability = Number(body.probabilidad_clase_2);
  return {
    status: 'ready', tier: Number(body.segmento),
    agglomeration: Number(body.aglomerado) || null, location: body.aglomerado_nombre || null,
    details: {
      incomeClass: Number(body.clase_ingreso),
      probability: body.probabilidad_clase_2 !== '' && probability >= 0 && probability <= 1 ? probability : null,
      region: body.region || null,
      modelVersion: body.version_modelo || null
    }
  };
}
