import { useCallback, useEffect, useState } from 'react'
import { useApp } from './lib/store'
import { msgError, sb } from './lib/sb'
import { borrarArchivos, subirFoto } from './lib/img'
import { fhora } from './lib/util'
import type { Foto, FotoNueva, Ticket as T } from './lib/types'
import { Cargando, FotoVista, Tag, Vacio } from './ui'
import FotosNuevas from './FotosNuevas'

export default function Ticket({ id, onVolver, onCliente }: { id: number; onVolver: () => void; onCliente: (id: number) => void }) {
  const { session, admin, revisor, nombre, cliente, toast } = useApp()
  const [t, setT] = useState<T | null | undefined>(undefined)
  const [fotos, setFotos] = useState<Foto[]>([])
  const [nuevas, setNuevas] = useState<FotoNueva[]>([])
  const [intento, setIntento] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [revisando, setRevisando] = useState(false)
  const [obs, setObs] = useState('')

  const cargar = useCallback(async () => {
    const [a, b] = await Promise.all([
      sb.from('tickets').select('*').eq('id', id).maybeSingle(),
      sb.from('fotos').select('*').eq('ticket_id', id).order('id')
    ])
    setT(a.data); setFotos(b.data || [])
  }, [id])

  useEffect(() => {
    cargar()
    const ch = sb.channel('ticket' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fotos', filter: 'ticket_id=eq.' + id }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets', filter: 'id=eq.' + id }, cargar)
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [id, cargar])

  if (t === undefined) return <Cargando />
  if (!t) return <><button className="link" onClick={onVolver}>‹ Volver</button><Vacio>Este equipo ya no existe.</Vacio></>

  const uid = session!.user.id
  const dueno = t.creado_por === uid
  const abierto = !t.revisado_at
  const cli = cliente(t.cliente_id)

  async function agregar() {
    setIntento(true)
    if (nuevas.some(f => !f.desc.trim())) return toast('Cada foto necesita su descripción.', 'error')
    const subidas: string[] = []
    try {
      for (const [i, f] of nuevas.entries()) { setBusy(`Subiendo ${i + 1} de ${nuevas.length}…`); subidas.push(await subirFoto(uid, f.file)) }
      const { error } = await sb.from('fotos').insert(nuevas.map((f, i) => ({ ticket_id: id, path: subidas[i], descripcion: f.desc.trim() })))
      if (error) throw error
      nuevas.forEach(f => URL.revokeObjectURL(f.url)); setNuevas([]); setIntento(false)
      toast('Fotos agregadas'); cargar()
    } catch (e) { if (subidas.length) borrarArchivos(subidas).catch(() => {}); toast(msgError(e), 'error') } finally { setBusy(null) }
  }

  async function borrarFoto(f: Foto) {
    if (!confirm(`¿Borrar la foto “${f.descripcion}”?`)) return
    try {
      const { error } = await sb.from('fotos').delete().eq('id', f.id)
      if (error) throw error
      await borrarArchivos([f.path]).catch(() => {})
      toast('Foto borrada'); cargar()
    } catch (e) { toast(msgError(e), 'error') }
  }

  async function revisar() {
    setBusy('Revisando…')
    try {
      const { data, error } = await sb.rpc('revisar_ticket', { p_id: id, p_obs: obs })
      if (error) throw error
      await borrarArchivos((data as string[]) || []).catch(() => {})
      toast('Equipo revisado ✓ · fotos eliminadas'); setRevisando(false); onVolver()
    } catch (e) { toast(msgError(e), 'error') } finally { setBusy(null) }
  }

  async function borrarTicket() {
    if (!confirm('¿Borrar este equipo y todas sus fotos? No se puede deshacer.')) return
    setBusy('Borrando…')
    try {
      const paths = fotos.map(f => f.path)
      const { error } = await sb.from('tickets').delete().eq('id', id)
      if (error) throw error
      await borrarArchivos(paths).catch(() => {})
      toast('Equipo borrado'); onVolver()
    } catch (e) { toast(msgError(e), 'error') } finally { setBusy(null) }
  }

  return (
    <div>
      <button className="link back" onClick={onVolver}>‹ Volver</button>
      <h2>{t.equipo}</h2>
      <div className="meta">
        <button type="button" className="link" onClick={() => onCliente(t.cliente_id)}>{cli?.nombre || 'Cliente'}</button>
        <span>Orden <b>{t.orden}</b></span>
        {abierto ? <Tag k="w">En revisión</Tag> : <Tag k="ok">Revisado ✓</Tag>}
      </div>
      <p className="hint">Cargado por {nombre(t.creado_por)} · {fhora(t.created_at)}{t.updated_at !== t.created_at && abierto ? ` · actualizado ${fhora(t.updated_at)}` : ''}</p>
      {t.nota && <p className="nota">{t.nota}</p>}

      {!abierto ? (
        <div className="rev">
          <b>Revisado por {nombre(t.revisado_por)}</b> · {fhora(t.revisado_at!)}
          {t.obs_revision && <p>{t.obs_revision}</p>}
          <p className="hint">Las {t.n_fotos} foto{t.n_fotos === 1 ? '' : 's'} se eliminaron al revisar para liberar espacio.</p>
        </div>
      ) : (
        <>
          <h3>Fotos ({fotos.length})</h3>
          {fotos.length ? (
            <div className="fgrid">
              {fotos.map(f => <FotoVista key={f.id} path={f.path} desc={f.descripcion}
                extra={<small>{nombre(f.creado_por)}{(f.creado_por === uid || admin) && <> · <button type="button" className="link" onClick={() => borrarFoto(f)}>Borrar</button></>}</small>} />)}
            </div>
          ) : <Vacio>Sin fotos.</Vacio>}

          <h3>Agregar fotos</h3>
          <FotosNuevas fotos={nuevas} set={setNuevas} intento={intento} />
          {nuevas.length > 0 && <button type="button" className="btn pri w mt" disabled={!!busy} onClick={agregar}>{busy || `Subir ${nuevas.length} foto${nuevas.length === 1 ? '' : 's'}`}</button>}

          {revisor && (
            <div className="revbox">
              {!revisando ? (
                <button type="button" className="btn ok w" onClick={() => setRevisando(true)}>✓ Marcar como revisado</button>
              ) : (
                <>
                  <p className="hint ink">Al marcarlo como revisado <b>se borran las {fotos.length} fotos</b> y el equipo sale de “En revisión”. Queda solo el registro en el historial.</p>
                  <label className="f" htmlFor="obs">Observación <span className="mute">(opcional)</span></label>
                  <input id="obs" className="inp" value={obs} onChange={e => setObs(e.target.value)} maxLength={300} />
                  <div className="btns">
                    <button type="button" className="btn" onClick={() => setRevisando(false)}>Cancelar</button>
                    <button type="button" className="btn ok" disabled={!!busy} onClick={revisar}>{busy || 'Confirmar revisión ✓'}</button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
      {(dueno || admin) && <button type="button" className="btn bad sm mt" disabled={!!busy} onClick={borrarTicket}>Borrar equipo</button>}
    </div>
  )
}
