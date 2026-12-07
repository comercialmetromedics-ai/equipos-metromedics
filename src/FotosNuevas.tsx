import type { FotoNueva } from './lib/types'
import { TomarFotos } from './ui'

export const nuevas = (files: File[]): FotoNueva[] =>
  files.filter(f => f.type.startsWith('image/')).map(f => ({ k: crypto.randomUUID(), file: f, url: URL.createObjectURL(f) }))

/** Miniaturas de las fotos por subir, con opción de quitarlas */
export default function FotosNuevas({ fotos, set }: { fotos: FotoNueva[]; set: (f: FotoNueva[]) => void }) {
  const quitar = (k: string) => { const f = fotos.find(x => x.k === k); if (f) URL.revokeObjectURL(f.url); set(fotos.filter(x => x.k !== k)) }
  return (
    <div>
      {fotos.length > 0 && (
        <div className="fmini">
          {fotos.map((f, i) => (
            <div key={f.k}>
              <img src={f.url} alt={'Foto ' + (i + 1)} />
              <button type="button" onClick={() => quitar(f.k)} aria-label={'Quitar foto ' + (i + 1)}>✕</button>
            </div>
          ))}
        </div>
      )}
      <TomarFotos onFiles={fs => set([...fotos, ...nuevas(fs)])} label={fotos.length ? '+ Agregar' : undefined} />
    </div>
  )
}
