import { useEffect, useState } from 'react'
import { useApp } from './lib/store'
import { sb } from './lib/sb'
import type { Ticket } from './lib/types'
import { Cargando, Vacio } from './ui'
import { FilaTicket } from './Clientes'

export default function Mis({ onTicket }: { onTicket: (id: number) => void }) {
  const { session } = useApp()
  const [ts, setTs] = useState<Ticket[] | null>(null)
  useEffect(() => {
    const cargar = () => sb.from('tickets').select('*').eq('creado_por', session!.user.id).order('created_at', { ascending: false }).limit(100).then(r => setTs(r.data || []))
    cargar()
    const ch = sb.channel('mis').on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, cargar).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [session])
  if (!ts) return <Cargando />
  const abiertos = ts.filter(t => !t.revisado_at), rev = ts.filter(t => t.revisado_at)
  return (
    <div>
      <h2>Mis equipos</h2>
      <h3 className="t0">En revisión ({abiertos.length})</h3>
      {abiertos.length ? abiertos.map(t => <FilaTicket key={t.id} t={t} onAbrir={onTicket} verCliente />) : <Vacio>No tienes equipos en revisión.</Vacio>}
      {rev.length > 0 && <><h3>Revisados recientes</h3>{rev.slice(0, 30).map(t => <FilaTicket key={t.id} t={t} onAbrir={onTicket} verCliente />)}</>}
    </div>
  )
}
