import { html, useEffect, useState, useRef } from './ui.js';
import { ESTADOS } from './lib.js';

/** Pone el cursor en el campo al aparecer (el atributo autofocus no sirve en partes que se abren después). */
export function useFoco(activo = true) {
  const ref = useRef(null);
  useEffect(() => {
    if (activo) ref.current?.focus();
  }, []);
  return ref;
}

export function Modal({ titulo, onCerrar, children }) {
  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    document.body.classList.add('sin-scroll');
    return () => {
      window.removeEventListener('keydown', tecla);
      document.body.classList.remove('sin-scroll');
    };
  }, []);
  return html`
    <div class="velo" onClick=${(e) => e.target === e.currentTarget && onCerrar()}>
      <div class="hoja" role="dialog" aria-modal="true" aria-label=${titulo}>
        <div class="hoja-cab">
          <h2>${titulo}</h2>
          <button type="button" class="icono" onClick=${onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div class="hoja-cuerpo">${children}</div>
      </div>
    </div>
  `;
}

export const BadgeEstado = ({ estado }) => html`<span class="badge ${ESTADOS[estado]?.clase}">${ESTADOS[estado]?.etiqueta ?? estado}</span>`;

export function Contador({ valor, min = 1, max = 99, onCambio }) {
  const n = Number(valor) || 0;
  return html`
    <div class="contador">
      <button type="button" aria-label="Menos" onClick=${() => onCambio(Math.max(min, n - 1))}>−</button>
      <input type="number" inputmode="numeric" min=${min} max=${max} value=${valor} onInput=${(e) => onCambio(e.target.value === '' ? '' : Math.max(min, Math.min(max, Number(e.target.value))))} />
      <button type="button" aria-label="Más" onClick=${() => onCambio(Math.min(max, n + 1))}>+</button>
    </div>
  `;
}

/** Avisos flotantes que llegan por el evento 'aviso' (ver lib.avisar). */
export function Avisos() {
  const [lista, setLista] = useState([]);
  useEffect(() => {
    const llega = (e) => {
      const id = Math.random();
      setLista((l) => [...l, { id, ...e.detail }]);
      setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), e.detail.tipo === 'ok' ? 2500 : 6000);
    };
    window.addEventListener('aviso', llega);
    return () => window.removeEventListener('aviso', llega);
  }, []);
  return html`<div class="avisos" aria-live="polite">${lista.map((a) => html`<div key=${a.id} class="aviso-flotante ${a.tipo}">${a.mensaje}</div>`)}</div>`;
}

export const Cargando = () => html`<p class="cargando">Cargando…</p>`;
export const MensajeError = ({ texto }) => (texto ? html`<p class="error">${texto}</p>` : null);
