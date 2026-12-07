import React, { useEffect, useState, type ReactNode } from 'react'
import { urlFirmada } from './lib/img'

export const Tag = ({ k = 'n', children }: { k?: 'ok' | 'bad' | 'w' | 'n'; children: ReactNode }) => <span className={'tag ' + k}>{children}</span>
export const Vacio = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>
export const Cargando = () => <p className="empty">Cargando…</p>

/** Foto guardada; al tocarla se abre en grande */
export function FotoVista({ path, desc, extra }: { path: string; desc: string; extra?: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { let ok = true; urlFirmada(path).then(u => ok && setUrl(u)); return () => { ok = false } }, [path])
  return (
    <figure className="fcard">
      <button type="button" onClick={() => url && setOpen(true)} aria-label={'Ver foto' + (desc ? ': ' + desc : '')}>
        {url ? <img src={url} alt={desc} loading="lazy" /> : <div className="ph">…</div>}
      </button>
      <figcaption>{desc && <b>{desc}</b>}{extra}</figcaption>
      {open && url && (
        <div className="zoom" onClick={() => setOpen(false)} role="dialog">
          <img src={url} alt={desc} />
          {desc && <p className="zcap">{desc}</p>}
          <a className="btn" href={url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>Abrir original</a>
        </div>
      )}
    </figure>
  )
}

/** Dos botones: cámara (una foto) y galería (varias). En Android, "multiple" oculta la cámara, por eso van separados */
export function TomarFotos({ onFiles, label }: { onFiles: (f: File[]) => void; label?: string }) {
  const tomar = (e: React.ChangeEvent<HTMLInputElement>) => { const f = Array.from(e.target.files || []); if (f.length) onFiles(f); e.target.value = '' }
  return (
    <div className="ups">
      <label className="up cam">
        <input type="file" accept="image/*" capture="environment" onChange={tomar} />
        📷 {label?.startsWith('+ Agregar') ? 'Tomar otra foto' : 'Tomar foto'}
      </label>
      <label className="up">
        <input type="file" accept="image/*" multiple onChange={tomar} />
        🖼️ Galería
      </label>
    </div>
  )
}
