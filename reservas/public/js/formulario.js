import { html, useState, useEffect, useMemo } from './ui.js';
import { api, avisar, hoy, sumarDias, contarNoches, plural, usd, leerMonto, corto, ESTADOS } from './lib.js';
import { Modal, Contador, MensajeError, useFoco } from './componentes.js';
import { ListaSugerencias } from './detalle.js';

const TIPOS = { traslado: 'Traslado', paseo: 'Paseo', otro: 'Otro' };
const aTexto = (n) => (n ? String(n).replace('.', ',') : '');

/** Formulario para crear una reserva nueva (con `inicial`) o editar una existente (con `reserva`). */
export function FormularioReserva({ reserva, inicial, habitaciones, acciones, onCerrar }) {
  const editando = Boolean(reserva);
  const [f, setF] = useState(() => {
    const base = reserva ?? {
      cliente: { nombre: '', telefono: '' },
      personas: 2,
      entrada: hoy(),
      salida: sumarDias(hoy(), 1),
      habitaciones: [],
      estado: 'pre',
      montoHospedaje: 0,
      adelanto: 0,
      adicionales: [],
      notas: '',
      ...inicial,
    };
    return {
      ...base,
      cliente: { ...base.cliente },
      montoHospedaje: aTexto(base.montoHospedaje),
      adelanto: aTexto(base.adelanto),
      adicionales: (base.adicionales ?? []).map((a) => ({ ...a, monto: aTexto(a.monto), fecha: a.fecha ?? '' })),
    };
  });
  const [disp, setDisp] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const foco = useFoco(!editando);

  const cambiar = (campo, valor) =>
    setF((p) => {
      const n = { ...p, [campo]: valor };
      if (campo === 'entrada' && valor && n.salida <= valor) n.salida = sumarDias(valor, 1);
      return n;
    });
  const cambiarCliente = (campo, valor) => setF((p) => ({ ...p, cliente: { ...p.cliente, [campo]: valor } }));

  // Estado de las habitaciones en las fechas elegidas (sin contar esta misma reserva).
  const fechasOk = f.entrada && f.salida && f.salida > f.entrada;
  useEffect(() => {
    if (!fechasOk) return setDisp(null);
    let vigente = true;
    api(`disponibilidad?entrada=${f.entrada}&salida=${f.salida}&personas=1${editando ? `&excluir=${reserva.id}` : ''}`)
      .then((d) => vigente && setDisp(d))
      .catch(() => vigente && setDisp(null));
    return () => {
      vigente = false;
    };
  }, [f.entrada, f.salida]);
  const estadoHab = useMemo(() => new Map((disp?.habitaciones ?? []).map((h) => [h.id, h])), [disp]);

  const alternar = (id) => setF((p) => ({ ...p, habitaciones: p.habitaciones.includes(id) ? p.habitaciones.filter((x) => x !== id) : [...p.habitaciones, id] }));
  const cambiarAdicional = (i, campo, valor) => setF((p) => ({ ...p, adicionales: p.adicionales.map((a, j) => (j === i ? { ...a, [campo]: valor } : a)) }));
  const agregarAdicional = () => setF((p) => ({ ...p, adicionales: [...p.adicionales, { tipo: 'paseo', descripcion: '', monto: '', fecha: '' }] }));
  const quitarAdicional = (i) => setF((p) => ({ ...p, adicionales: p.adicionales.filter((_, j) => j !== i) }));

  const capacidad = f.habitaciones.reduce((t, id) => t + (habitaciones.find((h) => String(h._id) === id)?.capacidad ?? 0), 0);
  const hospedaje = leerMonto(f.montoHospedaje);
  const adelanto = leerMonto(f.adelanto);
  const totalAdicionales = f.adicionales.reduce((t, a) => t + (leerMonto(a.monto) || 0), 0);
  const total = (hospedaje || 0) + totalAdicionales;
  const otrosPagos = (reserva?.pagos ?? []).reduce((t, p) => t + p.monto, 0);
  const saldo = Math.max(0, total - (adelanto || 0) - otrosPagos);

  async function enviar(e) {
    e.preventDefault();
    if (!f.cliente.nombre.trim()) return setError('Escribe el nombre del cliente.');
    if (!fechasOk) return setError('La salida debe ser después de la llegada.');
    if (!f.habitaciones.length) return setError('Elige al menos una habitación.');
    if (Number.isNaN(hospedaje) || Number.isNaN(adelanto) || f.adicionales.some((a) => Number.isNaN(leerMonto(a.monto)))) {
      return setError('Algún monto no es válido. Escríbelo así: 150 o 150,50.');
    }
    if (f.adicionales.some((a) => !a.descripcion.trim())) return setError('A cada traslado o paseo ponle una descripción.');
    const cuerpo = {
      cliente: { nombre: f.cliente.nombre.trim(), telefono: f.cliente.telefono.trim() },
      personas: Number(f.personas) || 1,
      entrada: f.entrada,
      salida: f.salida,
      habitaciones: f.habitaciones,
      estado: f.estado,
      montoHospedaje: hospedaje,
      adelanto,
      adicionales: f.adicionales.map((a) => ({ ...a, monto: leerMonto(a.monto), fecha: a.fecha || null })),
      notas: f.notas,
    };
    setGuardando(true);
    setError('');
    try {
      const { reserva: guardada, avisos } = editando
        ? await api(`reservas/${reserva.id}`, { method: 'PATCH', body: cuerpo })
        : await api('reservas', { method: 'POST', body: cuerpo });
      avisar(editando ? 'Cambios guardados' : guardada.estado === 'pre' ? 'Pre reserva guardada' : 'Reserva guardada');
      avisos.forEach((a) => avisar(a, 'aviso'));
      acciones.refrescar();
      onCerrar();
      acciones.ver(guardada.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  const estados = editando ? Object.keys(ESTADOS) : ['pre', 'confirmada'];
  const visibles = habitaciones.filter((h) => h.activa !== false || f.habitaciones.includes(String(h._id)));

  return html`
    <${Modal} titulo=${editando ? 'Editar reserva' : 'Nueva reserva'} onCerrar=${onCerrar}>
      <form class="formulario" onSubmit=${enviar}>
        <fieldset>
          <legend>Cliente</legend>
          <label class="campo"><span>Nombre</span><input ref=${foco} value=${f.cliente.nombre} onInput=${(e) => cambiarCliente('nombre', e.target.value)} placeholder="Nombre y apellido" /></label>
          <label class="campo"><span>Teléfono / WhatsApp (opcional)</span><input type="tel" value=${f.cliente.telefono} onInput=${(e) => cambiarCliente('telefono', e.target.value)} placeholder="0412-1234567" /></label>
        </fieldset>

        <fieldset>
          <legend>Estadía</legend>
          <div class="dos">
            <label class="campo"><span>Llegada</span><input type="date" value=${f.entrada} onInput=${(e) => cambiar('entrada', e.target.value)} /></label>
            <label class="campo"><span>Salida</span><input type="date" value=${f.salida} min=${f.entrada ? sumarDias(f.entrada, 1) : ''} onInput=${(e) => cambiar('salida', e.target.value)} /></label>
          </div>
          <div class="campo">
            <span>Personas ${fechasOk ? html`<small>· ${plural(contarNoches(f.entrada, f.salida), 'noche', 'noches')}</small>` : null}</span>
            <${Contador} valor=${f.personas} onCambio=${(v) => cambiar('personas', v)} />
          </div>
        </fieldset>

        <fieldset>
          <legend>Habitaciones</legend>
          <div class="elegir-hab">
            ${visibles.map((h) => {
              const id = String(h._id);
              const st = estadoHab.get(id);
              const elegida = f.habitaciones.includes(id);
              const ocupada = st && st.estado !== 'libre';
              return html`<label key=${id} class="hab-opcion ${elegida ? 'elegida' : ''} ${ocupada ? 'ocupada' : ''}">
                <input type="checkbox" checked=${elegida} disabled=${ocupada && !elegida} onChange=${() => alternar(id)} />
                <span class="hab-nombre">${corto(h.nombre)} <small>hasta ${h.capacidad}</small></span>
                ${ocupada ? html`<small class="hab-nota mala">Ocupada por ${st.ocupadaPor.map((r) => r.cliente).join(', ')}</small>` : null}
                ${!ocupada && st?.prereservas.length ? html`<small class="hab-nota aviso">⚠ Pre reserva de ${st.prereservas.map((r) => r.cliente).join(', ')}</small>` : null}
              </label>`;
            })}
          </div>
          ${f.habitaciones.length
            ? html`<p class=${capacidad >= Number(f.personas) ? 'nota-capacidad' : 'nota-capacidad mala'}>
                Caben ${capacidad} · son ${plural(Number(f.personas) || 0, 'persona', 'personas')}
                ${capacidad < Number(f.personas) ? ' — no alcanzan los puestos' : ''}
              </p>`
            : null}
        </fieldset>

        <fieldset>
          <legend>Estado</legend>
          <div class="segmentos">
            ${estados.map((e) => html`<button type="button" key=${e} class=${f.estado === e ? 'activo' : ''} onClick=${() => cambiar('estado', e)}>${ESTADOS[e].etiqueta}</button>`)}
          </div>
          <p class="ayuda">
            ${f.estado === 'pre' ? 'Muestra interés pero no ha pagado el adelanto. No bloquea las habitaciones, solo avisa.' : null}
            ${f.estado === 'confirmada' ? 'Pagó el adelanto. Las habitaciones quedan ocupadas en esas fechas.' : null}
            ${f.estado === 'cumplida' ? 'La estadía ya ocurrió.' : null}
            ${f.estado === 'cancelada' ? 'No viene. Las habitaciones quedan libres.' : null}
          </p>
        </fieldset>

        <fieldset>
          <legend>Montos en dólares</legend>
          <div class="dos">
            <label class="campo"><span>Monto total del hospedaje</span><input inputmode="decimal" value=${f.montoHospedaje} onInput=${(e) => cambiar('montoHospedaje', e.target.value)} placeholder="0" /></label>
            <label class="campo"><span>Adelanto</span><input inputmode="decimal" value=${f.adelanto} onInput=${(e) => cambiar('adelanto', e.target.value)} placeholder="0" /></label>
          </div>

          <div class="adicionales">
            ${f.adicionales.map(
              (a, i) => html`<div class="adicional" key=${i}>
                <select value=${a.tipo} onChange=${(e) => cambiarAdicional(i, 'tipo', e.target.value)} aria-label="Tipo">
                  ${Object.entries(TIPOS).map(([t, txt]) => html`<option key=${t} value=${t}>${txt}</option>`)}
                </select>
                <input list="sugerencias-adicionales" value=${a.descripcion} onInput=${(e) => cambiarAdicional(i, 'descripcion', e.target.value)} placeholder="Descripción" aria-label="Descripción" />
                <input inputmode="decimal" value=${a.monto} onInput=${(e) => cambiarAdicional(i, 'monto', e.target.value)} placeholder="$" aria-label="Monto" />
                <button type="button" class="icono" onClick=${() => quitarAdicional(i)} aria-label="Quitar">✕</button>
              </div>`,
            )}
            <button type="button" class="btn btn-texto" onClick=${agregarAdicional}>+ Agregar traslado o paseo</button>
          </div>

          <table class="cuentas resumen">
            <tbody>
              ${totalAdicionales ? html`<tr><td>Traslados y paseos</td><td>${usd(totalAdicionales)}</td></tr>` : null}
              <tr class="total"><td>Total</td><td>${usd(total)}</td></tr>
              ${otrosPagos ? html`<tr><td>Otros pagos ya registrados</td><td>− ${usd(otrosPagos)}</td></tr>` : null}
              <tr class=${saldo > 0 ? 'debe' : ''}><td>Queda por pagar</td><td>${usd(saldo)}</td></tr>
            </tbody>
          </table>
        </fieldset>

        <label class="campo"><span>Notas (opcional)</span><textarea rows="2" value=${f.notas} onInput=${(e) => cambiar('notas', e.target.value)} placeholder="Hora de llegada, niños pequeños, pedidos especiales…"></textarea></label>

        <${MensajeError} texto=${error} />
        <div class="botones fijos">
          <button class="btn btn-primary" disabled=${guardando}>${guardando ? 'Guardando…' : editando ? 'Guardar cambios' : f.estado === 'pre' ? 'Guardar pre reserva' : 'Guardar reserva'}</button>
          <button type="button" class="btn btn-ghost" onClick=${onCerrar}>Cancelar</button>
        </div>
        <${ListaSugerencias} />
      </form>
    <//>
  `;
}
