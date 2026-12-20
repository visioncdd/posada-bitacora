# Panel de reservas

Página privada para que la dueña de la posada administre habitaciones, disponibilidad, reservas y cobros.
Vive en `https://posadabitacora.com/gestion/<ACCESS_TOKEN>/`: sin el token correcto la ruta responde 404.

- `src/`: servidor (Node + Express 5 + MongoDB Atlas). `reglas.js` tiene la lógica de disponibilidad, montos y reporte.
- `public/`: la página (Preact + htm desde unpkg, sin compilar).
- `test/`: pruebas de la lógica (`npm test`).
- `deploy/`: servicio de systemd y bloque de nginx.

## Reglas

- Una estadía va de la noche de `entrada` hasta el día de `salida` (check-out), que ya no cuenta como noche.
- **Confirmada** y **cumplida** ocupan la habitación: no se puede guardar otra reserva encima.
- **Pre reserva** no ocupa: solo aparece como aviso.
- **Cancelada** libera las habitaciones.
- Montos en dólares. Total = hospedaje + traslados y paseos. Saldo = total − adelanto − pagos.
- Las 5 habitaciones de la web se cargan solas la primera vez que arranca el servidor.

## Servidor

```sh
# Desplegar cambios
cd /var/www/posada-bitacora && git pull
cd reservas && PATH=/root/.nvm/versions/node/v22.20.0/bin:$PATH npm ci --omit=dev
systemctl restart posada-reservas

# Ver estado y logs
systemctl status posada-reservas
journalctl -u posada-reservas -n 50
```

Instalación inicial: copiar `deploy/posada-reservas.service` a `/etc/systemd/system/`, crear `/etc/posada-reservas/env`
(ver `.env.example`, permisos 600), añadir `deploy/nginx-location.conf` al bloque de posadabitacora.com, y luego
`systemctl daemon-reload && systemctl enable --now posada-reservas && nginx -t && systemctl reload nginx`.
