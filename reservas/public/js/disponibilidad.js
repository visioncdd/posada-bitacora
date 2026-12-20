import { html, useState, useEffect } from './ui.js';
import { api, hoy, sumarDias, contarNoches, plural, rango, diaMes, fechaLarga, copiar, corto } from './lib.js';
import { Contador, MensajeError } from './componentes.js';

export function Disponibilidad({ version, acciones }) {
  const [f, setF] = useState(() => ({ entrada: hoy(), salida: sumarDias(hoy(), 1), personas: 2 }));
  const [res, setRes] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const cambiar = (campo, valor) =>
    setF((p) => {
      const n = { ...p, [campo]: valor };
      if (campo === 'entrada' && valor && n.salida <= valor) n.salida = sumarDias(valor, 1);
      return n;
    });

  async function consultar(e) {
    e?.preventDefault();
    if (!f.entrada || !f.salida || f.salida <= f.entrada) return setError('La salida debe ser después de la llegada.');
    if (!(Number(f.personas) >= 1)) return setError('Indica cuántas personas son.');
    setError('');
    setCargando(true);
    try {
      setRes(await api(`disponibilidad?entrada=${f.entrada}&salida=${f.salida}&personas=${f.personas}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  // Si se guardó o cambió una reserva, se actualiza la consulta que está en pantalla.
  useEffect(() => {
    if (res) consultar();
  }, [version]);

  const noches = f.entrada && f.salida > f.entrada ? contarNoches(f.entrada, f.salida) : 0;
  return html`
    <section class="card">
      <h1>¿Hay disponibilidad?</h1>
      <form class="consulta" onSubmit=${consultar}>
        <label class="campo">
          <span>Llegada</span>
          <input type="date" value=${f.entrada} required onInput=${(e) => cambiar('entrada', e.target.value)} />
        </label>
        <label class="campo">
          <span>Salida</span>
          <input type="date" value=${f.salida} min=${f.entrada ? sumarDias(f.entrada, 1) : ''} required onInput=${(e) => cambiar('salida', e.target.value)} />
        </label>
        <div class="campo">
          <span>Personas</span>
          <${Contador} valor=${f.personas} onCambio=${(v) => cambiar('personas', v)} />
        </div>
        <button class="btn btn-primary ancho" disabled=${cargando}>
          ${cargando ? 'Consultando…' : noches ? `Consultar · ${plural(noches, 'noche', 'noches')}` : 'Consultar'}
        </button>
      </form>
      <${MensajeError} texto=${error} />
    </section>
    ${res && html`<${Resultado} res=${res} acciones=${acciones} />`}
  `;
}

function Resultado({ res, acciones }) {
  const libres = res.habitaciones.filter((h) => h.estado === 'libre').length;
  return html`
    <section class="card">
      <div class="resumen-consulta">
        <div>
          <strong>${rango(res.entrada, res.salida)}</strong>
          <small>${plural(res.noches, 'noche', 'noches')} · ${plural(res.personas, 'persona', 'personas')}</small>
        </div>
        <div class="cifra">
          <strong>${libres}/${res.habitaciones.length}</strong>
          <small>libres · ${res.capacidadLibre} puestos</small>
        </div>
      </div>
      ${res.opciones.length === 0
        ? html`<div class="alerta mala">
            ${`No hay habitaciones libres para ${plural(res.personas, 'persona', 'personas')} en todas esas noches. `}
            ${res.capacidadLibre ? `Quedan ${res.capacidadLibre} puestos libres. ` : 'Está todo ocupado. '}
            Abajo puedes ver qué noches quedan libres en cada habitación.
          </div>`
        : html`
            <h2>Opciones para ${plural(res.personas, 'persona', 'personas')}</h2>
            <div class="opciones">${res.opciones.map((o, i) => html`<${Opcion} key=${i} n=${i + 1} o=${o} res=${res} acciones=${acciones} />`)}</div>
          `}
    </section>
    <section class="card">
      <h2>Cada habitación en esas fechas</h2>
      <ul class="lista-hab">${res.habitaciones.map((h) => html`<${EstadoHabitacion} key=${h.id} h=${h} acciones=${acciones} />`)}</ul>
    </section>
  `;
}

function mensajeWhatsapp(res, o) {
  const lineas = o.habitaciones.map((h) => `• ${h.nombre} (${plural(h.personas, 'persona', 'personas')})`);
  return [
    `¡Hola! Sí tenemos disponibilidad del ${fechaLarga(res.entrada)} al ${fechaLarga(res.salida)} (${plural(res.noches, 'noche', 'noches')}) para ${plural(res.personas, 'persona', 'personas')}:`,
    '',
    ...lineas,
    '',
    '¿Te gustaría reservar? La reserva se garantiza con el adelanto.',
  ].join('\n');
}

function Opcion({ n, o, res, acciones }) {
  const [copiado, setCopiado] = useState(false);
  async function copiarMensaje() {
    if (await copiar(mensajeWhatsapp(res, o))) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }
  }
  const reservar = () => acciones.nueva({ entrada: res.entrada, salida: res.salida, personas: res.personas, habitaciones: o.habitaciones.map((h) => h.id) });
  return html`
    <article class="opcion ${o.usaPrereserva ? 'con-pre' : ''}">
      <header>
        <strong>Opción ${n}</strong>
        <span class="badge ${o.sobrantes ? 'suave' : 'ok'}">${o.sobrantes ? `sobran ${plural(o.sobrantes, 'puesto', 'puestos')}` : 'justa'}</span>
      </header>
      <ul>
        ${o.habitaciones.map(
          (h) => html`<li key=${h.id}>
            <span>${corto(h.nombre)}${h.conPre ? html` <span class="marca-pre" title="Tiene una pre reserva">⚠</span>` : null}</span>
            <span class="num">${h.personas} de ${h.capacidad}</span>
          </li>`,
        )}
      </ul>
      ${o.usaPrereserva ? html`<p class="alerta aviso">Usa una habitación que tiene una pre reserva de otra persona.</p>` : null}
      <div class="botones">
        <button type="button" class="btn btn-primary" onClick=${reservar}>Reservar</button>
        <button type="button" class="btn btn-ghost" onClick=${copiarMensaje}>${copiado ? '¡Copiado!' : 'Copiar para WhatsApp'}</button>
      </div>
    </article>
  `;
}

const ETIQUETA = { libre: 'Libre', ocupada: 'Ocupada', parcial: 'Libre algunas noches' };

function EstadoHabitacion({ h, acciones }) {
  return html`
    <li class="hab-estado">
      <div class="fila">
        <div>
          <strong>${corto(h.nombre)}</strong>
          <small>Hasta ${h.capacidad} · ${h.camas}</small>
        </div>
        <span class="badge ${h.estado}">${ETIQUETA[h.estado]}</span>
      </div>
      ${h.estado === 'parcial' ? html`<p class="detalle">Noches libres: ${h.nochesLibres.map(diaMes).join(', ')}</p>` : null}
      ${h.ocupadaPor.map((r) => html`<button type="button" key=${r.id} class="enlace" onClick=${() => acciones.ver(r.id)}>Reservada por ${r.cliente} · ${rango(r.entrada, r.salida)}</button>`)}
      ${h.prereservas.map((r) => html`<button type="button" key=${r.id} class="enlace aviso" onClick=${() => acciones.ver(r.id)}>⚠ Pre reserva de ${r.cliente} · ${rango(r.entrada, r.salida)}</button>`)}
    </li>
  `;
}
