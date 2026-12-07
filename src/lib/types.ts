export type Rol = 'usuario' | 'metrologo' | 'admin'
export interface Perfil { id: string; nombre: string; email: string | null; rol: Rol; activo: boolean; created_at: string }
export interface Cliente { id: number; nombre: string; ciudad: string | null; creado_por: string; created_at: string }
export interface Ticket {
  id: number; cliente_id: number; orden: string; equipo: string; nota: string | null
  creado_por: string; created_at: string; updated_at: string
  revisado_at: string | null; revisado_por: string | null; obs_revision: string | null; n_fotos: number
}
export interface Foto { id: number; ticket_id: number; path: string; descripcion: string; creado_por: string; created_at: string }
export interface FotoNueva { k: string; file: File; desc: string; url: string }
