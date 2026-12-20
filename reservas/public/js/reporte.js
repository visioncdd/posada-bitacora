import { html, useState, useEffect, useMemo } from './ui.js';
import { api, hoy, sumarDias, rangoMes, usd, plural, rango, diaMes, inicialDia, corto } from './lib.js';
import { Cargando, MensajeError } from './componentes.js';
import { TarjetaReserva } from './reservas.js';

const ATAJOS = [
  ['Este mes', () => rangoMes(0)],
  ['Mes que viene', () => rangoMes(1)],
  ['Próximos 30 días', () => ({ desde: hoy(), hasta: sumarDias(hoy(), 29) })],
  ['Mes pasado', () => rangoMes(-1)],
];

export function Reporte({ version, acciones }) {
  const [r, setR] = useState(() => rangoMes(0));
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [verDias, setVerDias] = useState(false);

  useEffect(() => {
    if (!r.desde || !r.hasta || r.desde > r.hasta) return setError('La fecha "hasta" debe ser igual o posterior a "desde".');
    setError('');
    let vigente = true;
    api(`reporte?desde=${r.desde}&hasta=${r.hasta}`)
      .then((d) => vigente && setDatos(d))
      .catch((e) => vigente && setError(e.message));
    return () => {
      vigente = false;
    };
  }, [r.desde, r.hasta, version]);

  const nombres = useMemo(() => new Map((datos?.habitaciones ?? []).map((h) => [h.id, corto(h.nombre)])), [datos]);

  return html`
    <section class="card">
      <h1>Reporte</h1>
      <div class="dos">
        <label class="campo"><span>Desde</span><input type="date" value=${r.desde} onInput=${(e) => setR((p) => ({ ...p, desde: e.target.value }))} /></label>
        <label class="campo"><span>Hasta</span><input type="date" value=${r.hasta} min=${r.desde} onInput=${(e) => setR((p) => ({ ...p, hasta: e.target.value }))} /></label>
      </div>
      <div class="filtros">${ATAJOS.map(([txt, f]) => html`<button type="button" key=${txt} class="chip" onClick=${() => setR(f())}>${txt}</button>`)}</div>
      <${MensajeError} texto=${error} />
    </section>

    ${!datos && !error ? html`<${Cargando} />` : null}
    ${datos
      ? html`
          <section class="card">
            <h2>${rango(datos.desde, datos.hasta)} · ${plural(datos.dias, 'día', 'días')}</h2>
            <div class="cifras">
              <div class="cifra-card"><strong>${datos.conteo.reservas}</strong><span>reservas</span><small>${datos.conteo.confirmadas} confirmadas · ${datos.conteo.cumplidas} cumplidas</small></div>
              <div class="cifra-card"><strong>${datos.ocupacion.porcentaje}%</strong><span>ocupación</span><small>${datos.ocupacion.nochesOcupadas} de ${datos.ocupacion.nochesHabitacion} noches-habitación</small></div>
              <div class="cifra-card"><strong>${datos.conteo.personas}</strong><span>huéspedes</span></div>
              <div class="cifra-card pre"><strong>${datos.conteo.pre}</strong><span>pre reservas</span><small>${datos.dinero.prePotencial ? `posible ${usd(datos.dinero.prePotencial)}` : 'sin montos'}</small></div>
            </div>
          </section>

          <section class="card">
            <h2>Dinero</h2>
            <table class="cuentas grande">
              <tbody>
                <tr><td>Total reservado<small>incluye ${usd(datos.dinero.adicionales)} en traslados y paseos</small></td><td>${usd(datos.dinero.total)}</td></tr>
                <tr><td>Adelantos recibidos</td><td>${usd(datos.dinero.adelantos)}</td></tr>
                <tr><td>Cobrado en total<small>adelantos + pagos</small></td><td>${usd(datos.dinero.cobrado)}</td></tr>
                <tr class="total debe"><td>Pendiente por cobrar</td><td>${usd(datos.dinero.pendiente)}</td></tr>
                ${datos.conteo.canceladas
                  ? html`<tr class="sub"><td>${plural(datos.conteo.canceladas, 'reserva cancelada', 'reservas canceladas')}<small>lo que habían pagado</small></td><td>${usd(datos.dinero.retenidoCanceladas)}</td></tr>`
                  : null}
              </tbody>
            </table>
            <p class="ayuda">Se cuentan las reservas confirmadas y cumplidas con al menos una noche en este rango.</p>
          </section>

          <section class="card">
            <h2>Días disponibles</h2>
            <div class="cifras tres">
              <div class="cifra-card libre"><strong>${datos.ocupacion.diasLibres}</strong><span>todo libre</span></div>
              <div class="cifra-card parcial"><strong>${datos.ocupacion.diasParciales}</strong><span>con algo libre</span></div>
              <div class="cifra-card lleno"><strong>${datos.ocupacion.diasLlenos}</strong><span>llenos</span></div>
            </div>
            <button type="button" class="btn btn-texto" onClick=${() => setVerDias(!verDias)}>${verDias ? 'Ocultar día por día' : 'Ver día por día'}</button>
            ${verDias
              ? html`<ul class="dias">
                  ${datos.porDia.map(
                    (d) => html`<li key=${d.fecha} class=${d.libres.length === 0 ? 'lleno' : d.ocupadas.length === 0 ? 'libre' : ''}>
                      <span class="dia"><small>${inicialDia(d.fecha)}</small>${diaMes(d.fecha)}</span>
                      <span class="cuadros">
                        ${datos.habitaciones.map((h) => html`<i key=${h.id} class=${d.ocupadas.includes(h.id) ? 'ok' : d.conPre.includes(h.id) ? 'pre' : 'libre'} title=${h.nombre}></i>`)}
                      </span>
                      <span class="libres-dia">${d.libres.length ? d.libres.map((id) => nombres.get(id)).join(', ') : 'Lleno'}</span>
                    </li>`,
                  )}
                </ul>`
              : null}
          </section>

          ${datos.pendientes.length
            ? html`<section class="card">
                <h2>Por cobrar</h2>
                <ul class="pendientes">
                  ${datos.pendientes.map(
                    (p) => html`<li key=${p.id}>
                      <button type="button" class="enlace-fila" onClick=${() => acciones.ver(p.id)}>
                        <span><strong>${p.cliente.nombre}</strong><small>${rango(p.entrada, p.salida)}</small></span>
                        <span class="debe">${usd(p.saldo)}</span>
                      </button>
                    </li>`,
                  )}
                </ul>
              </section>`
            : null}

          <section class="card">
            <h2>Reservas en el rango</h2>
            ${datos.reservas.length + datos.pre.length === 0
              ? html`<p class="vacio">No hay reservas en estas fechas.</p>`
              : html`<div class="lista-reservas">
                  ${[...datos.reservas, ...datos.pre].map((x) => html`<${TarjetaReserva} key=${x.id} r=${x} nombres=${nombres} onVer=${() => acciones.ver(x.id)} />`)}
                </div>`}
          </section>
        `
      : null}
  `;
}
