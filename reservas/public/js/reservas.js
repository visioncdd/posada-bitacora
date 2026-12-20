import { html, useState, useEffect, useMemo, useRef } from './ui.js';
import { api, hoy, sumarDias, pad, plural, rango, usd, corto, nombreMes, inicialDia, ESTADOS } from './lib.js';
import { BadgeEstado, Cargando, MensajeError } from './componentes.js';

const FILTROS = [
  ['proximas', 'Próximas'],
  ['pre', 'Pre reservas'],
  ['pendientes', 'Por cobrar'],
  ['todas', 'Todas'],
  ['canceladas', 'Canceladas'],
];

export function Reservas({ habitaciones, version, acciones }) {
  const [modo, setModo] = useState('lista');
  const [filtro, setFiltro] = useState('proximas');
  const [busqueda, setBusqueda] = useState('');
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('reservas')
      .then(setLista)
      .catch((e) => setError(e.message));
  }, [version]);

  const nombres = useMemo(() => new Map(habitaciones.map((h) => [String(h._id), corto(h.nombre)])), [habitaciones]);

  const visibles = useMemo(() => {
    if (!lista) return [];
    const h = hoy();
    const t = busqueda.trim().toLowerCase();
    let l = t ? lista.filter((r) => r.cliente.nombre.toLowerCase().includes(t) || (r.cliente.telefono || '').includes(t)) : lista;
    if (filtro === 'proximas') l = l.filter((r) => r.estado !== 'cancelada' && r.salida >= h);
    if (filtro === 'pre') l = l.filter((r) => r.estado === 'pre');
    if (filtro === 'pendientes') l = l.filter((r) => (r.estado === 'confirmada' || r.estado === 'cumplida') && r.saldo > 0);
    if (filtro === 'canceladas') l = l.filter((r) => r.estado === 'cancelada');
    if (filtro === 'todas') l = [...l].reverse();
    return l;
  }, [lista, filtro, busqueda]);

  return html`
    <section class="card">
      <div class="cab-seccion">
        <h1>Reservas</h1>
        <div class="segmentos" role="tablist">
          <button type="button" class=${modo === 'lista' ? 'activo' : ''} onClick=${() => setModo('lista')}>Lista</button>
          <button type="button" class=${modo === 'calendario' ? 'activo' : ''} onClick=${() => setModo('calendario')}>Calendario</button>
        </div>
      </div>
      <${MensajeError} texto=${error} />
      ${!lista && !error ? html`<${Cargando} />` : null}
      ${lista && modo === 'calendario' ? html`<${Calendario} lista=${lista} habitaciones=${habitaciones} acciones=${acciones} />` : null}
      ${lista && modo === 'lista'
        ? html`
            <div class="filtros">
              ${FILTROS.map(([id, txt]) => html`<button type="button" key=${id} class="chip ${filtro === id ? 'activo' : ''}" onClick=${() => setFiltro(id)}>${txt}</button>`)}
            </div>
            <input class="buscar" type="search" placeholder="Buscar por nombre o teléfono" value=${busqueda} onInput=${(e) => setBusqueda(e.target.value)} />
            ${visibles.length === 0
              ? html`<p class="vacio">No hay reservas aquí.</p>`
              : html`<div class="lista-reservas">${visibles.map((r) => html`<${TarjetaReserva} key=${r.id} r=${r} nombres=${nombres} onVer=${() => acciones.ver(r.id)} />`)}</div>`}
          `
        : null}
    </section>
  `;
}

export function TarjetaReserva({ r, nombres, onVer }) {
  return html`
    <button type="button" class="tarjeta-reserva ${r.estado}" onClick=${onVer}>
      <div class="fila">
        <strong>${r.cliente.nombre}</strong>
        <span class="badges">
          <${BadgeEstado} estado=${r.estado} />
          ${r.pagadoCompleto ? html`<span class="badge ok">Pagado</span>` : null}
        </span>
      </div>
      <div class="fechas">${rango(r.entrada, r.salida)} · ${plural(r.noches, 'noche', 'noches')}</div>
      <div class="sub">${plural(r.personas, 'persona', 'personas')} · ${r.habitaciones.map((id) => nombres.get(id) ?? id).join(', ')}</div>
      <div class="montos">
        <span>Total ${usd(r.totalGeneral)}</span>
        <span>Abonado ${usd(r.abonado)}</span>
        ${r.saldo > 0 && r.estado !== 'cancelada' ? html`<span class="debe">Debe ${usd(r.saldo)}</span>` : null}
      </div>
    </button>
  `;
}

function Calendario({ lista, habitaciones, acciones }) {
  const [mes, setMes] = useState(() => hoy().slice(0, 7));
  const dias = useMemo(() => {
    const [y, m] = mes.split('-').map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => `${mes}-${pad(i + 1)}`);
  }, [mes]);
  const mover = (d) => {
    const [y, m] = mes.split('-').map(Number);
    setMes(new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7));
  };
  const activas = habitaciones.filter((h) => h.activa !== false);
  const vigentes = lista.filter((r) => r.estado !== 'cancelada');
  const h = hoy();

  // En el mes actual, la tabla arranca mostrando el día de hoy (en el móvil no caben 31 días).
  const scroll = useRef(null);
  useEffect(() => {
    if (!scroll.current) return;
    scroll.current.scrollLeft = mes === h.slice(0, 7) ? Math.max(0, (Number(h.slice(8)) - 3) * 34) : 0;
  }, [mes]);

  // Para cada habitación y noche: la reserva que la ocupa (o la pre reserva, si solo hay esa).
  const enCelda = (hab, d) => {
    const ahi = vigentes.filter((r) => r.habitaciones.includes(hab) && r.entrada <= d && d < r.salida);
    return ahi.find((r) => r.estado !== 'pre') ?? ahi[0] ?? null;
  };

  return html`
    <div class="calendario">
      <div class="cal-nav">
        <button type="button" class="btn btn-ghost" onClick=${() => mover(-1)} aria-label="Mes anterior">‹</button>
        <strong>${nombreMes(mes)}</strong>
        <button type="button" class="btn btn-ghost" onClick=${() => mover(1)} aria-label="Mes siguiente">›</button>
      </div>
      <div class="cal-scroll" ref=${scroll}>
        <table class="cal">
          <thead>
            <tr>
              <th class="fija"></th>
              ${dias.map((d) => html`<th key=${d} class=${d === h ? 'hoy' : ''}><small>${inicialDia(d)}</small>${Number(d.slice(8))}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${activas.map((hab) => {
              const id = String(hab._id);
              return html`<tr key=${id}>
                <th class="fija">${corto(hab.nombre)}<small>${hab.capacidad}</small></th>
                ${dias.map((d) => {
                  const r = enCelda(id, d);
                  if (!r) {
                    return html`<td key=${d} class="libre ${d === h ? 'hoy' : ''}" title="Libre: toca para reservar" onClick=${() => acciones.nueva({ entrada: d, salida: sumarDias(d, 1), habitaciones: [id] })}></td>`;
                  }
                  const inicio = r.entrada === d || d === dias[0];
                  return html`<td key=${d} class="ocupada ${ESTADOS[r.estado].clase} ${inicio ? 'inicio' : ''}" title=${`${r.cliente.nombre} · ${ESTADOS[r.estado].etiqueta}`} onClick=${() => acciones.ver(r.id)}>
                    ${inicio ? html`<span>${r.cliente.nombre.split(' ')[0]}</span>` : null}
                  </td>`;
                })}
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
      <div class="leyenda">
        <span><i class="ok"></i>Confirmada</span>
        <span><i class="hecha"></i>Cumplida</span>
        <span><i class="pre"></i>Pre reserva</span>
        <span><i class="libre"></i>Libre (toca para reservar)</span>
      </div>
    </div>
  `;
}
