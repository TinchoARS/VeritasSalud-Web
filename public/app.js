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
  { label: 'Precio más bajo', criterion: 'con la tarifa de referencia más baja', compare: byPrice },
  {
    label: 'Calidad-precio',
    criterion: 'con más extras informados por cada $100.000 de tarifa de referencia',
    compare: (a, b) => b.extras.length * a.minPrice - a.extras.length * b.minPrice || byPrice(a, b)
  },
  {
    label: 'Mayor cantidad de extras',
    criterion: 'con más extras informados en el catálogo',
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
  form.closest('.form-layout').classList.add('finished');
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
  form.closest('.form-layout').classList.remove('finished');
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

function copayText(plan) {
  return plan.copay ? 'Puede incluir copagos' : 'Sin copagos informados';
}

function priceText(plan) {
  return money.format(plan.minPrice) + (plan.maxPrice > plan.minPrice ? ' a ' + money.format(plan.maxPrice) : '');
}

function logoImage(provider) {
  const logo = providerLogo(provider);
  if (!logo) return null;
  const image = node('img', '', 'plan-logo');
  image.src = logo.src;
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

function planCard(plan, { matched = [], toggle = null } = {}) {
  const item = node('li', '', 'plan-card');
  const logo = logoImage(plan.provider);
  if (logo) {
    item.classList.add('has-logo');
    item.append(logo);
  }
  item.append(
    node('p', plan.provider, 'plan-provider'),
    node('h5', plan.name),
    node('p', priceText(plan), 'plan-price'),
    node('p', copayText(plan), plan.copay ? 'plan-detail' : 'plan-detail plan-no-copay')
  );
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
  if (toggle) item.append(toggle(plan));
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

const maxCompared = 3;
const copayFilters = [
  { keeps: () => true, phrase: 'de tu perfil' },
  { keeps: plan => !plan.copay, phrase: 'sin copagos informados' }
];

function comparisonTable(plans) {
  const table = node('table', '', 'compare-table');
  const head = node('tr');
  head.append(node('th', 'Plan'));
  for (const plan of plans) {
    const cell = node('th');
    cell.scope = 'col';
    const logo = logoImage(plan.provider);
    if (logo) cell.append(logo);
    cell.append(node('span', plan.provider, 'compare-provider'), node('span', plan.name, 'compare-name'));
    head.append(cell);
  }
  const extras = [...new Set(plans.flatMap(plan => plan.extras))]
    .map(extra => [extra, plans.filter(plan => plan.extras.includes(extra)).length])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([extra]) => extra);
  const rows = [
    ['Cuota de referencia', plan => priceText(plan)],
    ['Copagos', plan => copayText(plan)],
    ['Extras informados', plan => String(plan.extras.length)],
    ...extras.map(extra => [extra, plan => plan.extras.includes(extra) ? '✓' : '—', true])
  ];
  const body = node('tbody');
  for (const [title, value, mark] of rows) {
    const row = node('tr', '', mark ? 'compare-extra' : '');
    const header = node('th', title);
    header.scope = 'row';
    row.append(header);
    for (const plan of plans) {
      const text = value(plan);
      const cell = node('td', text, text === '✓' ? 'compare-yes' : text === '—' ? 'compare-no' : '');
      if (mark) cell.setAttribute('aria-label', text === '✓' ? 'Incluido' : 'No informado');
      row.append(cell);
    }
    body.append(row);
  }
  const headSection = node('thead');
  headSection.append(head);
  table.append(headSection, body);
  const scroll = node('div', '', 'compare-scroll');
  scroll.append(table);
  const frame = node('div', '', 'compare-frame');
  frame.append(scroll);
  const swipe = node('p', 'Deslizá la tabla hacia el costado para ver todos los planes.', 'compare-swipe');
  swipe.hidden = true;
  const check = () => {
    const hidden = scroll.scrollWidth - scroll.clientWidth;
    swipe.hidden = hidden <= 2;
    frame.classList.toggle('more-right', hidden - scroll.scrollLeft > 2);
  };
  scroll.addEventListener('scroll', check, { passive: true });
  new ResizeObserver(check).observe(scroll);
  requestAnimationFrame(check);
  return [swipe, frame];
}

function planList(options, { tier, age, extraGroups = [] } = {}) {
  const orderLabel = node('label', 'Ordenar por');
  const order = node('select');
  const withoutCopay = options.filter(copayFilters[1].keeps).length;
  const copayLabel = node('label', '', 'copay-switch');
  const copayFilter = document.createElement('input');
  copayFilter.type = 'checkbox';
  copayFilter.setAttribute('role', 'switch');
  const hint = node('p', '', 'plan-detail plan-hint');
  hint.setAttribute('role', 'status');
  const controls = node('div', '', 'plan-sort');
  const results = node('div', '', 'plan-results');
  const bar = node('div', '', 'compare-bar');
  bar.hidden = true;
  const panel = node('section', '', 'plan-compare');
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Comparación de planes');
  const groupsOf = new Map(options.map(plan => [plan, new Set(plan.extras.filter(extra => extraAppliesAt(extra, age)).map(extraGroup))]));
  const picker = Number(tier) === 3 && extraGroups.length ? extrasPicker(extraGroups, update) : null;
  const chosenPlans = new Set();
  let expanded = false;
  let comparing = false;
  const more = options.length > shownPlans ? actionButton('', () => {
    expanded = !expanded;
    update();
    if (!expanded) controls.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, true) : null;
  if (more) more.classList.add('plan-more');
  order.append(...planOrders.map(({ label }, index) => new Option(label, index)));
  copayLabel.hidden = !withoutCopay || withoutCopay === options.length;
  orderLabel.append(order);
  copayLabel.append(copayFilter, node('span', 'Solo sin copagos informados (' + withoutCopay + ')'));
  controls.append(orderLabel, copayLabel, hint);

  function toggle(plan) {
    const label = node('label', '', 'compare-toggle');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = chosenPlans.has(plan);
    input.disabled = !input.checked && chosenPlans.size >= maxCompared;
    input.addEventListener('change', () => {
      if (input.checked) chosenPlans.add(plan);
      else chosenPlans.delete(plan);
      refreshComparison();
    });
    label.append(input, node('span', 'Comparar'));
    return label;
  }

  function refreshComparison() {
    for (const input of results.querySelectorAll('.compare-toggle input')) {
      input.disabled = !input.checked && chosenPlans.size >= maxCompared;
    }
    const count = chosenPlans.size;
    bar.hidden = !count;
    if (count < 2) comparing = false;
    const clear = actionButton('Quitar selección', () => {
      chosenPlans.clear();
      for (const input of results.querySelectorAll('.compare-toggle input')) input.checked = false;
      refreshComparison();
    }, true);
    const message = count === 1
      ? 'Elegiste 1 plan. Marcá otro para comparar.'
      : count === maxCompared ? 'Llegaste al máximo de ' + maxCompared + ' planes.' : 'Podés sumar un plan más.';
    const actions = [node('p', message, count === 1 ? 'compare-count' : 'compare-count compare-count-extra')];
    if (count >= 2) {
      const open = actionButton(comparing ? 'Ver comparación' : 'Comparar ' + count + ' planes', () => {
        comparing = true;
        refreshComparison();
        panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      open.classList.add('compare-open');
      actions.push(open);
    }
    actions.push(clear);
    bar.replaceChildren(...actions);
    panel.hidden = !comparing;
    if (!comparing) return panel.replaceChildren();
    const close = actionButton('Cerrar comparación', () => {
      comparing = false;
      refreshComparison();
      controls.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, true);
    const header = node('div', '', 'compare-head');
    header.append(node('h4', 'Comparación de ' + count + ' planes'), close);
    panel.replaceChildren(header, ...comparisonTable([...chosenPlans]));
  }

  function grid(plans, matchesOf) {
    const list = node('ul', '', 'plan-grid');
    list.append(...plans.map(plan => planCard(plan, { matched: matchesOf ? matchesOf(plan) : [], toggle })));
    return list;
  }

  function update() {
    const { compare, criterion, label } = planOrders[Number(order.value)];
    const filtered = copayFilter.checked;
    const filter = copayFilters[filtered ? 1 : 0];
    const sorted = options.filter(filter.keeps).sort(compare);
    const limit = expanded ? sorted.length : shownPlans;
    if (more) {
      more.hidden = sorted.length <= shownPlans;
      more.textContent = expanded ? 'Ver solo ' + shownPlans : 'Ver los ' + sorted.length + ' planes';
      more.setAttribute('aria-expanded', String(expanded));
    }
    const chosen = picker ? picker.selected() : [];
    const matchesOf = plan => chosen.filter(group => groupsOf.get(plan).has(group));
    const best = Math.max(0, ...sorted.map(plan => matchesOf(plan).length));

    if (!sorted.length) {
      hint.textContent = '';
      if (picker) picker.say('');
      results.replaceChildren(node('p', 'Ningún plan de tu perfil figura sin copagos informados.', 'plan-empty'));
      refreshComparison();
      return;
    }

    if (!chosen.length || !best) {
      const shown = Math.min(limit, sorted.length);
      if (expanded) hint.textContent = 'Los ' + sorted.length + ' planes ' + filter.phrase + ', ordenados por «' + label + '».';
      else if (filtered && sorted.length <= shownPlans) hint.textContent = 'Solo ' + (sorted.length === 1 ? '1 plan ' : sorted.length + ' planes ') + filter.phrase + ' para tu perfil.';
      else hint.textContent = (shown === 1 ? 'El plan ' : 'Los ' + shown + ' planes ') + (filtered ? filter.phrase + ' ' : '') + criterion + '.';
      if (picker) picker.say(chosen.length ? 'Ninguno de tus planes incluye ' + joinWords(chosen, 'ni') + '. Te mostramos los ' + shown + ' primeros según el orden elegido.' : '');
      results.replaceChildren(grid(sorted.slice(0, limit)));
      refreshComparison();
      return;
    }

    const closest = [...sorted].sort((a, b) => matchesOf(b).length - matchesOf(a).length);
    hint.textContent = 'Los ' + Math.min(limit, closest.length) + ' planes ' + (filtered ? filter.phrase + ' ' : '') + 'más cercanos a los extras que elegiste. A igual cantidad de extras, según «' + label + '».';
    picker.say(best < chosen.length
      ? 'Ningún plan tiene los ' + chosen.length + ' extras que elegiste. Estos son los que más se acercan.'
      : 'Primero, los planes que tienen todo lo que elegiste.');
    results.replaceChildren(grid(closest.slice(0, limit), matchesOf));
    refreshComparison();
  }

  order.addEventListener('change', update);
  copayFilter.addEventListener('change', update);
  update();
  return { elements: [picker?.element, controls, results, bar, panel].filter(Boolean), more };
}

function showRecommendations({ recommendations, location, tier }) {
  if (!recommendations) return;
  const section = byId('recommended-plans');
  if (recommendations.state !== 'available' && recommendations.state !== 'empty') {
    section.append(node('p', 'No pudimos buscar planes para esta consulta. Iniciá otra para volver a intentar.'));
    return;
  }
  const period = String(recommendations.period);
  const periodName = month.format(new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)) - 1, 1)));
  let more = null;
  if (recommendations.state === 'empty') {
    section.append(node('p', 'No encontramos planes recomendados para tu perfil' + (location ? ' en ' + location : '') + '.'));
  } else {
    const { options, age } = recommendations;
    section.append(
      node('p', [location, age + ' años', options.length + (options.length === 1 ? ' plan disponible' : ' planes disponibles')].filter(Boolean).join(' · ')),
      node('p', 'Contratación directa · ' + periodName, 'plan-terms')
    );
    const list = planList(options, { tier, age, extraGroups: recommendations.extraGroups });
    section.append(...list.elements);
    more = list.more;
  }
  const reference = node('p', 'Valores de referencia para contratación directa, ' + periodName + '. ', 'plan-source');
  const source = node('a', 'Consultar tarifas actualizadas');
  source.href = 'https://www.argentina.gob.ar/node/470521';
  reference.append(source);
  if (!more) {
    section.append(reference);
    return;
  }
  const footer = node('div', '', 'plan-footer');
  footer.append(reference, more);
  section.append(footer);
}

function showWaiting() {
  showResult('PROCESANDO', 'Armando tu selección de planes', 'Estamos buscando los mejores planes para vos.', []);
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

const heroLayouts = {
  wide: { size: [170, 76], rows: 3, rowHeight: 104, speed: 28, spacing: 3000, gap: 36, still: [[0, 0], [0.85, 0], [0.3, 1], [1, 1], [0.05, 2], [0.7, 2]] },
  narrow: { size: [120, 54], rows: 2, rowHeight: 70, speed: 24, spacing: 3200, gap: 26, still: [[0, 0], [0.62, 0], [0.3, 1], [0.95, 1]] },
  phone: { size: [108, 48], rows: 1, rowHeight: 60, speed: 24, spacing: 2600, gap: 22, still: [[0, 0], [0.5, 0], [1, 0]] }
};

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

const randomItem = items => items[Math.floor(Math.random() * items.length)];

function logoChip(visual, logo, layout, row) {
  const [width, height] = layout.size;
  const chip = node('span', '', 'logo-chip');
  chip.style.width = width + 'px';
  chip.style.height = height + 'px';
  const wiggle = Math.floor((layout.rowHeight - height) / 2) - 2;
  chip.style.top = row * layout.rowHeight + (layout.rowHeight - height) / 2 + Math.round((Math.random() * 2 - 1) * Math.min(6, wiggle)) + 'px';
  const image = node('img');
  image.src = logo.src;
  image.alt = '';
  chip.append(image);
  visual.append(chip);
  return chip;
}

function startLogoCarousel(visual, layout, running) {
  const logos = allProviderLogos();
  const width = layout.size[0];
  const lastInRow = Array.from({ length: layout.rows }, () => ({ at: -Infinity }));
  const onScreen = new Set();
  let bag = [];
  let lastRow = -1;
  const nextLogo = () => {
    if (!bag.length) bag = shuffle([...logos]);
    const index = bag.findIndex(logo => !onScreen.has(logo.src));
    return index < 0 ? null : bag.splice(index, 1)[0];
  };
  const launch = (enteredAt, now) => {
    const free = [...lastInRow.keys()].filter(row => (layout.rows === 1 || row !== lastRow) && (enteredAt - lastInRow[row].at) * layout.speed / 1000 >= width + layout.gap);
    const logo = free.length ? nextLogo() : null;
    if (!logo) return;
    const row = randomItem(free);
    lastRow = row;
    lastInRow[row] = { at: enteredAt };
    const chip = logoChip(visual, logo, layout, row);
    const span = visual.clientWidth;
    onScreen.add(logo.src);
    const animation = chip.animate(
      [{ transform: 'translateX(' + span + 'px)' }, { transform: 'translateX(' + -width + 'px)' }],
      { duration: (span + width) / layout.speed * 1000, easing: 'linear' }
    );
    animation.currentTime = now - enteredAt;
    animation.onfinish = () => {
      chip.remove();
      onScreen.delete(logo.src);
    };
  };
  const now = performance.now();
  const backlog = Math.ceil((visual.clientWidth + width) / layout.speed * 1000 / layout.spacing);
  for (let step = backlog; step > 0; step--) launch(now - step * layout.spacing, now);
  const schedule = () => setTimeout(() => {
    if (!running()) return;
    launch(performance.now(), performance.now());
    schedule();
  }, layout.spacing * (0.85 + Math.random() * 0.3));
  schedule();
}

function showStillLogos(visual, layout) {
  shuffle(allProviderLogos()).slice(0, layout.still.length).forEach((logo, index) => {
    const [position, row] = layout.still[index];
    logoChip(visual, logo, layout, row).style.left = Math.round(position * (visual.clientWidth - layout.size[0])) + 'px';
  });
}

function heroLogos() {
  const visual = byId('hero-logos');
  if (!visual) return;
  const wide = window.matchMedia('(min-width: 1100px)');
  const phone = window.matchMedia('(max-width: 640px)');
  let generation = 0;
  const begin = () => {
    const current = ++generation;
    visual.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    visual.replaceChildren();
    const layout = wide.matches ? heroLayouts.wide : phone.matches ? heroLayouts.phone : heroLayouts.narrow;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !visual.animate) showStillLogos(visual, layout);
    else startLogoCarousel(visual, layout, () => current === generation);
  };
  begin();
  wide.addEventListener('change', begin);
  phone.addEventListener('change', begin);
}

heroLogos();
render();
if (resultToken) showLinkAccess();
api().then(data => {
  mode = data.mode;
  if (!form.hidden) render();
}).catch(() => {});
