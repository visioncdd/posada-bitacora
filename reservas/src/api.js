import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { esFecha, sumarDias, contarNoches } from './fechas.js';
import {
  normalizarHabitacion,
  normalizarReserva,
  conCalculos,
  encontrarConflictos,
  calcularAvisos,
  calcularDisponibilidad,
  calcularReporte,
  textoRango,
} from './reglas.js';

// Campos que la página puede cambiar con PATCH /reservas/:id
const CAMPOS_RESERVA = ['cliente', 'personas', 'entrada', 'salida', 'habitaciones', 'estado', 'montoHospedaje', 'adelanto', 'adicionales', 'pagos', 'notas'];
const MAX_DIAS_REPORTE = 400;

const idReserva = (s) => (ObjectId.isValid(s) && String(s).length === 24 ? new ObjectId(s) : null);
const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function crearApi(db) {
  const api = Router();
  const H = db.collection('habitaciones');
  const R = db.collection('reservas');

  const habitaciones = () => H.find().sort({ orden: 1, capacidad: -1 }).toArray();
  /** Reservas no canceladas que tocan el rango [desde, hastaExcl). */
  const reservasQueTocan = (desde, hastaExcl, { conCanceladas = false } = {}) =>
    R.find({ ...(conCanceladas ? {} : { estado: { $ne: 'cancelada' } }), entrada: { $lt: hastaExcl }, salida: { $gt: desde } }).toArray();

  /** Valida, revisa choques y devuelve { doc, avisos } o responde con el error. */
  async function prepararReserva(datos, res, _id) {
    const habs = await habitaciones();
    const { doc, errores } = normalizarReserva(datos, habs);
    if (errores.length) {
      res.status(400).json({ error: errores.join(' ') });
      return null;
    }
    if (_id) doc._id = _id;
    const cercanas = await reservasQueTocan(doc.entrada, doc.salida);
    const conflictos = encontrarConflictos(doc, cercanas);
    if (conflictos.length) {
      const nombres = new Map(habs.map((h) => [String(h._id), h.nombre]));
      const detalle = conflictos.map((c) => `${c.habitaciones.map((h) => nombres.get(h) ?? h).join(', ')} ya está reservada por ${c.cliente} (${textoRango(c)})`);
      res.status(409).json({ error: `No se puede guardar: ${detalle.join('; ')}.`, conflictos });
      return null;
    }
    return { doc, avisos: calcularAvisos(doc, cercanas, habs) };
  }

  // ------------------------------------------------------------ habitaciones

  api.get('/habitaciones', async (req, res) => res.json(await habitaciones()));

  api.post('/habitaciones', async (req, res) => {
    const { doc, errores } = normalizarHabitacion(req.body);
    if (errores.length) return res.status(400).json({ error: errores.join(' ') });
    const ultima = await H.find().sort({ orden: -1 }).limit(1).next();
    const nueva = { _id: new ObjectId().toHexString(), orden: (ultima?.orden ?? 0) + 1, ...doc, creada: new Date() };
    await H.insertOne(nueva);
    res.status(201).json(nueva);
  });

  api.put('/habitaciones/:id', async (req, res) => {
    const actual = await H.findOne({ _id: req.params.id });
    if (!actual) return res.status(404).json({ error: 'Esa habitación no existe.' });
    const { doc, errores } = normalizarHabitacion({ ...actual, ...req.body });
    if (errores.length) return res.status(400).json({ error: errores.join(' ') });
    await H.updateOne({ _id: req.params.id }, { $set: { ...doc, actualizada: new Date() } });
    res.json(await H.findOne({ _id: req.params.id }));
  });

  api.delete('/habitaciones/:id', async (req, res) => {
    const usadas = await R.countDocuments({ habitaciones: req.params.id });
    if (usadas) return res.status(409).json({ error: `Esta habitación aparece en ${usadas} reserva(s). Desactívala en lugar de borrarla.` });
    const { deletedCount } = await H.deleteOne({ _id: req.params.id });
    if (!deletedCount) return res.status(404).json({ error: 'Esa habitación no existe.' });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------- disponibilidad

  api.get('/disponibilidad', async (req, res) => {
    const { entrada, salida, excluir } = req.query;
    const personas = Number.parseInt(req.query.personas, 10) || 0;
    if (!esFecha(entrada) || !esFecha(salida) || entrada >= salida) return res.status(400).json({ error: 'Revisa las fechas: la salida debe ser después de la entrada.' });
    if (contarNoches(entrada, salida) > 120) return res.status(400).json({ error: 'El rango no puede pasar de 120 noches.' });
    const [habs, reservas] = await Promise.all([habitaciones(), reservasQueTocan(entrada, salida)]);
    res.json(calcularDisponibilidad({ habitaciones: habs, reservas, entrada, salida, personas, excluirId: excluir }));
  });

  // ---------------------------------------------------------------- reservas

  api.get('/reservas', async (req, res) => {
    const { desde, hasta, estado, q } = req.query;
    const filtro = {};
    if (esFecha(desde) && esFecha(hasta)) Object.assign(filtro, { entrada: { $lt: sumarDias(hasta, 1) }, salida: { $gt: desde } });
    if (estado) filtro.estado = String(estado);
    if (q) filtro['cliente.nombre'] = { $regex: escaparRegex(String(q).slice(0, 60)), $options: 'i' };
    const lista = await R.find(filtro).sort({ entrada: 1 }).limit(2000).toArray();
    res.json(lista.map(conCalculos));
  });

  api.get('/reservas/:id', async (req, res) => {
    const _id = idReserva(req.params.id);
    const r = _id && (await R.findOne({ _id }));
    if (!r) return res.status(404).json({ error: 'Esa reserva no existe.' });
    res.json(conCalculos(r));
  });

  api.post('/reservas', async (req, res) => {
    const listo = await prepararReserva(req.body, res, new ObjectId());
    if (!listo) return;
    const ahora = new Date();
    await R.insertOne({ ...listo.doc, creada: ahora, actualizada: ahora });
    res.status(201).json({ reserva: conCalculos(listo.doc), avisos: listo.avisos });
  });

  api.patch('/reservas/:id', async (req, res) => {
    const _id = idReserva(req.params.id);
    const actual = _id && (await R.findOne({ _id }));
    if (!actual) return res.status(404).json({ error: 'Esa reserva no existe.' });
    const cambios = Object.fromEntries(CAMPOS_RESERVA.filter((c) => req.body && c in req.body).map((c) => [c, req.body[c]]));
    const listo = await prepararReserva({ ...actual, ...cambios }, res, _id);
    if (!listo) return;
    const guardada = { ...listo.doc, creada: actual.creada, actualizada: new Date() };
    await R.replaceOne({ _id }, guardada);
    res.json({ reserva: conCalculos(guardada), avisos: listo.avisos });
  });

  api.delete('/reservas/:id', async (req, res) => {
    const _id = idReserva(req.params.id);
    const { deletedCount } = _id ? await R.deleteOne({ _id }) : { deletedCount: 0 };
    if (!deletedCount) return res.status(404).json({ error: 'Esa reserva no existe.' });
    res.json({ ok: true });
  });

  // ----------------------------------------------------------------- reporte

  api.get('/reporte', async (req, res) => {
    const { desde, hasta } = req.query;
    if (!esFecha(desde) || !esFecha(hasta) || desde > hasta) return res.status(400).json({ error: 'Revisa el rango de fechas del reporte.' });
    if (contarNoches(desde, hasta) > MAX_DIAS_REPORTE) return res.status(400).json({ error: `El reporte puede cubrir hasta ${MAX_DIAS_REPORTE} días.` });
    const [habs, reservas] = await Promise.all([habitaciones(), reservasQueTocan(desde, sumarDias(hasta, 1), { conCanceladas: true })]);
    res.json(calcularReporte({ habitaciones: habs, reservas, desde, hasta }));
  });

  api.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
  return api;
}
