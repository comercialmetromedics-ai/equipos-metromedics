import type { FotoNueva } from './lib/types'
import { TomarFotos } from './ui'

export const nuevas = (files: File[]): FotoNueva[] =>
  files.filter(f => f.type.startsWith('image/')).map(f => ({ k: crypto.randomUUID(), file: f, desc: '', url: URL.createObjectURL(f) }))

/** Lista de fotos por subir: cada una con su descripción obligatoria */
export default function FotosNuevas({ fotos, set, intento }: { fotos: FotoNueva[]; set: (f: FotoNueva[]) => void; intento: boolean }) {
  const upd = (k: string, desc: string) => set(fotos.map(f => (f.k === k ? { ...f, desc } : f)))
  const quitar = (k: string) => { const f = fotos.find(x => x.k === k); if (f) URL.revokeObjectURL(f.url); set(fotos.filter(x => x.k !== k)) }
  return (
    <div>
      {fotos.map((f, i) => (
        <div className="fnew" key={f.k}>
          <img src={f.url} alt="" />
          <div className="fnew-b">
            <label className="hint" htmlFor={'d' + f.k}>Foto {i + 1} · descripción</label>
            <input id={'d' + f.k} className={'inp sm' + (intento && !f.desc.trim() ? ' bad' : '')} value={f.desc} maxLength={120}
              placeholder="Ej.: Consultorio 1, placa de datos…" onChange={e => upd(f.k, e.target.value)} />
            <button type="button" className="link" onClick={() => quitar(f.k)}>Quitar</button>
          </div>
        </div>
      ))}
      <TomarFotos onFiles={fs => set([...fotos, ...nuevas(fs)])} label={fotos.length ? '+ Agregar más fotos' : '+ Tomar o elegir fotos'} />
    </div>
  )
}
