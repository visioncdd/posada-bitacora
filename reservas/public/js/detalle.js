import { html, useState, useEffect } from './ui.js';
import { api, avisar, hoy, plural, fechaLarga, diaMes, usd, leerMonto, corto, enlaceWhatsapp, SUGERENCIAS_ADICIONALES } from './lib.js';
import { Modal, BadgeEstado, Cargando, MensajeError, useFoco } from './componentes.js';

const TIPOS = { traslado: 'Traslado', paseo: 'Paseo', otro: 'Otro' };

export function DetalleReserva({ id, habitaciones, acciones, onCerrar }) {
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [panel, setPanel] = useState(null); // 'confirmar' | 'pago' | 'adicional'

  useEffect(() => {
    api(`reservas/${id}`)
      .then(setR)
      .catch((e) => setError(e.message));
  }, [id]);

  async function guardar(cambios, mensaje) {
    setOcupado(true);
    setError('');
    try {
      const { reserva, avisos } = await api(`reservas/${id}`, { method: 'PATCH', body: cambios });
      setR(reserva);
      setPanel(null);
      avisar(mensaje);
      avisos.forEach((a) => avisar(a, 'aviso'));
      acciones.refrescar();
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar para siempre la reserva de ${r.cliente.nombre}?\n\nEsto no se puede deshacer. Si el cliente no va a venir, usa mejor "Cancelar reserva".`)) return;
    try {
      await api(`reservas/${id}`, { method: 'DELETE' });
      avisar('Reserva eliminada');
      acciones.refrescar();
      onCerrar();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!r) {
    return html`<${Modal} titulo="Reserva" onCerrar=${onCerrar}>${error ? html`<${MensajeError} texto=${error} />` : html`<${Cargando} />`}<//>`;
  }

  const habs = r.habitaciones.map((hid) => habitaciones.find((h) => String(h._id) === hid) ?? { nombre: hid, capacidad: '?' });
  const wa = enlaceWhatsapp(r.cliente.telefono);
  const cancelar = () => confirm(`¿Cancelar la reserva de ${r.cliente.nombre}? Las habitaciones quedan libres. Luego la puedes reactivar.`) && guardar({ estado: 'cancelada' }, 'Reserva cancelada');
  const quitarAdicional = (a) => confirm(`¿Quitar "${a.descripcion}"?`) && guardar({ adicionales: r.adicionales.filter((x) => x.id !== a.id) }, 'Adicional quitado');
  const quitarPago = (p) => confirm(`¿Quitar el pago de ${usd(p.monto)} del ${diaMes(p.fecha)}?`) && guardar({ pagos: r.pagos.filter((x) => x.id !== p.id) }, 'Pago quitado');

  return html`
    <${Modal} titulo=${r.cliente.nombre} onCerrar=${onCerrar}>
      <div class="detalle-reserva">
        <div class="badges">
          <${BadgeEstado} estado=${r.estado} />
          ${r.pagadoCompleto ? html`<span class="badge ok">Pagado completo</span>` : null}
          ${r.saldo > 0 && r.estado !== 'cancelada' ? html`<span class="badge debe">Debe ${usd(r.saldo)}</span>` : null}
        </div>

        <dl class="datos">
          <div><dt>Llegada</dt><dd>${fechaLarga(r.entrada)}</dd></div>
          <div><dt>Salida</dt><dd>${fechaLarga(r.salida)}</dd></div>
          <div><dt>Estadía</dt><dd>${plural(r.noches, 'noche', 'noches')} · ${plural(r.personas, 'persona', 'personas')}</dd></div>
          <div><dt>Habitaciones</dt><dd>${habs.map((h) => `${corto(h.nombre)} (${h.capacidad})`).join(', ')}</dd></div>
          ${r.cliente.telefono
            ? html`<div><dt>Teléfono</dt><dd>${r.cliente.telefono} ${wa ? html`<a class="enlace" href=${wa} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>` : null}</dd></div>`
            : null}
          ${r.notas ? html`<div><dt>Notas</dt><dd class="notas">${r.notas}</dd></div>` : null}
        </dl>

        <h3>Montos</h3>
        <table class="cuentas">
          <tbody>
            <tr><td>Hospedaje</td><td>${usd(r.montoHospedaje)}</td></tr>
            ${r.adicionales.map(
              (a) => html`<tr key=${a.id} class="sub">
                <td>${TIPOS[a.tipo]}: ${a.descripcion}${a.fecha ? ` · ${diaMes(a.fecha)}` : ''}
                  <button type="button" class="quitar" onClick=${() => quitarAdicional(a)} aria-label="Quitar adicional">✕</button></td>
                <td>${usd(a.monto)}</td>
              </tr>`,
            )}
            <tr class="total"><td>Total</td><td>${usd(r.totalGeneral)}</td></tr>
            <tr><td>Adelanto</td><td>− ${usd(r.adelanto)}</td></tr>
            ${r.pagos.map(
              (p) => html`<tr key=${p.id} class="sub">
                <td>Pago ${diaMes(p.fecha)}${p.nota ? ` · ${p.nota}` : ''}
                  <button type="button" class="quitar" onClick=${() => quitarPago(p)} aria-label="Quitar pago">✕</button></td>
                <td>− ${usd(p.monto)}</td>
              </tr>`,
            )}
            <tr class="total ${r.saldo > 0 ? 'debe' : ''}"><td>Saldo pendiente</td><td>${usd(r.saldo)}</td></tr>
          </tbody>
        </table>

        <${MensajeError} texto=${error} />

        ${panel === 'confirmar' ? html`<${PanelConfirmar} r=${r} ocupado=${ocupado} onCancelar=${() => setPanel(null)} onGuardar=${guardar} />` : null}
        ${panel === 'pago' ? html`<${PanelPago} r=${r} ocupado=${ocupado} onCancelar=${() => setPanel(null)} onGuardar=${guardar} />` : null}
        ${panel === 'adicional' ? html`<${PanelAdicional} r=${r} ocupado=${ocupado} onCancelar=${() => setPanel(null)} onGuardar=${guardar} />` : null}

        ${!panel
          ? html`<div class="acciones">
              ${r.estado === 'pre' ? html`<button type="button" class="btn btn-primary" disabled=${ocupado} onClick=${() => setPanel('confirmar')}>Confirmar (pagó el adelanto)</button>` : null}
              ${r.estado === 'confirmada' ? html`<button type="button" class="btn btn-primary" disabled=${ocupado} onClick=${() => guardar({ estado: 'cumplida' }, 'Marcada como cumplida')}>Marcar como cumplida</button>` : null}
              ${r.estado !== 'cancelada' && r.saldo > 0
                ? html`
                    <button type="button" class="btn btn-coral" disabled=${ocupado} onClick=${() => guardar({ pagos: [...r.pagos, { fecha: hoy(), monto: r.saldo, nota: 'Pago final' }] }, 'Marcada como pagada')}>Ya pagó todo (${usd(r.saldo)})</button>
                    <button type="button" class="btn btn-ghost" disabled=${ocupado} onClick=${() => setPanel('pago')}>Registrar un pago parcial</button>
                  `
                : null}
              ${r.estado !== 'cancelada' ? html`<button type="button" class="btn btn-ghost" disabled=${ocupado} onClick=${() => setPanel('adicional')}>+ Traslado o paseo</button>` : null}
              <button type="button" class="btn btn-ghost" disabled=${ocupado} onClick=${() => acciones.editar(r)}>Editar datos</button>
              ${r.estado === 'cumplida' ? html`<button type="button" class="btn btn-ghost" disabled=${ocupado} onClick=${() => guardar({ estado: 'confirmada' }, 'Vuelve a confirmada')}>Deshacer "cumplida"</button>` : null}
              ${r.estado === 'cancelada'
                ? html`
                    <button type="button" class="btn btn-primary" disabled=${ocupado} onClick=${() => guardar({ estado: 'confirmada' }, 'Reserva reactivada')}>Reactivar como confirmada</button>
                    <button type="button" class="btn btn-ghost" disabled=${ocupado} onClick=${() => guardar({ estado: 'pre' }, 'Reactivada como pre reserva')}>Reactivar como pre reserva</button>
                  `
                : html`<button type="button" class="btn btn-peligro" disabled=${ocupado} onClick=${cancelar}>Cancelar reserva</button>`}
              <button type="button" class="btn btn-texto peligro" disabled=${ocupado} onClick=${eliminar}>Eliminar para siempre</button>
            </div>`
          : null}
      </div>
    <//>
  `;
}

function PanelConfirmar({ r, ocupado, onCancelar, onGuardar }) {
  const aTexto = (n) => (n ? String(n).replace('.', ',') : '');
  const [hospedaje, setHospedaje] = useState(aTexto(r.montoHospedaje));
  const [adelanto, setAdelanto] = useState(aTexto(r.adelanto));
  const [error, setError] = useState('');
  const foco = useFoco();
  const enviar = (e) => {
    e.preventDefault();
    const total = leerMonto(hospedaje);
    const monto = leerMonto(adelanto);
    if (Number.isNaN(total) || Number.isNaN(monto)) return setError('Escribe montos válidos, por ejemplo 100 o 100,50.');
    if (monto > total + r.totalAdicionales) return setError('El adelanto no puede ser mayor que el total.');
    onGuardar({ estado: 'confirmada', montoHospedaje: total, adelanto: monto }, 'Reserva confirmada');
  };
  return html`
    <form class="panel" onSubmit=${enviar}>
      <h3>Confirmar la reserva</h3>
      <div class="dos">
        <label class="campo"><span>Monto total del hospedaje ($)</span><input ref=${r.montoHospedaje ? null : foco} inputmode="decimal" value=${hospedaje} onInput=${(e) => setHospedaje(e.target.value)} /></label>
        <label class="campo"><span>Adelanto recibido ($)</span><input ref=${r.montoHospedaje ? foco : null} inputmode="decimal" value=${adelanto} onInput=${(e) => setAdelanto(e.target.value)} /></label>
      </div>
      <${MensajeError} texto=${error} />
      <div class="botones">
        <button class="btn btn-primary" disabled=${ocupado}>Confirmar</button>
        <button type="button" class="btn btn-ghost" onClick=${onCancelar}>Volver</button>
      </div>
    </form>
  `;
}

function PanelPago({ r, ocupado, onCancelar, onGuardar }) {
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [error, setError] = useState('');
  const foco = useFoco();
  const enviar = (e) => {
    e.preventDefault();
    const n = leerMonto(monto);
    if (!(n > 0)) return setError('Escribe el monto del pago, por ejemplo 50 o 50,25.');
    if (n > r.saldo + 0.005) return setError(`El pago no puede ser mayor que el saldo (${usd(r.saldo)}).`);
    onGuardar({ pagos: [...r.pagos, { fecha, monto: n }] }, 'Pago registrado');
  };
  return html`
    <form class="panel" onSubmit=${enviar}>
      <h3>Registrar un pago</h3>
      <div class="dos">
        <label class="campo"><span>Monto ($)</span><input ref=${foco} inputmode="decimal" placeholder=${`hasta ${usd(r.saldo)}`} value=${monto} onInput=${(e) => setMonto(e.target.value)} /></label>
        <label class="campo"><span>Fecha</span><input type="date" value=${fecha} onInput=${(e) => setFecha(e.target.value)} /></label>
      </div>
      <${MensajeError} texto=${error} />
      <div class="botones">
        <button class="btn btn-primary" disabled=${ocupado}>Guardar pago</button>
        <button type="button" class="btn btn-ghost" onClick=${onCancelar}>Volver</button>
      </div>
    </form>
  `;
}

function PanelAdicional({ r, ocupado, onCancelar, onGuardar }) {
  const [a, setA] = useState({ tipo: 'paseo', descripcion: '', fecha: '', monto: '' });
  const [error, setError] = useState('');
  const foco = useFoco();
  const cambiar = (c, v) => setA((p) => ({ ...p, [c]: v }));
  const enviar = (e) => {
    e.preventDefault();
    const monto = leerMonto(a.monto);
    if (!a.descripcion.trim()) return setError('Escribe qué es (por ejemplo "Paseo a Cayo Peraza").');
    if (Number.isNaN(monto)) return setError('Escribe un monto válido.');
    onGuardar({ adicionales: [...r.adicionales, { ...a, monto, fecha: a.fecha || null }] }, 'Adicional agregado');
  };
  return html`
    <form class="panel" onSubmit=${enviar}>
      <h3>Agregar traslado o paseo</h3>
      <div class="segmentos">
        ${Object.entries(TIPOS).map(([t, txt]) => html`<button type="button" key=${t} class=${a.tipo === t ? 'activo' : ''} onClick=${() => cambiar('tipo', t)}>${txt}</button>`)}
      </div>
      <label class="campo"><span>Descripción</span><input ref=${foco} list="sugerencias-adicionales" value=${a.descripcion} onInput=${(e) => cambiar('descripcion', e.target.value)} placeholder="Paseo a Cayo Peraza" /></label>
      <div class="dos">
        <label class="campo"><span>Monto ($)</span><input inputmode="decimal" value=${a.monto} onInput=${(e) => cambiar('monto', e.target.value)} /></label>
        <label class="campo"><span>Día (opcional)</span><input type="date" value=${a.fecha} min=${r.entrada} max=${r.salida} onInput=${(e) => cambiar('fecha', e.target.value)} /></label>
      </div>
      <${MensajeError} texto=${error} />
      <div class="botones">
        <button class="btn btn-primary" disabled=${ocupado}>Agregar</button>
        <button type="button" class="btn btn-ghost" onClick=${onCancelar}>Volver</button>
      </div>
      <${ListaSugerencias} />
    </form>
  `;
}

export const ListaSugerencias = () => html`<datalist id="sugerencias-adicionales">${SUGERENCIAS_ADICIONALES.map((s) => html`<option key=${s} value=${s} />`)}</datalist>`;
