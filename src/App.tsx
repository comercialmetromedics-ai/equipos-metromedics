import { useEffect, useState } from 'react'
import { useApp } from './lib/store'
import { configurado, sb } from './lib/sb'
import { ROL } from './lib/util'
import Login from './Login'
import Nuevo from './Nuevo'
import Ticket from './Ticket'
import Mis from './Mis'
import Usuarios from './Usuarios'
import { ClienteDetalle, Clientes } from './Clientes'
import { Cargando } from './ui'

type Tab = 'nuevo' | 'clientes' | 'mis' | 'usuarios'
interface Vista { tab: Tab; cliente?: number; ticket?: number; k?: number }

export default function App() {
  const { session, yo, cargando, admin } = useApp()
  const [v, setV] = useState<Vista>(() => (history.state as Vista) || { tab: 'clientes' })

  useEffect(() => {
    if (!history.state) history.replaceState(v, '')
    const f = (e: PopStateEvent) => setV((e.state as Vista) || { tab: 'clientes' })
    addEventListener('popstate', f); return () => removeEventListener('popstate', f)
  }, [])
  const ir = (n: Vista, reemplazar = false) => { reemplazar ? history.replaceState(n, '') : history.pushState(n, ''); setV(n); document.querySelector('.scr')?.scrollTo(0, 0) }
  const atras = () => history.length > 1 ? history.back() : ir({ tab: v.tab }, true)

  if (!configurado) return <div className="login"><div className="card"><h1>Equipos Metromedics</h1><p>Falta configurar la conexión con la base de datos.</p></div></div>
  if (cargando && !session) return <Cargando />
  if (!session) return <Login />
  if (cargando) return <Cargando />
  if (!yo?.activo) return (
    <div className="login"><div className="card">
      <h1>Equipos Metromedics</h1>
      <p>Hola{yo ? ' ' + yo.nombre : ''}. Tu cuenta está creada pero <b>el administrador debe activarla</b>. Avísale y vuelve a entrar.</p>
      <button className="btn w" onClick={() => sb.auth.signOut()}>Salir</button>
    </div></div>
  )

  const tabs: [Tab, string][] = [['nuevo', '+ Nuevo'], ['clientes', 'Clientes'], ['mis', 'Mis equipos'], ...(admin ? [['usuarios', 'Usuarios'] as [Tab, string]] : [])]
  let cuerpo
  if (v.ticket) cuerpo = <Ticket key={v.ticket} id={v.ticket} onVolver={atras} onCliente={id => ir({ tab: 'clientes', cliente: id })} />
  else if (v.tab === 'nuevo') cuerpo = <Nuevo key={v.k} clienteIni={v.cliente} onCreado={id => ir({ tab: v.cliente ? 'clientes' : 'mis', cliente: v.cliente, ticket: id }, true)} />
  else if (v.tab === 'clientes' && v.cliente) cuerpo = <ClienteDetalle id={v.cliente} onVolver={atras} onTicket={id => ir({ ...v, ticket: id })} onNuevo={() => ir({ tab: 'nuevo', cliente: v.cliente, k: Date.now() })} />
  else if (v.tab === 'clientes') cuerpo = <Clientes onAbrir={id => ir({ tab: 'clientes', cliente: id })} />
  else if (v.tab === 'mis') cuerpo = <Mis onTicket={id => ir({ tab: 'mis', ticket: id })} />
  else cuerpo = <Usuarios />

  return (
    <div className="tec">
      <header className="pbar">
        <div><b>Equipos Metromedics</b><small>{yo.nombre} · {ROL[yo.rol]}</small></div>
        <button className="btn sm" onClick={() => sb.auth.signOut()}>Salir</button>
      </header>
      <main className="scr">{cuerpo}</main>
      <nav className="pnav" style={{ gridTemplateColumns: `repeat(${tabs.length},1fr)` }}>
        {tabs.map(([k, l]) => <button key={k} aria-current={v.tab === k && !v.ticket} onClick={() => ir({ tab: k, k: Date.now() })}>{l}</button>)}
      </nav>
    </div>
  )
}
