import { useApp } from './lib/store'
import { msgError, sb } from './lib/sb'
import { ROL } from './lib/util'
import type { Perfil, Rol } from './lib/types'

export default function Usuarios() {
  const { perfiles, yo, toast, recargar } = useApp()
  async function cambiar(p: Perfil, c: Partial<Perfil>) {
    const { error } = await sb.from('perfiles').update(c).eq('id', p.id)
    if (error) toast(msgError(error), 'error'); else { toast('Guardado'); recargar() }
  }
  const pend = perfiles.filter(p => !p.activo)
  return (
    <div>
      <h2>Usuarios</h2>
      <p className="note top">Cada persona se registra con su correo; aquí la activas y eliges su rol. <b>Técnico</b>: carga equipos y fotos. <b>Metrólogo</b>: además revisa (check) y libera las fotos. <b>Administrador</b>: todo, incluido este panel.</p>
      {pend.length > 0 && <h3>Por activar ({pend.length})</h3>}
      {[...pend, ...perfiles.filter(p => p.activo)].map((p, i) => (
        <div key={p.id}>
          {i === pend.length && pend.length > 0 && <h3>Activos</h3>}
          <div className="row">
            <span><b>{p.nombre}</b><small>{p.email}</small></span>
            <span className="urow">
              <select className="inp sm" value={p.rol} disabled={p.id === yo?.id} aria-label={'Rol de ' + p.nombre}
                onChange={e => cambiar(p, { rol: e.target.value as Rol })}>
                {Object.entries(ROL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {p.id !== yo?.id && (p.activo
                ? <button className="btn sm bad" onClick={() => cambiar(p, { activo: false })}>Desactivar</button>
                : <button className="btn sm ok" onClick={() => cambiar(p, { activo: true })}>Activar</button>)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
