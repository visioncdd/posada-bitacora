// Las fechas viajan y se guardan como texto 'YYYY-MM-DD', sin hora ni zona horaria.
// Una estadía va de `entrada` (día de llegada, primera noche) a `salida`
// (día del check-out, que ya no se cuenta como noche).

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function esFecha(s) {
  if (typeof s !== 'string' || !RE_FECHA.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function sumarDias(s, n) {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lista de noches (fechas) entre entrada (incluida) y salida (excluida). */
export function listarNoches(entrada, salida) {
  const out = [];
  for (let d = entrada; d < salida; d = sumarDias(d, 1)) out.push(d);
  return out;
}

export function contarNoches(entrada, salida) {
  return Math.round((Date.parse(`${salida}T00:00:00Z`) - Date.parse(`${entrada}T00:00:00Z`)) / 86400000);
}

/** Dos estadías se pisan si comparten al menos una noche. */
export function seSolapan(a, b) {
  return a.entrada < b.salida && b.entrada < a.salida;
}

const F_CORTA = new Intl.DateTimeFormat('es-VE', { timeZone: 'UTC', day: 'numeric', month: 'short' });
/** "20 ene", para los mensajes que lee la dueña. */
export const fechaTexto = (s) => F_CORTA.format(new Date(`${s}T00:00:00Z`)).replace(/\./g, '');

/** Fecha de hoy en Venezuela. */
export function hoyCaracas() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
}
