const timeout = 55000;

export function makeConfigured() {
  return Boolean(process.env.MAKE_WEBHOOK_URL?.trim());
}

export async function predict(id, answers, email) {
  const url = new URL(process.env.MAKE_WEBHOOK_URL.trim());
  if (url.protocol !== 'https:') throw new Error('Webhook URL');
  const payload = {
    id_consulta: id,
    entrada: JSON.stringify({ formularios: [{ id_respuesta: id, respuestas: answers }] }),
    email,
    edad: answers.edad,
    cobertura: answers.cobertura_salud
  };
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) throw new Error('Make HTTP ' + response.status);
  return readPrediction(await response.json());
}

export function readPrediction(body) {
  if (body?.estado === 'invalido') {
    return { status: 'invalid', fields: String(body.campos_con_error ?? '').split(',').filter(Boolean) };
  }
  if (body?.estado !== 'ok' || !/^[123]$/.test(String(body.clase_ingreso))) throw new Error('Formato de respuesta incompatible');
  return {
    status: 'ready', tier: Number(body.clase_ingreso),
    agglomeration: Number(body.aglomerado) || null, location: body.aglomerado_nombre || null
  };
}
