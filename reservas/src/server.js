// Panel de reservas de Posada Bitácora.
// Todo vive bajo /gestion/<ACCESS_TOKEN>/ : sin el token correcto la ruta responde 404.

import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { conectar } from './db.js';
import { crearApi } from './api.js';

const { MONGODB_URI, DB_NAME = 'posada_bitacora', ACCESS_TOKEN = '', PORT = '4100', HOST = '127.0.0.1' } = process.env;
if (!MONGODB_URI) throw new Error('Falta MONGODB_URI');
if (ACCESS_TOKEN.length < 16) throw new Error('ACCESS_TOKEN debe tener al menos 16 caracteres');

const { db } = await conectar(MONGODB_URI, DB_NAME);
const carpetaPublica = fileURLToPath(new URL('../public/', import.meta.url));
const token = Buffer.from(ACCESS_TOKEN);
const tokenValido = (t) => {
  const b = Buffer.from(String(t));
  return b.length === token.length && timingSafeEqual(b, token);
};
const noEncontrado = (req, res) => res.status(404).type('text').send('Not found');

const panel = express.Router();
panel.use((req, res, next) => {
  // El token va en la URL: que no se guarde en cachés ni se filtre a otros sitios.
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  next();
});
panel.use('/api', express.json({ limit: '200kb' }), crearApi(db));
panel.use(express.static(carpetaPublica, { cacheControl: false, etag: false, index: 'index.html' }));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(
  '/gestion/:token',
  (req, res, next) => {
    if (!tokenValido(req.params.token)) return noEncontrado(req, res);
    // Sin la barra final, las rutas relativas de la página (app.js, api/...) no funcionan.
    if (req.originalUrl.split('?')[0] === `/gestion/${req.params.token}`) return res.redirect(301, `/gestion/${req.params.token}/`);
    next();
  },
  panel,
);
app.use(noEncontrado);
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  const status = err.status ?? err.statusCode ?? 500;
  res.status(status).json({ error: status === 400 ? 'Los datos enviados no son válidos.' : 'Ocurrió un error en el servidor. Intenta de nuevo.' });
});

app.listen(Number(PORT), HOST, () => console.log(`Panel de reservas escuchando en http://${HOST}:${PORT}/gestion/…/ (base: ${DB_NAME})`));
