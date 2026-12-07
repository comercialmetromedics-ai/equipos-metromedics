import { useEffect, useMemo, useState } from 'react'
import { useApp } from './lib/store'
import { sb } from './lib/sb'
import { fdate, sinTildes } from './lib/util'
import type { Ticket } from './lib/types'
import { Cargando, Vacio } from './ui'

type Resumen = Pick<Ticket, 'id' | 'cliente_id' | 'revisado_at' | 'updated_at'>

/** Lista de clientes con la cantidad de equipos en revisión */
export function Clientes({ onAbrir }: { onAbrir: (id: number) => void }) {
  const { clientes } = useApp()
  const [res, setRes] = useState<Resumen[] | null>(null)
  const [q, setQ] = useState('')
  const [todos, setTodos] = useState(false)

  useEffect(() => {
    const cargar = () => sb.from('tickets').select('id,cliente_id,revisado_at,updated_at').is('revisado_at', null).then(r => setRes(r.data || []))
    cargar()
    const ch = sb.channel('clientes-res').on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, cargar).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])

  const filas = useMemo(() => {
    const t = sinTildes(q.trim())
    const n = new Map<number, { n: number; u: string }>()
    for (const r of res || []) { const x = n.get(r.cliente_id) || { n: 0, u: '' }; x.n++; if (r.updated_at > x.u) x.u = r.updated_at; n.set(r.cliente_id, x) }
    return clientes.filter(c => (!t || sinTildes(c.nombre).includes(t)) && (todos || t || n.has(c.id)))
      .map(c => ({ c, ...(n.get(c.id) || { n: 0, u: '' }) }))
      .sort((a, b) => (b.u > a.u ? 1 : b.u < a.u ? -1 : a.c.nombre.localeCompare(b.c.nombre)))
  }, [clientes, res, q, todos])

  if (!res) return <Cargando />
  return (
    <div>
      <h2>Clientes</h2>
      <input className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar cliente" />
      <div className="seg mb mt" role="group">
        <button aria-pressed={!todos} onClick={() => setTodos(false)}>Con equipos en revisión</button>
        <button aria-pressed={todos} onClick={() => setTodos(true)}>Todos</button>
      </div>
      {filas.length ? filas.map(f => (
        <button key={f.c.id} className="row" onClick={() => onAbrir(f.c.id)}>
          <span><b>{f.c.nombre}</b>{f.u && <small>Último movimiento {fdate(f.u)}</small>}</span>
          <span className="r">{f.n ? <span className="tag w">{f.n} en revisión</span> : <span className="tag n">Sin pendientes</span>}</span>
        </button>
      )) : <Vacio>{q ? 'No hay clientes con ese nombre.' : 'No hay equipos en revisión.'}</Vacio>}
    </div>
  )
}

/** Fila de un equipo (ticket) */
export function FilaTicket({ t, onAbrir, verCliente }: { t: Ticket; onAbrir: (id: number) => void; verCliente?: boolean }) {
  const { nombre, cliente } = useApp()
  return (
    <button className="row" onClick={() => onAbrir(t.id)}>
      <span><b>{t.equipo}</b>
        <small>{verCliente ? cliente(t.cliente_id)?.nombre + ' · ' : ''}{t.ubicacion ? '📍 ' + t.ubicacion + ' · ' : ''}{t.orden} · {nombre(t.creado_por)} · {fdate(t.created_at)}</small>
      </span>
      <span className="r">{t.revisado_at ? <span className="tag ok">✓ {fdate(t.revisado_at)}</span> : <span className="tag w">En revisión</span>}</span>
    </button>
  )
}

/** Equipos de un cliente: en revisión agrupados por orden, e historial de revisados */
export function ClienteDetalle({ id, onTicket, onVolver, onNuevo }: { id: number; onTicket: (id: number) => void; onVolver: () => void; onNuevo: () => void }) {
  const { cliente } = useApp()
  const [vista, setVista] = useState<'rev' | 'hist'>('rev')
  const [ts, setTs] = useState<Ticket[] | null>(null)
  const [orden, setOrden] = useState('')
  const c = cliente(id)

  useEffect(() => {
    setTs(null)
    const cargar = () => {
      let q = sb.from('tickets').select('*').eq('cliente_id', id)
      q = vista === 'rev' ? q.is('revisado_at', null).order('created_at', { ascending: false }) : q.not('revisado_at', 'is', null).order('revisado_at', { ascending: false }).limit(200)
      q.then(r => setTs(r.data || []))
    }
    cargar()
    const ch = sb.channel('cli' + id + vista).on('postgres_changes', { event: '*', schema: 'public', table: 'tickets', filter: 'cliente_id=eq.' + id }, cargar).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [id, vista])

  const grupos = useMemo(() => {
    const g = new Map<string, Ticket[]>()
    for (const t of ts || []) if (!orden || t.orden === orden) { const a = g.get(t.orden) || []; a.push(t); g.set(t.orden, a) }
    return [...g.entries()]
  }, [ts, orden])
  const ordenes = useMemo(() => [...new Set((ts || []).map(t => t.orden))].sort(), [ts])

  return (
    <div>
      <button className="link back" onClick={onVolver}>‹ Clientes</button>
      <h2>{c?.nombre || 'Cliente'}</h2>
      <div className="seg mb" role="group">
        <button aria-pressed={vista === 'rev'} onClick={() => { setVista('rev'); setOrden('') }}>En revisión</button>
        <button aria-pressed={vista === 'hist'} onClick={() => { setVista('hist'); setOrden('') }}>Revisados</button>
      </div>
      {ordenes.length > 1 && (
        <select className="inp sm mb" value={orden} onChange={e => setOrden(e.target.value)} aria-label="Filtrar por orden">
          <option value="">Todas las órdenes ({ordenes.length})</option>
          {ordenes.map(o => <option key={o}>{o}</option>)}
        </select>
      )}
      {!ts ? <Cargando /> : grupos.length ? grupos.map(([o, lista]) => (
        <section key={o}>
          <h3>Orden {o} <span className="mute">· {lista.length} equipo{lista.length === 1 ? '' : 's'}</span></h3>
          {lista.map(t => <FilaTicket key={t.id} t={t} onAbrir={onTicket} />)}
        </section>
      )) : <Vacio>{vista === 'rev' ? 'No hay equipos en revisión para este cliente.' : 'Aún no hay equipos revisados.'}</Vacio>}
      {vista === 'rev' && <button type="button" className="btn w mt" onClick={onNuevo}>+ Cargar equipo a este cliente</button>}
    </div>
  )
}
