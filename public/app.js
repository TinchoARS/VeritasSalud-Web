import { steps, fields, fieldLabel, validEmail, extraGroup, extraAppliesAt } from './schema.js';
import { providerLogo, allProviderLogos } from './providers.js';

const byId = id => document.getElementById(id);
const form = byId('profile');
const answerKeys = new Set(fields.map(field => field.key));
const lastStep = steps.length - 1;
const answers = {};
let current = 0;
let mode = 'loading';
let busy = false;
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const month = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const byPrice = (a, b) => a.minPrice - b.minPrice;
const shownPlans = 5;
const planOrders = [
  { label: 'Precio más bajo', hint: 'Los 5 planes con la tarifa de referencia más baja.', compare: byPrice },
  {
    label: 'Calidad-precio',
    hint: 'Los 5 planes con más extras informados por cada $100.000 de tarifa de referencia.',
    compare: (a, b) => b.extras.length * a.minPrice - a.extras.length * b.minPrice || byPrice(a, b)
  },
  {
    label: 'Mayor cantidad de extras',
    hint: 'Los 5 planes con más extras informados en el catálogo.',
    compare: (a, b) => b.extras.length - a.extras.length || byPrice(a, b)
  }
];

async function api(data) {
  const response = await fetch('/api/consulta', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  } : { cache: 'no-store' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || 'No pudimos completar la consulta.');
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

function errorMessage(message) {
  byId('form-error').textContent = message;
  byId('form-error').hidden = !message;
}

function fieldControl(field) {
  const label = document.createElement('label');
  label.textContent = field.label;
  const control = document.createElement(field.options ? 'select' : 'input');
  control.name = field.key;
  control.required = !field.optional;
  if (field.options) {
    control.add(new Option('Seleccioná una opción', ''));
    field.options.forEach(([value, label = value]) => control.add(new Option(label, value)));
  } else {
    control.type = 'number';
    control.inputMode = field.decimal ? 'decimal' : 'numeric';
    control.min = field.min;
    if (field.max !== undefined) control.max = field.max;
    control.step = field.decimal ? 'any' : '1';
    control.placeholder = field.hint;
  }
  control.value = answers[field.key] ?? '';
  label.append(control);
  return label;
}

// Si escribe un correo, tiene que marcar la casilla: hasta entonces no se puede enviar.
// Solo en el último paso: en los anteriores la casilla está oculta y, si fuera obligatoria, trabaría «Continuar».
function syncConsent() {
  const needed = current === lastStep && byId('email').value.trim() !== '';
  const missing = needed && !byId('consent').checked;
  byId('consent').required = needed;
  byId('consent-note').hidden = !missing;
  byId('next').disabled = missing;
}

function render(focus = false) {
  const step = steps[current];
  byId('step-count').textContent = 'PASO ' + (current + 1) + ' DE ' + steps.length;
  byId('step-heading').textContent = step.title;
  byId('step-desc').textContent = step.description;
  byId('fields').replaceChildren(...step.fields.map(fieldControl));
  byId('contact').hidden = current !== lastStep;
  syncConsent();
  byId('back').hidden = current === 0;
  byId('next').textContent = current < lastStep ? 'Continuar' : mode === 'demo' ? 'Ver resultado de ejemplo' : 'Ver mis planes';
  byId('mode-note').hidden = mode !== 'demo';
  byId('mode-note').textContent = 'Vista de prueba: el servicio no está conectado y el resultado es un ejemplo.';
  document.querySelectorAll('#steps li').forEach((item, index) => {
    if (index === current) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
    item.classList.toggle('done', index < current);
  });
  document.querySelectorAll('.segments i').forEach((item, index) => item.classList.toggle('active', index <= current));
  errorMessage('');
  if (focus) focusHeading('step-heading');
}

function actionButton(title, callback, secondary = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = secondary ? 'text-button' : 'button';
  button.textContent = title;
  button.addEventListener('click', callback);
  return button;
}

function showResult(label, title, body, actions, focus = true) {
  form.hidden = true;
  byId('result').hidden = false;
  byId('result-label').textContent = label;
  byId('result-label').hidden = !label;
  byId('result-title').textContent = title;
  byId('result-body').textContent = body;
  byId('result-body').hidden = !body;
  byId('recommended-plans').replaceChildren();
  byId('result-actions').replaceChildren(...actions);
  document.querySelectorAll('#steps li').forEach(item => {
    item.removeAttribute('aria-current');
    item.classList.add('done');
  });
  if (focus) focusHeading('result-title');
}

function focusHeading(id) {
  const heading = byId(id);
  heading.focus({ preventScroll: true });
  const bounds = heading.getBoundingClientRect();
  if (bounds.top < 16 || bounds.bottom > window.innerHeight * 0.7) {
    heading.scrollIntoView({ block: 'start' });
  }
}

function showForm(step) {
  current = step;
  form.hidden = false;
  byId('result').hidden = true;
  render(true);
}

function restart() {
  for (const key of Object.keys(answers)) delete answers[key];
  byId('email').value = '';
  byId('consent').checked = false;
  showForm(0);
}

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

const maxExtras = 3;

function joinWords(items, last = 'y') {
  return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' ' + last + ' ' + items.at(-1);
}

function planCard(plan, matched = []) {
  const item = node('li', '', 'plan-card');
  const price = money.format(plan.minPrice);
  const logo = providerLogo(plan.provider);
  if (logo) {
    const image = node('img', '', 'plan-logo');
    image.src = logo.src;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    item.classList.add('has-logo');
    item.append(image);
  }
  item.append(
    node('p', plan.provider, 'plan-provider'),
    node('h5', plan.name),
    node('p', price + (plan.maxPrice > plan.minPrice ? ' a ' + money.format(plan.maxPrice) : ''), 'plan-price')
  );
  if (plan.copay) item.append(node('p', 'Puede incluir copagos', 'plan-detail'));
  if (matched.length) item.append(node('p', 'Tiene ' + joinWords(matched), 'plan-match'));
  if (plan.extras.length) {
    const detail = node('details', '', 'plan-extras');
    const list = node('ul');
    list.append(...plan.extras.map(extra => node('li', extra)));
    detail.append(node('summary', plan.extras.length + (plan.extras.length === 1 ? ' extra informado' : ' extras informados')), list);
    item.append(detail);
  } else {
    item.append(node('p', 'Sin extras informados', 'plan-detail plan-extras-empty'));
  }
  return item;
}

function extrasPicker(groups, onChange) {
  const box = node('fieldset', '', 'extras-picker');
  const choices = node('div', '', 'extras-options');
  const status = node('p', '', 'plan-detail extras-status');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const inputs = groups.map(group => {
    const label = node('label', '', 'extra-option');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = group;
    label.append(input, node('span', group));
    choices.append(label);
    return input;
  });
  const clear = actionButton('Quitar selección', () => {
    for (const input of inputs) input.checked = false;
    sync();
  }, true);
  clear.hidden = true;

  function sync() {
    const count = inputs.filter(input => input.checked).length;
    for (const input of inputs) input.disabled = !input.checked && count >= maxExtras;
    clear.hidden = !count;
    onChange();
  }

  choices.addEventListener('change', sync);
  box.append(
    node('legend', '¿Qué extras te importan?'),
    node('p', 'Elegí hasta ' + maxExtras + ' y te mostramos los ' + shownPlans + ' planes que más se acercan.', 'plan-detail'),
    choices, status, clear
  );
  return {
    element: box,
    selected: () => inputs.filter(input => input.checked).map(input => input.value),
    say(text) {
      status.textContent = text;
      status.hidden = !text;
    }
  };
}

function planList(options, { tier, age, extraGroups = [] } = {}) {
  const orderLabel = node('label', 'Ordenar por');
  const order = node('select');
  const hint = node('p', '', 'plan-detail');
  hint.setAttribute('role', 'status');
  const controls = node('div', '', 'plan-sort');
  const results = node('div', '', 'plan-results');
  const groupsOf = new Map(options.map(plan => [plan, new Set(plan.extras.filter(extra => extraAppliesAt(extra, age)).map(extraGroup))]));
  const picker = Number(tier) === 3 && extraGroups.length ? extrasPicker(extraGroups, update) : null;
  order.append(...planOrders.map(({ label }, index) => new Option(label, index)));
  orderLabel.append(order);
  controls.append(orderLabel, hint);

  function grid(plans, matchesOf) {
    const list = node('ul', '', 'plan-grid');
    list.append(...plans.map(plan => planCard(plan, matchesOf ? matchesOf(plan) : [])));
    return list;
  }

  // Cada orden muestra solo los primeros planes; con extras elegidos, los que más se acercan a esa elección
  // (a igual cantidad de extras en común, desempata el orden elegido).
  function update() {
    const { compare, hint: explanation } = planOrders[Number(order.value)];
    const sorted = [...options].sort(compare);
    const chosen = picker ? picker.selected() : [];
    const matchesOf = plan => chosen.filter(group => groupsOf.get(plan).has(group));
    const best = Math.max(0, ...sorted.map(plan => matchesOf(plan).length));

    if (!chosen.length || !best) {
      hint.textContent = explanation;
      if (picker) picker.say(chosen.length ? 'Ninguno de tus planes incluye ' + joinWords(chosen, 'ni') + '. Te mostramos los ' + Math.min(shownPlans, sorted.length) + ' primeros según el orden elegido.' : '');
      results.replaceChildren(grid(sorted.slice(0, shownPlans)));
      return;
    }

    const closest = [...sorted].sort((a, b) => matchesOf(b).length - matchesOf(a).length);
    hint.textContent = 'Los ' + Math.min(shownPlans, closest.length) + ' planes más cercanos a los extras que elegiste. A igual cantidad de extras, según «' + planOrders[Number(order.value)].label + '».';
    picker.say(best < chosen.length
      ? 'Ningún plan tiene los ' + chosen.length + ' extras que elegiste. Estos son los que más se acercan.'
      : 'Primero, los planes que tienen todo lo que elegiste.');
    results.replaceChildren(grid(closest.slice(0, shownPlans), matchesOf));
  }

  order.addEventListener('change', update);
  update();
  return [picker?.element, controls, results].filter(Boolean);
}

function showRecommendations({ recommendations, location, tier }) {
  if (!recommendations) return;
  const section = byId('recommended-plans');
  if (recommendations.state !== 'available' && recommendations.state !== 'empty') {
    section.append(node('p', 'No pudimos buscar planes para esta consulta. Iniciá otra para volver a intentar.'));
    return;
  }
  if (recommendations.state === 'empty') {
    section.append(node('p', 'No encontramos planes recomendados para tu perfil' + (location ? ' en ' + location : '') + '.'));
  } else {
    const { options, age } = recommendations;
    section.append(node('p', [location, age + ' años', options.length + (options.length === 1 ? ' plan disponible' : ' planes disponibles')].filter(Boolean).join(' · ')));
    section.append(...planList(options, { tier, age, extraGroups: recommendations.extraGroups }));
  }
  const period = String(recommendations.period);
  const reference = node('p', 'Valores de referencia para contratación directa, ' + month.format(new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)) - 1, 1))) + '. ', 'plan-source');
  const source = node('a', 'Consultar tarifas actualizadas');
  source.href = 'https://www.argentina.gob.ar/node/470521';
  reference.append(source);
  section.append(reference);
}

function showWaiting() {
  showResult('PROCESANDO', 'Calculando tu orientación', 'Estamos buscando los mejores planes para vos.', []);
  byId('result').setAttribute('aria-busy', 'true');
}

function showInvalid(invalidFields) {
  const detail = invalidFields.length ? 'No pudimos procesar: ' + invalidFields.map(fieldLabel).join(', ') + '.' : 'Hay datos que no pudimos procesar.';
  showResult('REVISIÓN DEL FORMULARIO', 'Revisá tus respuestas', detail,
    [actionButton('Revisar respuestas', () => showForm(0)), actionButton('Iniciar otra consulta', restart, true)]);
}

function showFailure(message) {
  showResult('NO PUDIMOS COMPLETAR LA CONSULTA', 'Volvé a intentar', message,
    [actionButton('Volver a intentar', send), actionButton('Revisar respuestas', () => showForm(lastStep), true)]);
}

function showReady(result, savedEmail) {
  const notes = [];
  if (result.demo) notes.push('El servicio no está conectado: el Tier de este resultado es ilustrativo.');
  if (savedEmail && !result.demo) notes.push(result.emailSent ? 'Te mandamos estas respuestas a tu correo.' : 'Guardamos tu correo para enviarte las respuestas de esta consulta.');
  showResult(result.demo ? 'RESULTADO DE EJEMPLO' : '', 'Planes de prepaga recomendados', notes.join(' '), [actionButton('Iniciar otra consulta', restart)]);
  showRecommendations(result);
}

// Los correos nuevos traen el enlace como ?resultado=<token>; los anteriores, como #resultado=<token>.
function tokenFromUrl() {
  const token = new URLSearchParams(window.location.search).get('resultado') ?? /^#resultado=([^&]*)/.exec(window.location.hash)?.[1];
  return token && /^[A-Za-z0-9_-]{40,400}$/.test(token) ? token : null;
}
let resultToken = tokenFromUrl();

function newConsultation() {
  resultToken = null;
  history.replaceState(null, '', window.location.pathname);
  restart();
}

function showLinkProblem(message) {
  showResult('ENLACE NO DISPONIBLE', 'No pudimos abrir tus planes', message, [actionButton('Hacer una consulta nueva', newConsultation)]);
}

function showLinkAccess(message = '', email = '') {
  showResult('TUS PLANES', 'Ver los planes de tu consulta', 'Para proteger tu resultado, escribí el correo al que te llegó este enlace.',
    [actionButton('Hacer una consulta nueva', newConsultation, true)], !message);
  const access = node('form', '', 'contact link-access');
  access.noValidate = true;
  const label = node('label', 'Correo electrónico');
  const input = document.createElement('input');
  Object.assign(input, { type: 'email', name: 'email', autocomplete: 'email', maxLength: 254, placeholder: 'nombre@ejemplo.com', value: email });
  label.append(input);
  const alert = node('p', message, 'link-error');
  alert.setAttribute('role', 'alert');
  alert.hidden = !message;
  const submit = node('button', 'Ver mis planes', 'button');
  submit.type = 'submit';
  access.append(label, alert, submit);
  access.addEventListener('submit', event => {
    event.preventDefault();
    openLink(input.value);
  });
  byId('recommended-plans').append(access);
  if (message) input.focus();
}

async function openLink(rawEmail) {
  if (busy) return;
  let email;
  try {
    email = validEmail(rawEmail);
  } catch (error) {
    showLinkAccess(error.message, rawEmail);
    return;
  }
  if (!email) {
    showLinkAccess('Escribí el correo al que te llegó el enlace.');
    return;
  }
  busy = true;
  showResult('TUS PLANES', 'Abriendo tu consulta', 'Estamos buscando los mejores planes para vos.', []);
  byId('result').setAttribute('aria-busy', 'true');
  try {
    const response = await fetch('/api/resultado', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: resultToken, email })
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) {
      showResult('', 'Planes de prepaga recomendados', '', [actionButton('Hacer una consulta nueva', newConsultation)]);
      showRecommendations(body);
    } else if (response.status === 403 || response.status === 422) {
      showLinkAccess(body.error, email);
    } else {
      showLinkProblem(body.error || 'No pudimos abrir tus planes en este momento. Volvé a intentar en unos minutos.');
    }
  } catch {
    showLinkAccess('No pudimos conectar. Revisá tu conexión y volvé a intentar.', email);
  } finally {
    busy = false;
    byId('result').removeAttribute('aria-busy');
  }
}

async function send() {
  if (busy) return;
  let email;
  try {
    email = validEmail(byId('email').value);
  } catch (error) {
    showForm(lastStep);
    errorMessage(error.message);
    return;
  }
  const consent = byId('consent').checked;
  busy = true;
  showWaiting();
  try {
    if (mode === 'loading') mode = (await api()).mode;
    showReady(await api({ answers, email, consent }), Boolean(email && consent));
  } catch (error) {
    if (error.body?.status === 'invalid') showInvalid(error.body.fields ?? []);
    else if (error.status === 422) {
      showForm(lastStep);
      errorMessage(error.message);
    } else {
      showFailure(error.message === 'Failed to fetch' ? 'No pudimos conectar. Revisá tu conexión y volvé a intentar.' : error.message);
    }
  } finally {
    busy = false;
    byId('result').removeAttribute('aria-busy');
  }
}

form.addEventListener('input', event => {
  const { name, value } = event.target;
  if (answerKeys.has(name)) answers[name] = value;
  if (name === 'email') syncConsent();
});
byId('consent').addEventListener('change', syncConsent);
byId('back').addEventListener('click', () => { current--; render(true); });
form.addEventListener('submit', event => {
  event.preventDefault();
  for (const [key, value] of new FormData(form)) if (answerKeys.has(key)) answers[key] = value;
  if (current < lastStep) { current++; render(true); return; }
  send();
});

window.addEventListener('hashchange', () => {
  const token = tokenFromUrl();
  if (token && token !== resultToken) {
    resultToken = token;
    showLinkAccess();
  } else if (!token && resultToken) {
    resultToken = null;
    restart();
  }
});

function heroLogos() {
  const visual = byId('hero-logos');
  if (!visual) return;
  const logos = allProviderLogos();
  const perLane = Math.ceil(logos.length / 2);
  const wrap = node('div', '', 'logo-wrap');
  visual.append(wrap);
  logos.forEach((logo, index) => {
    const lane = index < perLane ? 'a' : 'b';
    const position = index % perLane;
    ['', 'ghost-1', 'ghost-2'].forEach((ghost, trail) => {
      const track = node('span', '', 'logo-track lane-' + lane);
      track.style.setProperty('--slot', position);
      track.style.setProperty('--trail', trail);
      const chip = node('span', '', 'logo-chip' + (ghost ? ' ' + ghost : ''));
      const image = node('img');
      image.src = logo.src;
      image.alt = '';
      chip.append(image);
      track.append(chip);
      wrap.append(track);
    });
  });
}

heroLogos();
render();
if (resultToken) showLinkAccess();
api().then(data => {
  mode = data.mode;
  if (!form.hidden) render();
}).catch(() => {});
