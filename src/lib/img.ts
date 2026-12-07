import { sb } from './sb'

const BUCKET = 'fotos'

/** Reduce una foto a máx. 1600 px y JPEG 0,72 (~150–350 KB por foto) */
async function comprimir(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.72))
    return b && b.size < file.size ? b : file
  } catch { return file }
}

/** Sube una foto a la carpeta del usuario y devuelve la ruta guardada */
export async function subirFoto(uid: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Solo se permiten fotos.')
  const blob = await comprimir(file)
  const ext = blob.type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || file.type, upsert: false })
  if (error) throw error
  return path
}

/** Borra archivos del almacenamiento (en lotes de 100) */
export async function borrarArchivos(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100))
    if (error) throw error
  }
}

const cache = new Map<string, { url: string; t: number }>()
export async function urlFirmada(path: string): Promise<string | null> {
  const c = cache.get(path)
  if (c && Date.now() - c.t < 50 * 60 * 1000) return c.url
  const { data } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600)
  if (data?.signedUrl) cache.set(path, { url: data.signedUrl, t: Date.now() })
  return data?.signedUrl ?? null
}
