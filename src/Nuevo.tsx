import { useMemo, useState } from 'react'
import { useApp } from './lib/store'
import { msgError, sb } from './lib/sb'
import { borrarArchivos, subirFoto } from './lib/img'
import { normOrden, sinTildes } from './lib/util'
import type { Cliente, FotoNueva } from './lib/types'
import FotosNuevas from './FotosNuevas'

/** Buscador de cliente con opción de crearlo si no existe */
export function ElegirCliente({ valor, onElegir }: { valor: number | null; onElegir: (c: Cliente | null) => void }) {
  const { clientes, cliente, toast, recargar } = useApp()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const sel = cliente(valor ?? undefined)
  const lista = useMemo(() => {
    const t = sinTildes(q.trim())
    return t ? clientes.filter(c => sinTildes(c.nombre).includes(t)).slice(0, 8) : []
  }, [q, clientes])
  const existe = clientes.some(c => sinTildes(c.nombre.trim()) === sinTildes(q.trim()))

  async function crear() {
    setBusy(true)
    try {
      const { data, error } = await sb.from('clientes').insert({ nombre: q.trim().replace(/\s+/g, ' ') }).select().single()
      if (error) throw error
      await recargar(); onElegir(data); setQ(''); toast('Cliente creado')
    } catch (e) { toast(msgError(e), 'error') } finally { setBusy(false) }
  }

  if (sel) return (
    <div className="ochip"><b>{sel.nombre}</b><button type="button" className="link" onClick={() => onElegir(null)}>Cambiar</button></div>
  )
  return (
    <div className="csel">
      <input id="cliente" className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="Escribe para buscar el cliente" autoComplete="off" />
      {q.trim().length > 1 && (
        <div className="opts">
          {lista.map(c => <button type="button" key={c.id} onClick={() => { onElegir(c); setQ('') }}>{c.nombre}</button>)}
          {!existe && <button type="button" className="new" disabled={busy} onClick={crear}>+ Crear cliente “{q.trim()}”</button>}
        </div>
      )}
    </div>
  )
}

export default function Nuevo({ onCreado, clienteIni }: { onCreado: (id: number) => void; clienteIni?: number }) {
  const { session, toast } = useApp()
  const [cli, setCli] = useState<number | null>(clienteIni ?? null)
  const [orden, setOrden] = useState('')
  const [equipo, setEquipo] = useState('')
  const [nota, setNota] = useState('')
  const [fotos, setFotos] = useState<FotoNueva[]>([])
  const [intento, setIntento] = useState(false)
  const [err, setErr] = useState('')
  const [prog, setProg] = useState<string | null>(null)

  async function guardar() {
    setIntento(true); setErr('')
    const o = normOrden(orden)
    if (!cli) return setErr('Elige o crea el cliente.')
    if (!o) return setErr('Escribe la orden de servicio.')
    if (equipo.trim().length < 2) return setErr('Escribe el nombre del equipo.')
    if (!fotos.length) return setErr('Agrega al menos una foto.')
    if (fotos.some(f => !f.desc.trim())) return setErr('Cada foto necesita su descripción.')
    const subidas: string[] = []
    try {
      for (const [i, f] of fotos.entries()) {
        setProg(`Subiendo foto ${i + 1} de ${fotos.length}…`)
        subidas.push(await subirFoto(session!.user.id, f.file))
      }
      setProg('Guardando…')
      const { data, error } = await sb.rpc('crear_ticket', {
        p_cliente: cli, p_orden: o, p_equipo: equipo.trim(), p_nota: nota,
        p_fotos: fotos.map((f, i) => ({ path: subidas[i], descripcion: f.desc.trim() }))
      })
      if (error) throw error
      fotos.forEach(f => URL.revokeObjectURL(f.url))
      toast('Equipo registrado')
      onCreado(data as number)
    } catch (e) {
      if (subidas.length) borrarArchivos(subidas).catch(() => {})
      setErr(msgError(e))
    } finally { setProg(null) }
  }

  return (
    <div>
      <h2>Nuevo equipo</h2>
      <label className="f" htmlFor="cliente">Cliente</label>
      <ElegirCliente valor={cli} onElegir={c => setCli(c?.id ?? null)} />
      <label className="f" htmlFor="orden">Orden de servicio</label>
      <input id="orden" className="inp" value={orden} onChange={e => setOrden(e.target.value)} onBlur={() => setOrden(normOrden(orden))} placeholder="Ej.: 4120-CAL-MMCS" />
      <label className="f" htmlFor="equipo">Nombre del equipo</label>
      <input id="equipo" className="inp" value={equipo} maxLength={120} onChange={e => setEquipo(e.target.value)} placeholder="Ej.: Tensiómetro digital Omron" />
      <label className="f" htmlFor="nota">Nota <span className="mute">(opcional)</span></label>
      <textarea id="nota" className="inp" rows={2} value={nota} maxLength={500} onChange={e => setNota(e.target.value)} />
      <label className="f">Fotos</label>
      <FotosNuevas fotos={fotos} set={setFotos} intento={intento} />
      <p className="err">{err}</p>
      <button type="button" className="big" disabled={!!prog} onClick={guardar}>{prog || 'Guardar equipo'}</button>
    </div>
  )
}
