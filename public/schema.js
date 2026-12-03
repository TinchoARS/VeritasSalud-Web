const cities = [
  ["3", "Bahía Blanca - Cerri"],
  ["32", "CABA"],
  ["9", "Comodoro Rivadavia - Rada Tilly"],
  ["14", "Concordia"],
  ["12", "Corrientes"],
  ["15", "Formosa"],
  ["22", "Gran Catamarca"],
  ["13", "Gran Córdoba"],
  ["2", "Gran La Plata"],
  ["10", "Gran Mendoza"],
  ["6", "Gran Paraná"],
  ["8", "Gran Resistencia"],
  ["4", "Gran Rosario"],
  ["23", "Gran Salta"],
  ["27", "Gran San Juan"],
  ["26", "Gran San Luis"],
  ["5", "Gran Santa Fe"],
  ["29", "Gran Tucumán - Tafí Viejo"],
  ["19", "Jujuy - Palpalá"],
  ["25", "La Rioja"],
  ["34", "Mar del Plata"],
  ["17", "Neuquén - Plottier"],
  ["33", "Partidos del Gran Buenos Aires"],
  ["7", "Posadas"],
  ["91", "Rawson - Trelew"],
  ["36", "Río Cuarto"],
  ["20", "Río Gallegos"],
  ["38", "San Nicolás - Villa Constitución"],
  ["30", "Santa Rosa - Toay"],
  ["18", "Santiago del Estero - La Banda"],
  ["31", "Ushuaia - Río Grande"],
  ["93", "Viedma - Carmen de Patagones"]
];

export const ageRange = [1, 120];

export const steps = [
  { title: 'Sobre vos', description: 'Completá estos datos para armar tu perfil.', fields: [
    { key: 'cobertura_salud', label: 'Cobertura de salud actual', options: [['Obra social'], ['Prepaga'], ['Sin cobertura', 'Salud pública / sin cobertura privada']] },
    { key: 'edad', label: 'Edad', hint: 'Ej. 25', min: ageRange[0], max: ageRange[1] },
    { key: 'nivel_educativo', label: 'Máximo nivel de estudios', options: [['Primario incompleto'], ['Primario completo'], ['Secundario incompleto'], ['Secundario completo'], ['Universitario incompleto', 'Terciario o universitario incompleto'], ['Universitario completo', 'Terciario o universitario completo'], ['Sin estudios']] },
    { key: 'sexo', label: 'Sexo', options: [['Masculino'], ['Femenino']] }
  ] },
  { title: 'Tu trabajo', description: 'Respondé sobre tu ocupación principal.', fields: [
    { key: 'formalidad_empleo', label: '¿Tu empleo está registrado?', options: [['Sí', 'Sí, trabajo registrado'], ['No', 'No, trabajo sin registrar']] },
    { key: 'tamano_establecimiento', label: 'Personas en el lugar de trabajo', options: [['Hasta 5'], ['De 6 a 40'], ['Más de 40'], ['1', 'No sé / prefiero no responder']] },
    { key: 'horas_trabajo', label: 'Horas trabajadas la semana pasada', hint: 'Ej. 40', min: 1, max: 168, decimal: true },
    { key: 'calificacion_ocupacion', label: 'Calificación de la ocupación', options: [['Profesional'], ['Técnico'], ['Operario'], ['No calificada']] }
  ] },
  { title: 'Tu hogar', description: 'Indicá dónde vivís y si alquilás tu vivienda.', fields: [
    { key: 'aglomerado', label: 'Ciudad o zona urbana (EPH)', options: cities },
    { key: 'inquilino', label: '¿Alquilás la vivienda donde vivís?', options: [['Sí'], ['No']] }
  ] }
];

export const fields = steps.flatMap(step => step.fields);

export const cityName = code => cities.find(([value]) => value === String(code))?.[1] ?? null;

export const fieldLabel = key => fields.find(field => field.key === key)?.label ?? key;

export const emailPattern = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export function buildAnswers(answers) {
  const values = {};
  for (const field of fields) {
    const raw = answers?.[field.key];
    if (field.options) {
      if (!field.options.some(([value]) => value === raw)) throw invalid(field);
      values[field.key] = raw;
      continue;
    }
    const format = field.decimal ? /^\d+(?:[.,]\d+)?$/ : /^\d+$/;
    const normalized = Number(String(raw).replace(',', '.'));
    if (!['string', 'number'].includes(typeof raw) || !format.test(String(raw)) || !Number.isFinite(normalized) || normalized < field.min || normalized > field.max) throw invalid(field);
    values[field.key] = field.decimal ? String(normalized).replace('.', ',') : String(normalized);
  }
  return values;
}

export function validEmail(value) {
  if (value === undefined || value === null || value === '') return '';
  const email = typeof value === 'string' ? value.trim() : '';
  if (email.length > 254 || !emailPattern.test(email)) throw new Error('Revisá tu correo electrónico.');
  return email;
}

function invalid(field) {
  return new Error('Revisá el campo «' + field.label + '».');
}
