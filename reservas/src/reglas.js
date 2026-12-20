// Reglas del negocio: estados, validación de reservas, montos y disponibilidad.
// No toca la base de datos, así se puede probar sola (ver test/).

import { randomUUID } from 'node:crypto';
import { esFecha, contarNoches, listarNoches, seSolapan, hoyCaracas, sumarDias, fechaTexto } from './fechas.js';

export const ESTADOS = ['pre', 'confirmada', 'cumplida', 'cancelada'];
/** Estados que ocupan la habitación. Una pre reserva no ocupa: solo avisa. */
export const OCUPAN = ['confirmada', 'cumplida'];
export const TIPOS_ADICIONAL = ['traslado', 'paseo', 'otro'];
const MAX_NOCHES = 120;

const redondear = (n) => Math.round(n * 100) / 100;
const NUMERO = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = (n) => `$${NUMERO.format(n)}`;
export const textoRango = (r) => `${fechaTexto(r.entrada)} al ${fechaTexto(r.salida)}`;
const suma = (lista, f) => redondear(lista.reduce((t, x) => t + f(x), 0));
const texto = (v, max) => String(v ?? '').trim().slice(0, max);

function leerMonto(valor, campo, errores) {
  if (valor === undefined || valor === null || valor === '') return 0;
  const n = typeof valor === 'number' ? valor : Number(String(valor).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) {
    errores.push(`El monto de "${campo}" no es válido.`);
    return 0;
  }
  return redondear(n);
}

// ---------------------------------------------------------------- habitaciones

export function normalizarHabitacion(body) {
  const errores = [];
  const nombre = texto(body?.nombre, 80);
  if (!nombre) errores.push('Falta el nombre de la habitación.');
  const capacidad = Number(body?.capacidad);
  if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > 50) errores.push('La capacidad debe ser un número entero entre 1 y 50.');
  const doc = {
    nombre,
    capacidad,
    camas: texto(body?.camas, 160),
    notas: texto(body?.notas, 500),
    activa: body?.activa !== false,
  };
  if (body?.orden !== undefined && Number.isFinite(Number(body.orden))) doc.orden = Number(body.orden);
  return { doc, errores };
}

// -------------------------------------------------------------------- reservas

/**
 * Valida y limpia los datos de una reserva.
 * `habitaciones` es la lista completa de habitaciones (para validar los ids).
 */
export function normalizarReserva(body, habitaciones) {
  const errores = [];
  const b = body ?? {};

  const nombre = texto(b.cliente?.nombre, 120);
  if (!nombre) errores.push('Falta el nombre del cliente.');

  const personas = Number(b.personas);
  if (!Number.isInteger(personas) || personas < 1 || personas > 200) errores.push('La cantidad de personas no es válida.');

  const { entrada, salida } = b;
  if (!esFecha(entrada) || !esFecha(salida)) errores.push('Las fechas de entrada y salida no son válidas.');
  else if (entrada >= salida) errores.push('La salida debe ser después de la entrada.');
  else if (contarNoches(entrada, salida) > MAX_NOCHES) errores.push(`La estadía no puede pasar de ${MAX_NOCHES} noches.`);

  const ids = [...new Set((Array.isArray(b.habitaciones) ? b.habitaciones : []).map(String))];
  const existentes = new Set(habitaciones.map((h) => String(h._id)));
  if (!ids.length) errores.push('Elige al menos una habitación.');
  if (ids.some((id) => !existentes.has(id))) errores.push('Alguna de las habitaciones elegidas no existe.');

  const estado = ESTADOS.includes(b.estado) ? b.estado : null;
  if (!estado) errores.push('El estado de la reserva no es válido.');

  const montoHospedaje = leerMonto(b.montoHospedaje, 'monto total', errores);
  const adelanto = leerMonto(b.adelanto, 'adelanto', errores);

  const adicionales = (Array.isArray(b.adicionales) ? b.adicionales : []).map((a) => ({
    id: texto(a?.id, 40) || randomUUID(),
    tipo: TIPOS_ADICIONAL.includes(a?.tipo) ? a.tipo : 'otro',
    descripcion: texto(a?.descripcion, 120),
    fecha: esFecha(a?.fecha) ? a.fecha : null,
    monto: leerMonto(a?.monto, 'adicional', errores),
  }));
  if (adicionales.some((a) => !a.descripcion)) errores.push('Cada adicional necesita una descripción.');

  const pagos = (Array.isArray(b.pagos) ? b.pagos : [])
    .map((p) => ({
      id: texto(p?.id, 40) || randomUUID(),
      fecha: esFecha(p?.fecha) ? p.fecha : hoyCaracas(),
      monto: leerMonto(p?.monto, 'pago', errores),
      nota: texto(p?.nota, 120),
    }))
    .filter((p) => p.monto > 0);

  const doc = {
    cliente: { nombre, telefono: texto(b.cliente?.telefono, 40) },
    personas,
    entrada,
    salida,
    habitaciones: ids,
    estado,
    montoHospedaje,
    adelanto,
    adicionales,
    pagos,
    notas: texto(b.notas, 2000),
  };

  if (!errores.length) {
    const { totalGeneral, abonado } = calcularMontos(doc);
    if (abonado > totalGeneral + 0.005) {
      errores.push(`Lo pagado (${usd(abonado)}) es mayor que el total (${usd(totalGeneral)}).`);
    }
  }
  return { doc, errores };
}

export function calcularMontos(r) {
  const totalAdicionales = suma(r.adicionales ?? [], (a) => a.monto);
  const totalGeneral = redondear((r.montoHospedaje ?? 0) + totalAdicionales);
  const totalPagos = suma(r.pagos ?? [], (p) => p.monto);
  const abonado = redondear((r.adelanto ?? 0) + totalPagos);
  const saldo = Math.max(0, redondear(totalGeneral - abonado));
  return { totalAdicionales, totalGeneral, abonado, saldo, pagadoCompleto: totalGeneral > 0 && saldo === 0 };
}

/** La reserva tal como la recibe la página: con id en texto y los montos calculados. */
export function conCalculos(r) {
  const { _id, ...resto } = r;
  return { id: String(_id), ...resto, noches: contarNoches(r.entrada, r.salida), ...calcularMontos(r) };
}

const resumen = (r) => ({ id: String(r._id), cliente: r.cliente?.nombre, entrada: r.entrada, salida: r.salida, estado: r.estado });

/**
 * Reservas que ocupan alguna de las habitaciones de `doc` en sus fechas.
 * `otras` debe traer solo reservas activas cercanas (el filtro fino se hace aquí).
 */
export function encontrarConflictos(doc, otras) {
  if (doc.estado === 'cancelada') return [];
  return otras
    .filter((o) => String(o._id) !== String(doc._id ?? '') && OCUPAN.includes(o.estado) && seSolapan(o, doc))
    .map((o) => ({ ...resumen(o), habitaciones: o.habitaciones.filter((h) => doc.habitaciones.includes(h)) }))
    .filter((o) => o.habitaciones.length);
}

/** Avisos que no impiden guardar: pre reservas encima y capacidad corta. */
export function calcularAvisos(doc, otras, habitaciones) {
  if (doc.estado === 'cancelada') return [];
  const nombre = new Map(habitaciones.map((h) => [String(h._id), h.nombre]));
  const avisos = [];
  for (const o of otras) {
    if (String(o._id) === String(doc._id ?? '') || o.estado !== 'pre' || !seSolapan(o, doc)) continue;
    const comunes = o.habitaciones.filter((h) => doc.habitaciones.includes(h));
    if (comunes.length) {
      avisos.push(`${comunes.map((h) => nombre.get(h) ?? h).join(', ')}: hay una pre reserva de ${o.cliente?.nombre} (${textoRango(o)}).`);
    }
  }
  const capacidad = doc.habitaciones.reduce((t, id) => t + (habitaciones.find((h) => String(h._id) === id)?.capacidad ?? 0), 0);
  if (doc.personas > capacidad) avisos.push(`Las habitaciones elegidas son para ${capacidad} personas y la reserva es de ${doc.personas}.`);
  return avisos;
}

// -------------------------------------------------------------- disponibilidad

/**
 * Estado de cada habitación en un rango y opciones de distribución para `personas`.
 * `reservas`: las reservas no canceladas que tocan el rango.
 */
export function calcularDisponibilidad({ habitaciones, reservas, entrada, salida, personas, excluirId }) {
  const noches = listarNoches(entrada, salida);
  const activas = habitaciones.filter((h) => h.activa !== false);
  const rango = { entrada, salida };
  const relevantes = reservas.filter((r) => r.estado !== 'cancelada' && String(r._id) !== String(excluirId ?? '') && seSolapan(r, rango));

  const estadoHabitaciones = activas.map((h) => {
    const id = String(h._id);
    const suyas = relevantes.filter((r) => r.habitaciones.includes(id));
    const ocupan = suyas.filter((r) => OCUPAN.includes(r.estado));
    const ocupadas = new Set(ocupan.flatMap((r) => listarNoches(r.entrada, r.salida)).filter((d) => d >= entrada && d < salida));
    return {
      id,
      nombre: h.nombre,
      capacidad: h.capacidad,
      camas: h.camas,
      estado: ocupadas.size === 0 ? 'libre' : ocupadas.size === noches.length ? 'ocupada' : 'parcial',
      nochesLibres: noches.filter((d) => !ocupadas.has(d)),
      ocupadaPor: ocupan.map(resumen),
      prereservas: suyas.filter((r) => r.estado === 'pre').map(resumen),
    };
  });

  const libres = estadoHabitaciones.filter((h) => h.estado === 'libre');
  return {
    entrada,
    salida,
    noches: noches.length,
    personas,
    capacidadTotal: activas.reduce((t, h) => t + h.capacidad, 0),
    capacidadLibre: libres.reduce((t, h) => t + h.capacidad, 0),
    habitaciones: estadoHabitaciones,
    opciones: sugerirDistribucion(libres.map((h) => ({ ...h, conPre: h.prereservas.length > 0 })), personas),
  };
}

/**
 * Combinaciones de habitaciones libres donde caben `personas`.
 * La distribución no tiene que ser exacta: una habitación de 4 sirve para 2.
 * Solo se ofrecen combinaciones sin habitaciones de sobra (si quitas cualquiera, ya no caben),
 * ordenadas así: primero las que no tocan pre reservas, luego por puesto vacío + habitaciones extra.
 */
export function sugerirDistribucion(libres, personas, maximo = 4) {
  if (!Number.isInteger(personas) || personas < 1) return [];
  const lista = [...libres].sort((a, b) => b.capacidad - a.capacidad).slice(0, 16);
  const opciones = [];
  for (let mascara = 1; mascara < 1 << lista.length; mascara++) {
    const sel = lista.filter((_, i) => mascara & (1 << i));
    const capacidad = sel.reduce((t, h) => t + h.capacidad, 0);
    if (capacidad < personas) continue;
    if (sel.some((h) => capacidad - h.capacidad >= personas)) continue; // sobra una habitación entera
    let quedan = personas;
    const habitaciones = sel.map((h) => {
      const aqui = Math.min(h.capacidad, quedan);
      quedan -= aqui;
      return { id: h.id, nombre: h.nombre, capacidad: h.capacidad, personas: aqui, conPre: !!h.conPre };
    });
    const sobrantes = capacidad - personas;
    opciones.push({
      habitaciones,
      capacidad,
      sobrantes,
      usaPrereserva: habitaciones.some((h) => h.conPre),
      puntaje: sobrantes + (sel.length - 1),
    });
  }
  opciones.sort(
    (a, b) =>
      a.usaPrereserva - b.usaPrereserva ||
      a.puntaje - b.puntaje ||
      a.habitaciones.length - b.habitaciones.length ||
      a.sobrantes - b.sobrantes,
  );
  // Las que tocan pre reservas van aparte al final (máx. 2), para que se vean con su aviso
  // aunque haya muchas opciones limpias.
  const limpias = opciones.filter((o) => !o.usaPrereserva).slice(0, maximo);
  const conPre = opciones.filter((o) => o.usaPrereserva).slice(0, 2);
  return [...limpias, ...conPre].map(({ puntaje, ...o }) => o);
}

// --------------------------------------------------------------------- reporte

/**
 * Reporte de un rango de noches [desde, hasta] (ambas incluidas).
 * Cuenta las reservas que tienen al menos una noche dentro del rango.
 */
export function calcularReporte({ habitaciones, reservas, desde, hasta }) {
  const fin = sumarDias(hasta, 1);
  const rango = { entrada: desde, salida: fin };
  const dias = listarNoches(desde, fin);
  const activas = habitaciones.filter((h) => h.activa !== false);
  const tocan = reservas.filter((r) => seSolapan(r, rango)).map(conCalculos);
  const ocupan = tocan.filter((r) => OCUPAN.includes(r.estado));
  const pre = tocan.filter((r) => r.estado === 'pre');
  const canceladas = tocan.filter((r) => r.estado === 'cancelada');

  const porDia = dias.map((fecha) => {
    const ocupadas = [];
    const conPre = [];
    const libres = [];
    for (const h of activas) {
      const id = String(h._id);
      const cubre = (r) => r.habitaciones.includes(id) && r.entrada <= fecha && fecha < r.salida;
      if (ocupan.some(cubre)) ocupadas.push(id);
      else {
        libres.push(id);
        if (pre.some(cubre)) conPre.push(id);
      }
    }
    return { fecha, libres, ocupadas, conPre };
  });

  const nochesHabitacion = dias.length * activas.length;
  const nochesOcupadas = porDia.reduce((t, d) => t + d.ocupadas.length, 0);
  const porEntrada = (lista) => [...lista].sort((a, b) => (a.entrada < b.entrada ? -1 : a.entrada > b.entrada ? 1 : 0));

  return {
    desde,
    hasta,
    dias: dias.length,
    habitaciones: activas.map((h) => ({ id: String(h._id), nombre: h.nombre, capacidad: h.capacidad })),
    conteo: {
      reservas: ocupan.length,
      confirmadas: ocupan.filter((r) => r.estado === 'confirmada').length,
      cumplidas: ocupan.filter((r) => r.estado === 'cumplida').length,
      pre: pre.length,
      canceladas: canceladas.length,
      personas: ocupan.reduce((t, r) => t + r.personas, 0),
    },
    ocupacion: {
      nochesHabitacion,
      nochesOcupadas,
      porcentaje: nochesHabitacion ? Math.round((nochesOcupadas / nochesHabitacion) * 1000) / 10 : 0,
      diasLibres: porDia.filter((d) => d.ocupadas.length === 0).length,
      diasLlenos: porDia.filter((d) => activas.length > 0 && d.libres.length === 0).length,
      diasParciales: porDia.filter((d) => d.ocupadas.length > 0 && d.libres.length > 0).length,
    },
    dinero: {
      total: suma(ocupan, (r) => r.totalGeneral),
      adelantos: suma(ocupan, (r) => r.adelanto),
      cobrado: suma(ocupan, (r) => r.abonado),
      pendiente: suma(ocupan, (r) => r.saldo),
      adicionales: suma(ocupan, (r) => r.totalAdicionales),
      prePotencial: suma(pre, (r) => r.totalGeneral),
      retenidoCanceladas: suma(canceladas, (r) => r.abonado),
    },
    porDia,
    reservas: porEntrada(ocupan),
    pre: porEntrada(pre),
    pendientes: porEntrada(ocupan.filter((r) => r.saldo > 0)),
  };
}
