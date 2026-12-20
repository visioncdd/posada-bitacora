import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sugerirDistribucion,
  calcularDisponibilidad,
  normalizarReserva,
  calcularMontos,
  encontrarConflictos,
  calcularAvisos,
  calcularReporte,
} from '../src/reglas.js';
import { HABITACIONES_INICIALES } from '../src/habitaciones-iniciales.js';
import { listarNoches, contarNoches, esFecha } from '../src/fechas.js';

const habs = HABITACIONES_INICIALES;
const reserva = (extra) => ({
  _id: extra._id ?? Math.random().toString(36).slice(2),
  cliente: { nombre: extra.nombre ?? 'Cliente' },
  personas: 2,
  estado: 'confirmada',
  montoHospedaje: 0,
  adelanto: 0,
  adicionales: [],
  pagos: [],
  ...extra,
});

test('fechas: noches entre entrada y salida (la salida no cuenta)', () => {
  assert.deepEqual(listarNoches('2027-01-20', '2027-01-24'), ['2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23']);
  assert.equal(contarNoches('2027-01-30', '2027-02-02'), 3);
  assert.equal(esFecha('2027-02-30'), false);
  assert.equal(esFecha('2027-02-28'), true);
});

test('8 personas con todo libre: primero las combinaciones exactas de 2 habitaciones', () => {
  const libres = habs.map((h) => ({ id: h._id, nombre: h.nombre, capacidad: h.capacidad }));
  const op = sugerirDistribucion(libres, 8);
  assert.ok(op.length > 0 && op.length <= 4);
  const caps = op.map((o) => o.habitaciones.map((h) => h.capacidad).join('+'));
  assert.deepEqual(new Set(caps.slice(0, 2)), new Set(['6+2', '5+3']));
  assert.equal(op[0].sobrantes, 0);
  assert.equal(op[1].sobrantes, 0);
  // Reparto: se llena primero la más grande.
  const seisDos = op.find((o) => o.habitaciones[0].capacidad === 6 && o.habitaciones.length === 2 && o.sobrantes === 0);
  assert.deepEqual(seisDos.habitaciones.map((h) => h.personas), [6, 2]);
  // Con 9 plazas para 8, el reparto deja el puesto libre en la más pequeña.
  const seisTres = sugerirDistribucion(libres, 8, 50).find((o) => o.habitaciones.map((h) => h.capacidad).join('+') === '6+3');
  assert.deepEqual(seisTres.habitaciones.map((h) => h.personas), [6, 2]);
});

test('2 personas y solo queda la cuádruple: se sugiere aunque sobren puestos', () => {
  const op = sugerirDistribucion([{ id: 'cuadruple', nombre: 'Cuádruple', capacidad: 4 }], 2);
  assert.equal(op.length, 1);
  assert.equal(op[0].sobrantes, 2);
  assert.equal(op[0].habitaciones[0].personas, 2);
});

test('no se ofrecen combinaciones con una habitación de sobra', () => {
  const libres = habs.map((h) => ({ id: h._id, nombre: h.nombre, capacidad: h.capacidad }));
  for (const o of sugerirDistribucion(libres, 5, 50)) {
    for (const h of o.habitaciones) assert.ok(o.capacidad - h.capacidad < 5, 'cada habitación debe hacer falta');
    assert.ok(o.habitaciones.every((h) => h.personas >= 1));
  }
});

test('si no caben, no hay opciones', () => {
  assert.deepEqual(sugerirDistribucion([{ id: 'a', capacidad: 2 }], 3), []);
});

test('las pre reservas no ocupan, pero quedan al final de las opciones', () => {
  const reservas = [reserva({ habitaciones: ['matrimonial'], entrada: '2027-01-20', salida: '2027-01-22', estado: 'pre', nombre: 'Ana' })];
  const d = calcularDisponibilidad({ habitaciones: habs, reservas, entrada: '2027-01-20', salida: '2027-01-24', personas: 2 });
  const mat = d.habitaciones.find((h) => h.id === 'matrimonial');
  assert.equal(mat.estado, 'libre');
  assert.equal(mat.prereservas[0].cliente, 'Ana');
  assert.equal(d.opciones[0].usaPrereserva, false);
  // Hay 4 opciones limpias (triple, cuádruple, quíntuple, séxtuple) y aun así aparece la matrimonial, al final y marcada.
  assert.equal(d.opciones.length, 5);
  assert.deepEqual(d.opciones.at(-1).habitaciones.map((h) => h.id), ['matrimonial']);
  assert.equal(d.opciones.at(-1).usaPrereserva, true);
});

test('ocupada, parcial y libre según las noches', () => {
  const reservas = [
    reserva({ habitaciones: ['sextuple'], entrada: '2027-01-18', salida: '2027-01-25' }),
    reserva({ habitaciones: ['triple'], entrada: '2027-01-22', salida: '2027-01-23' }),
    reserva({ habitaciones: ['quintuple'], entrada: '2027-01-24', salida: '2027-01-26' }), // entra el día que se van: no choca
    reserva({ habitaciones: ['cuadruple'], entrada: '2027-01-20', salida: '2027-01-24', estado: 'cancelada' }),
  ];
  const d = calcularDisponibilidad({ habitaciones: habs, reservas, entrada: '2027-01-20', salida: '2027-01-24', personas: 8 });
  const e = Object.fromEntries(d.habitaciones.map((h) => [h.id, h.estado]));
  assert.deepEqual(e, { sextuple: 'ocupada', quintuple: 'libre', cuadruple: 'libre', triple: 'parcial', matrimonial: 'libre' });
  assert.deepEqual(d.habitaciones.find((h) => h.id === 'triple').nochesLibres, ['2027-01-20', '2027-01-21', '2027-01-23']);
  assert.equal(d.capacidadLibre, 11);
  // 8 personas en Quíntuple(5) + Cuádruple(4) + Matrimonial(2) → la mejor es 5+4 (sobra 1).
  assert.deepEqual(d.opciones[0].habitaciones.map((h) => h.id), ['quintuple', 'cuadruple']);
});

test('validación de reserva: datos obligatorios y montos', () => {
  const { errores } = normalizarReserva({ cliente: { nombre: '' }, personas: 0, entrada: '2027-01-24', salida: '2027-01-20', habitaciones: ['x'], estado: 'raro' }, habs);
  assert.ok(errores.length >= 5);

  const ok = normalizarReserva(
    {
      cliente: { nombre: ' María ', telefono: '0412' },
      personas: 8,
      entrada: '2027-01-20',
      salida: '2027-01-24',
      habitaciones: ['sextuple', 'matrimonial', 'sextuple'],
      estado: 'confirmada',
      montoHospedaje: '400',
      adelanto: '100,50',
      adicionales: [{ tipo: 'paseo', descripcion: 'Cayo Peraza', monto: 60 }],
    },
    habs,
  );
  assert.deepEqual(ok.errores, []);
  assert.equal(ok.doc.cliente.nombre, 'María');
  assert.deepEqual(ok.doc.habitaciones, ['sextuple', 'matrimonial']);
  assert.equal(ok.doc.adelanto, 100.5);
  const m = calcularMontos(ok.doc);
  assert.deepEqual(m, { totalAdicionales: 60, totalGeneral: 460, abonado: 100.5, saldo: 359.5, pagadoCompleto: false });

  const demas = normalizarReserva({ ...ok.doc, adelanto: 999 }, habs);
  assert.match(demas.errores[0], /mayor que el total/);
});

test('pagado completo se calcula con los pagos, y un adicional nuevo vuelve a dejar saldo', () => {
  const r = { montoHospedaje: 300, adelanto: 100, pagos: [{ monto: 200 }], adicionales: [] };
  assert.equal(calcularMontos(r).pagadoCompleto, true);
  r.adicionales.push({ monto: 40 });
  assert.deepEqual([calcularMontos(r).saldo, calcularMontos(r).pagadoCompleto], [40, false]);
});

test('conflictos: solo con reservas que ocupan y comparten habitación y noche', () => {
  const nueva = { _id: 'n', estado: 'pre', habitaciones: ['triple', 'matrimonial'], entrada: '2027-01-20', salida: '2027-01-24' };
  const otras = [
    reserva({ _id: 'a', habitaciones: ['triple'], entrada: '2027-01-23', salida: '2027-01-25', nombre: 'Luis' }),
    reserva({ _id: 'b', habitaciones: ['matrimonial'], entrada: '2027-01-24', salida: '2027-01-26' }),
    reserva({ _id: 'c', habitaciones: ['matrimonial'], entrada: '2027-01-20', salida: '2027-01-22', estado: 'pre', nombre: 'Ana' }),
    reserva({ _id: 'd', habitaciones: ['sextuple'], entrada: '2027-01-20', salida: '2027-01-24' }),
  ];
  const c = encontrarConflictos(nueva, otras);
  assert.equal(c.length, 1);
  assert.equal(c[0].cliente, 'Luis');
  assert.deepEqual(c[0].habitaciones, ['triple']);
  // La misma reserva no choca consigo misma.
  assert.equal(encontrarConflictos({ ...otras[0], estado: 'confirmada' }, otras).length, 0);
  // Una cancelada nunca choca.
  assert.equal(encontrarConflictos({ ...nueva, estado: 'cancelada' }, otras).length, 0);
  const avisos = calcularAvisos({ ...nueva, personas: 9 }, otras, habs);
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /pre reserva de Ana/);
  assert.match(avisos[1], /para 5 personas/);
});

test('reporte: ocupación, días y dinero', () => {
  const reservas = [
    reserva({ habitaciones: ['sextuple', 'matrimonial'], entrada: '2027-01-01', salida: '2027-01-03', personas: 8, montoHospedaje: 400, adelanto: 100 }),
    reserva({ habitaciones: ['triple'], entrada: '2027-01-02', salida: '2027-01-03', estado: 'cumplida', montoHospedaje: 90, adelanto: 30, pagos: [{ monto: 60 }] }),
    reserva({ habitaciones: ['cuadruple'], entrada: '2027-01-03', salida: '2027-01-05', estado: 'pre', montoHospedaje: 150 }),
    reserva({ habitaciones: ['quintuple'], entrada: '2027-01-01', salida: '2027-01-02', estado: 'cancelada', adelanto: 50 }),
    reserva({ habitaciones: ['quintuple'], entrada: '2027-02-01', salida: '2027-02-02' }), // fuera del rango
  ];
  const r = calcularReporte({ habitaciones: habs, reservas, desde: '2027-01-01', hasta: '2027-01-03' });
  assert.equal(r.dias, 3);
  assert.deepEqual(r.conteo, { reservas: 2, confirmadas: 1, cumplidas: 1, pre: 1, canceladas: 1, personas: 10 });
  assert.equal(r.ocupacion.nochesHabitacion, 15);
  assert.equal(r.ocupacion.nochesOcupadas, 5); // 2 hab x 2 noches + 1
  assert.equal(r.ocupacion.diasLibres, 1); // el 3 de enero
  assert.deepEqual(r.porDia[2].conPre, ['cuadruple']);
  assert.deepEqual(r.dinero, { total: 490, adelantos: 130, cobrado: 190, pendiente: 300, adicionales: 0, prePotencial: 150, retenidoCanceladas: 50 });
  assert.equal(r.pendientes.length, 1);
});
