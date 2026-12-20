import { html, render, useState, useEffect } from './ui.js';
import { api, avisar } from './lib.js';
import { Avisos } from './componentes.js';
import { Disponibilidad } from './disponibilidad.js';
import { Reservas } from './reservas.js';
import { Reporte } from './reporte.js';
import { Habitaciones } from './habitaciones.js';
import { DetalleReserva } from './detalle.js';
import { FormularioReserva } from './formulario.js';

const VISTAS = [
  ['disponibilidad', 'Disponibilidad', '🔎'],
  ['reservas', 'Reservas', '📒'],
  ['reporte', 'Reporte', '📊'],
  ['habitaciones', 'Habitaciones', '🛏️'],
];
const vistaDeHash = () => {
  const v = location.hash.slice(1);
  return VISTAS.some(([id]) => id === v) ? v : 'disponibilidad';
};

function App() {
  const [vista, setVista] = useState(vistaDeHash);
  const [habitaciones, setHabitaciones] = useState([]);
  const [version, setVersion] = useState(0); // sube cada vez que cambian los datos
  const [formulario, setFormulario] = useState(null); // { reserva } o { inicial }
  const [detalle, setDetalle] = useState(null); // id de reserva

  useEffect(() => {
    api('habitaciones')
      .then(setHabitaciones)
      .catch((e) => avisar(e.message, 'error'));
  }, [version]);

  useEffect(() => {
    const alCambiar = () => setVista(vistaDeHash());
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const ir = (v) => {
    history.replaceState(null, '', `#${v}`);
    setVista(v);
    window.scrollTo(0, 0);
  };

  const acciones = {
    nueva: (inicial = {}) => {
      setDetalle(null);
      setFormulario({ inicial });
    },
    editar: (reserva) => {
      setDetalle(null);
      setFormulario({ reserva });
    },
    ver: (id) => setDetalle(id),
    refrescar: () => setVersion((v) => v + 1),
  };

  const props = { habitaciones, version, acciones };
  return html`
    <header class="barra">
      <div class="marca">
        <span class="timon" aria-hidden="true">⎈</span>
        <div><strong>Posada Bitácora</strong><small>Reservas</small></div>
      </div>
      <button type="button" class="btn btn-coral" onClick=${() => acciones.nueva()}>+ Reserva</button>
    </header>

    <nav class="pestanas" aria-label="Secciones">
      ${VISTAS.map(
        ([id, txt, icono]) => html`<button type="button" key=${id} class=${vista === id ? 'activa' : ''} aria-current=${vista === id ? 'page' : null} onClick=${() => ir(id)}>
          <span aria-hidden="true">${icono}</span>${txt}
        </button>`,
      )}
    </nav>

    <main class="contenido">
      ${vista === 'disponibilidad' ? html`<${Disponibilidad} ...${props} />` : null}
      ${vista === 'reservas' ? html`<${Reservas} ...${props} />` : null}
      ${vista === 'reporte' ? html`<${Reporte} ...${props} />` : null}
      ${vista === 'habitaciones' ? html`<${Habitaciones} ...${props} />` : null}
    </main>

    ${detalle ? html`<${DetalleReserva} key=${detalle} id=${detalle} habitaciones=${habitaciones} acciones=${acciones} onCerrar=${() => setDetalle(null)} />` : null}
    ${formulario ? html`<${FormularioReserva} ...${formulario} habitaciones=${habitaciones} acciones=${acciones} onCerrar=${() => setFormulario(null)} />` : null}
    <${Avisos} />
  `;
}

const raiz = document.getElementById('app');
raiz.textContent = '';
render(html`<${App} />`, raiz);
