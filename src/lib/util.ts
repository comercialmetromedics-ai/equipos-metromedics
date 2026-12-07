export const TZ = 'America/Bogota'
export const fdate = (s: string) => new Date(s).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ })
export const fhora = (s: string) => new Date(s).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ })
/** Orden en mayúsculas sin espacios: "4120 cal mmcs" → "4120-CAL-MMCS" */
export const normOrden = (s: string) => s.trim().toUpperCase().replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '')
export const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const ROL: Record<string, string> = { usuario: 'Técnico', metrologo: 'Metrólogo', admin: 'Administrador' }
