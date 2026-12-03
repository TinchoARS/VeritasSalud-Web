import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';

const source = process.argv[2];
if (!source) throw new Error('Indicá la ruta al catálogo base_limpia.csv con aglomerados y quintiles.');
const rows = parse(readFileSync(source), { bom: true, columns: true, skip_empty_lines: true });
const locations = Object.keys(rows[0] ?? {}).filter(key => /^agl_\d{2}_/.test(key));
if (locations.length !== 32 || !('quintil_precio' in rows[0])) throw new Error('El catálogo debe incluir los 32 aglomerados y quintil_precio.');

const period = Math.max(...rows.map(row => Number(row.periodo)));
const quintileScale = Math.max(...rows.map(row => Number(row.quintil_precio) || 0));
const tiers = quintileScale > 3 ? { 1: 1, 2: 1, 3: 2, 4: 3, 5: 3 } : { 1: 1, 2: 2, 3: 3 };
const target = new URL('../lib/plans.json', import.meta.url);
const planKey = (provider, name) => provider + '|' + name;
const currentTiers = new Map(existsSync(target)
  ? JSON.parse(readFileSync(target, 'utf8')).plans.map(plan => [planKey(plan.provider, plan.name), plan.rates[0]?.[0]])
  : []);
const benefitLabels = {
  habitacion_individual: 'Habitación individual',
  ortodoncia: 'Ortodoncia',
  optica_adultos: 'Óptica para adultos',
  cirugia_estetica: 'Cirugía estética',
  cobertura_viaje: 'Cobertura en viajes',
  cirugia_refractiva: 'Cirugía refractiva',
  kinesiologia: 'Kinesiología ampliada',
  cobertura_fallecimiento: 'Cobertura por fallecimiento',
  protesis_dental: 'Prótesis dental',
  blanqueamiento_dental: 'Blanqueamiento dental',
  medico_domicilio: 'Atención a domicilio',
  gym: 'Gimnasio',
  telemedicina: 'Telemedicina',
  psicologia: 'Psicología ampliada',
  maternidad: 'Prestaciones adicionales de maternidad',
  fonoaudiologia: 'Fonoaudiología ampliada',
  practicas_especiales: 'Prácticas especiales',
  desempleo: 'Cobertura por desempleo',
  escleroterapia: 'Escleroterapia'
};
const excludedBenefits = new Set(['', 'no', 'false', 'pmo', 'sin_dato', '0']);

function availableExtras(row) {
  const extras = Object.entries(benefitLabels).flatMap(([key, label]) => {
    const value = row[key]?.trim() ?? '';
    if (excludedBenefits.has(value.toLowerCase())) return [];
    if (/^(true|si|sí)$/i.test(value)) return [label];
    if (/^hasta_\d+$/.test(value)) return [label + ' (hasta ' + value.split('_')[1] + ' años)'];
    if (value === 'sin_limite') return [label + ' (sin límite indicado)'];
    if (/^\d+$/.test(value)) return [label + ' (' + value + ' sesiones)'];
    return [label + ' (' + value + ')'];
  });
  const medicationDiscount = Number(row.medicamentos_pct);
  if (medicationDiscount > 40) extras.unshift('Descuento en medicamentos (' + medicationDiscount + ' %)');
  return extras;
}

const plans = {};
for (const row of rows) {
  if (Number(row.periodo) !== period || row.modalidad_adhesion !== 'True') continue;
  const minAge = Number(row.rango_etario_desde);
  const maxAge = Number(row.rango_etario_hasta);
  const price = Math.round(Number(row.valor_capital));
  const tier = currentTiers.get(planKey(row.nombre_comercial, row.nombre_plan)) ?? tiers[row.quintil_precio];
  if (minAge > maxAge || !price || !tier) continue;
  const codes = locations.filter(key => row[key] === 'True').map(key => Number(key.slice(4, 6)));
  if (!codes.length) continue;
  const plan = plans[row.plan_id] ??= {
    provider: row.nombre_comercial, name: row.nombre_plan, extras: availableExtras(row), rates: []
  };
  const rate = [tier, minAge, maxAge, price, row.permite_copago === 'True', codes];
  plan.rates.push(rate);
}
if (!Object.keys(plans).length) throw new Error('El catálogo no contiene tarifas directas utilizables.');
writeFileSync(target, JSON.stringify({ period, plans: Object.values(plans) }) + '\n');
