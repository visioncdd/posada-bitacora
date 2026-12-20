import { html, useState } from './ui.js';
import { api, avisar, corto } from './lib.js';
import { Modal, Contador, MensajeError } from './componentes.js';

export function Habitaciones({ habitaciones, acciones }) {
  const [editando, setEditando] = useState(null); // habitación o {} para una nueva
  const total = habitaciones.filter((h) => h.activa !== false).reduce((t, h) => t + h.capacidad, 0);
  return html`
    <section class="card">
      <div class="cab-seccion">
        <h1>Habitaciones</h1>
        <button type="button" class="btn btn-ghost" onClick=${() => setEditando({})}>+ Nueva</button>
      </div>
      <p class="ayuda">${habitaciones.filter((h) => h.activa !== false).length} habitaciones activas · ${total} puestos en total.</p>
      <ul class="lista-habitaciones">
        ${habitaciones.map(
          (h) => html`<li key=${h._id} class=${h.activa === false ? 'inactiva' : ''}>
            <button type="button" class="enlace-fila" onClick=${() => setEditando(h)}>
              <span>
                <strong>${corto(h.nombre)}</strong>
                <small>${h.camas}${h.notas ? ` · ${h.notas}` : ''}</small>
                ${h.activa === false ? html`<small class="mala">Desactivada: no se ofrece en la disponibilidad</small>` : null}
              </span>
              <span class="capacidad"><strong>${h.capacidad}</strong><small>personas</small></span>
            </button>
          </li>`,
        )}
      </ul>
    </section>
    ${editando ? html`<${EditarHabitacion} h=${editando} onCerrar=${() => setEditando(null)} onGuardada=${() => { setEditando(null); acciones.refrescar(); }} />` : null}
  `;
}

function EditarHabitacion({ h, onCerrar, onGuardada }) {
  const nueva = !h._id;
  const [f, setF] = useState({ nombre: h.nombre ?? 'Habitación ', capacidad: h.capacidad ?? 2, camas: h.camas ?? '', notas: h.notas ?? '', activa: h.activa !== false });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (c, v) => setF((p) => ({ ...p, [c]: v }));

  async function guardar(e) {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      await api(nueva ? 'habitaciones' : `habitaciones/${h._id}`, { method: nueva ? 'POST' : 'PUT', body: { ...f, capacidad: Number(f.capacidad) } });
      avisar(nueva ? 'Habitación creada' : 'Habitación guardada');
      onGuardada();
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function borrar() {
    if (!confirm(`¿Borrar la ${f.nombre}? Si ya tiene reservas no se podrá: en ese caso desactívala.`)) return;
    try {
      await api(`habitaciones/${h._id}`, { method: 'DELETE' });
      avisar('Habitación borrada');
      onGuardada();
    } catch (err) {
      setError(err.message);
    }
  }

  return html`
    <${Modal} titulo=${nueva ? 'Nueva habitación' : corto(h.nombre)} onCerrar=${onCerrar}>
      <form class="formulario" onSubmit=${guardar}>
        <label class="campo"><span>Nombre</span><input value=${f.nombre} onInput=${(e) => cambiar('nombre', e.target.value)} /></label>
        <div class="campo"><span>Capacidad (personas)</span><${Contador} valor=${f.capacidad} max=${50} onCambio=${(v) => cambiar('capacidad', v)} /></div>
        <label class="campo"><span>Camas</span><input value=${f.camas} onInput=${(e) => cambiar('camas', e.target.value)} placeholder="2 matrimoniales + 1 individual" /></label>
        <label class="campo"><span>Notas</span><input value=${f.notas} onInput=${(e) => cambiar('notas', e.target.value)} placeholder="Baño privado, aire acondicionado…" /></label>
        <label class="interruptor">
          <input type="checkbox" checked=${f.activa} onChange=${(e) => cambiar('activa', e.target.checked)} />
          <span>Activa (si la desactivas, deja de ofrecerse, por ejemplo mientras está en reparación)</span>
        </label>
        <${MensajeError} texto=${error} />
        <div class="botones">
          <button class="btn btn-primary" disabled=${ocupado}>${nueva ? 'Crear' : 'Guardar'}</button>
          <button type="button" class="btn btn-ghost" onClick=${onCerrar}>Cancelar</button>
        </div>
        ${!nueva ? html`<button type="button" class="btn btn-texto peligro" onClick=${borrar}>Borrar habitación</button>` : null}
      </form>
    <//>
  `;
}
