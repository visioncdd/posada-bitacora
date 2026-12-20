import { MongoClient } from 'mongodb';
import { HABITACIONES_INICIALES } from './habitaciones-iniciales.js';

export async function conectar(uri, nombreBase) {
  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 5 });
  await cliente.connect();
  const db = cliente.db(nombreBase);

  const reservas = db.collection('reservas');
  await reservas.createIndexes([{ key: { entrada: 1 } }, { key: { salida: 1 } }, { key: { habitaciones: 1 } }, { key: { estado: 1 } }]);

  // La primera vez se cargan las habitaciones de la web, así la dueña no tiene que crearlas.
  const habitaciones = db.collection('habitaciones');
  if ((await habitaciones.countDocuments()) === 0) {
    await habitaciones.insertMany(HABITACIONES_INICIALES.map((h) => ({ ...h, creada: new Date() })));
    console.log(`Habitaciones iniciales cargadas: ${HABITACIONES_INICIALES.length}`);
  }
  return { db, cliente };
}
