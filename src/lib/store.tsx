import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from './sb'
import type { Cliente, Perfil } from './types'

interface Ctx {
  session: Session | null; yo: Perfil | null; cargando: boolean
  perfiles: Perfil[]; clientes: Cliente[]
  admin: boolean; revisor: boolean
  recargar: () => Promise<void>
  toast: (t: string, tipo?: 'ok' | 'error') => void
  nombre: (id?: string | null) => string
  cliente: (id?: number) => Cliente | undefined
}
const C = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(C)

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [listo, setListo] = useState(false)
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [cargando, setCargando] = useState(true)
  const [toastMsg, setToast] = useState<{ t: string; tipo: string; k: number } | null>(null)
  const timer = useRef<number>()

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setListo(true) })
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const recargar = useCallback(async () => {
    await Promise.all([
      sb.from('perfiles').select('*').order('nombre').then(r => { if (r.data) setPerfiles(r.data) }),
      sb.from('clientes').select('*').order('nombre').then(r => { if (r.data) setClientes(r.data) })
    ])
  }, [])

  useEffect(() => {
    if (!listo) return
    if (!session) { setPerfiles([]); setClientes([]); setCargando(false); return }
    setCargando(true)
    recargar().finally(() => setCargando(false))
    const ch = sb.channel('catalogo')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'perfiles' }, () => recargar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clientes' }, () => recargar())
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [listo, session?.user.id, recargar])

  const toast = useCallback((t: string, tipo: 'ok' | 'error' = 'ok') => {
    setToast({ t, tipo, k: Date.now() }); clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), tipo === 'error' ? 5000 : 3000)
  }, [])

  const value = useMemo<Ctx>(() => {
    const yo = perfiles.find(p => p.id === session?.user.id) || null
    const act = !!yo?.activo
    return {
      session, yo, perfiles, clientes, cargando: !listo || cargando, recargar, toast,
      admin: act && yo!.rol === 'admin', revisor: act && (yo!.rol === 'admin' || yo!.rol === 'metrologo'),
      nombre: id => perfiles.find(p => p.id === id)?.nombre || '—',
      cliente: id => clientes.find(c => c.id === id)
    }
  }, [session, perfiles, clientes, listo, cargando, recargar, toast])

  return (
    <C.Provider value={value}>
      {children}
      {toastMsg && <div key={toastMsg.k} className={'toast ' + toastMsg.tipo} role="status">{toastMsg.t}</div>}
    </C.Provider>
  )
}
