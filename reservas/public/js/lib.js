// Utilidades: fechas, montos, llamadas a la API y avisos.

export const pad = (n) => String(n).padStart(2, '0');

export function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function sumarDias(s, n) {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const contarNoches = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

const formato = (opciones) => new Intl.DateTimeFormat('es-VE', { timeZone: 'UTC', ...opciones });
const F_CORTA = formato({ weekday: 'short', day: 'numeric', month: 'short' });
const F_LARGA = formato({ weekday: 'long', day: 'numeric', month: 'long' });
const F_LARGA_ANIO = formato({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const F_DIA = formato({ day: 'numeric', month: 'short' });
const F_MES = formato({ month: 'long', year: 'numeric' });
const F_INICIAL = formato({ weekday: 'narrow' });
const aFecha = (s) => new Date(`${s}T00:00:00Z`);

export const fechaCorta = (s) => F_CORTA.format(aFecha(s)).replace(/\./g, '');
/** "miércoles, 20 de enero" (con el año si no es el actual). */
export const fechaLarga = (s) => (s.slice(0, 4) === hoy().slice(0, 4) ? F_LARGA : F_LARGA_ANIO).format(aFecha(s));
export const diaMes = (s) => F_DIA.format(aFecha(s)).replace(/\./g, '');
const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const nombreMes = (yyyyMm) => mayuscula(F_MES.format(aFecha(`${yyyyMm}-01`)));
export const inicialDia = (s) => F_INICIAL.format(aFecha(s)).toUpperCase();
export const rango = (a, b) => `${fechaCorta(a)} → ${fechaCorta(b)}`;
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** Primer y último día del mes actual desplazado `meses`. */
export function rangoMes(meses = 0) {
  const d = new Date();
  const inicio = new Date(Date.UTC(d.getFullYear(), d.getMonth() + meses, 1));
  const fin = new Date(Date.UTC(d.getFullYear(), d.getMonth() + meses + 1, 0));
  return { desde: inicio.toISOString().slice(0, 10), hasta: fin.toISOString().slice(0, 10) };
}

const NUMERO = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = (n) => `$${NUMERO.format(Number(n) || 0)}`;

/** Lee un monto escrito a mano ("150", "150,50", "1.200,50"). Vacío = 0, inválido = NaN. */
export function leerMonto(v) {
  if (v === null || v === undefined || String(v).trim() === '') return 0;
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/\s|\$/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

/** Quita "Habitación " del nombre para mostrarlo corto. */
export const corto = (nombre = '') => nombre.replace(/^Habitaci[oó]n\s+/i, '');

export const ESTADOS = {
  pre: { etiqueta: 'Pre reserva', clase: 'pre' },
  confirmada: { etiqueta: 'Confirmada', clase: 'ok' },
  cumplida: { etiqueta: 'Cumplida', clase: 'hecha' },
  cancelada: { etiqueta: 'Cancelada', clase: 'off' },
};

export const SUGERENCIAS_ADICIONALES = [
  'Paseo a Cayo Peraza',
  'Paseo a Punta Varadero',
  'Paseo al Refugio de Fauna Silvestre de Cuare',
  'Traslado a Cayo Sal',
  'Traslado a Cayo Muerto',
  'Traslado adicional',
  'Cisterna de agua dulce',
  'Almuerzo del primer día',
];

export async function api(ruta, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`api/${ruta}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(datos.error || `Error ${res.status}`);
    error.datos = datos;
    throw error;
  }
  return datos;
}

/** Muestra un aviso flotante (tipo: 'ok' | 'aviso' | 'error'). */
export const avisar = (mensaje, tipo = 'ok') => window.dispatchEvent(new CustomEvent('aviso', { detail: { mensaje, tipo } }));

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

/** Enlace de WhatsApp para un teléfono venezolano escrito de cualquier forma. */
export function enlaceWhatsapp(telefono) {
  let d = String(telefono || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('0')) d = `58${d.slice(1)}`;
  else if (d.length === 10 && d.startsWith('4')) d = `58${d}`;
  return `https://wa.me/${d}`;
}
