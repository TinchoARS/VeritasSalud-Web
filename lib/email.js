const web = 'https://veritas-salud.vercel.app';
const rates = 'https://www.argentina.gob.ar/node/470521';
const contact = 'contacto@martinfradejas.work';
const listedPlans = 10;
const logo = `${web}/assets/veritas-salud-logo-email.png`;
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const month = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });

const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const price = plan => money.format(plan.minPrice) + (plan.maxPrice > plan.minPrice ? ' a ' + money.format(plan.maxPrice) : '') + ' por mes';

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function resultLinkUrl(token) {
  // Va en la consulta (?) y no después de #: el rastreo de clics del correo y algunos clientes pierden el fragmento.
  return `${web}/?resultado=${token}`;
}

export function buildResultsEmail({ location, recommendations, link, linkExpires }) {
  const options = recommendations.state === 'available' ? recommendations.options : [];
  const listed = options.slice(0, listedPlans);
  const remaining = options.length - listed.length;
  const period = String(recommendations.period ?? '');
  const periodLabel = /^\d{6}$/.test(period) ? ', ' + month.format(new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)) - 1, 1))) : '';
  const reference = 'Valores de referencia para contratación directa' + periodLabel + '.';
  const summary = [location, recommendations.age + ' años', options.length + (options.length === 1 ? ' plan recomendado' : ' planes recomendados')].filter(Boolean).join(' · ');
  const empty = 'No encontramos planes recomendados para tu perfil' + (location ? ' en ' + location : '') + '.';
  const morePlans = remaining > 0 ? `Te mostramos los ${listed.length} más económicos. ` + (remaining === 1 ? 'Hay 1 plan más para tu perfil.' : `Hay ${remaining} planes más para tu perfil.`) : '';
  const linkNote = link ? `El enlace vence el ${day.format(linkExpires)}. Para abrirlo te vamos a pedir este correo.` : '';
  const footer = `Recibiste este correo porque pediste las respuestas de tu consulta en veritas-salud.vercel.app. No te vamos a mandar otros correos. Si querés que borremos tu correo, escribinos a ${contact}.`;

  const text = [
    'Tus planes recomendados',
    '',
    'Hola. Estas son las respuestas de tu consulta en Veritas Salud.',
    summary,
    '',
    ...(link ? [`Ver todos tus planes: ${link}`, linkNote, ''] : []),
    ...(listed.length
      ? listed.map((plan, i) => `${i + 1}. ${plan.provider} - ${plan.name}: ${price(plan)}${plan.copay ? ' (puede incluir copagos)' : ''}`)
      : [empty]),
    ...(link
      ? morePlans ? ['', morePlans + ' Para verlos, usá el enlace de arriba.'] : []
      : remaining > 0 ? ['', `${morePlans} Para verlos todos, hacé la consulta de nuevo en ${web}.`] : []),
    '',
    `${reference} Tarifas actualizadas: ${rates}`,
    '',
    '--',
    footer
  ].join('\n');

  const rows = listed.map(plan => `
  <tr>
    <td style="padding:12px 0;border-bottom:1px solid #d4e1ef;vertical-align:top">
      <div style="font-size:12px;letter-spacing:.08em;color:#4b6079">${escape(plan.provider)}</div>
      <div style="font-size:16px;font-weight:bold;color:#0f2a5e">${escape(plan.name)}</div>
      ${plan.copay ? '<div style="font-size:13px;color:#4b6079">Puede incluir copagos</div>' : ''}
    </td>
    <td style="padding:12px 0 12px 16px;border-bottom:1px solid #d4e1ef;vertical-align:top;text-align:right;white-space:nowrap;color:#0f2a5e">${escape(price(plan))}</td>
  </tr>`).join('');

  const html = `<!doctype html><html lang="es-AR"><body style="margin:0;background:#f7faff">
<div style="max-width:600px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f2a5e;line-height:1.5">
  <a href="${web}" style="display:inline-block"><img src="${logo}" width="152" height="64" alt="Veritas Salud" style="display:block;border:0;width:152px;height:64px"></a>
  <h1 style="font-family:Georgia,serif;font-weight:normal;font-size:30px;margin:8px 0 12px">Tus planes recomendados</h1>
  <p style="margin:0 0 4px">Hola. Estas son las respuestas de tu consulta en Veritas Salud.</p>
  <p style="margin:0 0 16px;color:#4b6079">${escape(summary)}</p>
  ${link ? `<p style="margin:0"><a href="${escape(link)}" style="display:inline-block;background:#2563c9;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:7px">Ver todos tus planes</a></p>
  <p style="margin:8px 0 20px;font-size:13px;color:#4b6079">${escape(linkNote)}</p>` : ''}
  ${listed.length
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;border-top:1px solid #d4e1ef">${rows}</table>`
    : `<p>${escape(empty)}</p>`}
  ${link ? (morePlans ? `<p style="margin:16px 0 0">${escape(morePlans)} <a href="${escape(link)}" style="color:#2563c9;font-weight:bold">Ver todos tus planes</a></p>` : '')
    : morePlans ? `<p style="margin:16px 0 0">${escape(morePlans)} Para verlos todos, <a href="${web}" style="color:#2563c9">hacé la consulta de nuevo</a>.</p>` : ''}
  <p style="margin:16px 0 0;font-size:13px;color:#4b6079">${escape(reference)} <a href="${rates}" style="color:#2563c9">Consultar tarifas actualizadas</a>.</p>
  <hr style="border:0;border-top:1px solid #d4e1ef;margin:24px 0 12px">
  <p style="font-size:12px;color:#4b6079;margin:0">${escape(footer)}</p>
</div></body></html>`;

  return { subject: 'Tus planes recomendados · Veritas Salud', text, html };
}

export async function sendResultsEmail({ id, to, location, recommendations, link, linkExpires }, timeout) {
  const { subject, text, html } = buildResultsEmail({ location, recommendations, link, linkExpires });
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY.trim(),
      'Content-Type': 'application/json',
      'Idempotency-Key': id
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM?.trim() || `Veritas Salud <${contact}>`,
      to: [to],
      reply_to: process.env.EMAIL_REPLY_TO?.trim() || contact,
      subject, text, html
    }),
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) throw new Error('Resend HTTP ' + response.status);
}
