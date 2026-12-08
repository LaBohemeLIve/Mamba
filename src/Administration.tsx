import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { type Branding, isBranding } from './lib/branding'
import { deleteLogo, logoTypes, logoUrl, maxLogoBytes, uploadLogo } from './lib/drive'
import { supabase } from './lib/supabase'

async function prepareImage(file: File): Promise<File> {
  if (!logoTypes.includes(file.type)) throw new Error('La imagen debe ser PNG, JPG, WebP o GIF.')
  if (file.size > maxLogoBytes) throw new Error('La imagen no puede superar 2 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    try { await image.decode() }
    catch { throw new Error('No se pudo leer la imagen seleccionada.') }
    if (image.naturalWidth < 512 || image.naturalWidth !== image.naturalHeight) {
      throw new Error('La imagen debe ser cuadrada y tener al menos 512 × 512 píxeles.')
    }
    const canvas = document.createElement('canvas')
    canvas.width = 512; canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar la imagen.')
    context.drawImage(image, 0, 0, 512, 512)
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('No se pudo convertir la imagen a PNG.')), 'image/png')
    })
    if (png.size > maxLogoBytes) throw new Error('La imagen procesada supera 2 MB.')
    return new File([png], 'identidad.png', { type: 'image/png' })
  } finally { URL.revokeObjectURL(url) }
}

export function Administration({ branding, onSaved }: { branding: Branding; onSaved: (value: Branding) => void }) {
  const [name, setName] = useState(branding.name ?? '')
  const [slogan, setSlogan] = useState(branding.slogan ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const preview = useMemo(() => file ? URL.createObjectURL(file) : null, [file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    let uploaded: string | null = null
    let saved = false
    let saveStarted = false
    let saveRejected = false
    try {
      if (file) {
        const image = await prepareImage(file)
        uploaded = await uploadLogo('branding', image)
      }
      const logoId = uploaded ?? (removeLogo ? null : branding.logo_file_id)
      saveStarted = true
      const result = await supabase.rpc('save_app_branding', {
        p_name: name.trim() || null, p_slogan: slogan.trim() || null,
        p_logo_file_id: logoId, p_revision: branding.revision,
      })
      if (result.error) {
        saveRejected = result.status >= 400 && result.status < 500 && result.status !== 408 && result.status !== 429
        throw new Error(result.error.message)
      }
      saved = true
      if (!isBranding(result.data)) throw new Error('La configuración se guardó, pero la respuesta es inválida. Recarga la página.')
      onSaved(result.data)
      setName(result.data.name ?? ''); setSlogan(result.data.slogan ?? '')
      setFile(null); setRemoveLogo(false)
      if (inputRef.current) inputRef.current.value = ''
      let warning = ''
      if (branding.logo_file_id && branding.logo_file_id !== logoId) {
        try { await deleteLogo('branding', branding.logo_file_id) }
        catch { warning = ' No se pudo eliminar la imagen anterior de Google Drive.' }
      }
      setNotice(`Configuración guardada.${warning}`)
    } catch (failure) {
      let warning = ''
      if (uploaded && !saved) {
        if (!saveStarted || saveRejected) {
          try { await deleteLogo('branding', uploaded) }
          catch { warning = ' No se pudo eliminar la imagen recién subida de Google Drive.' }
        } else {
          warning = ' No se pudo confirmar si se guardó la configuración; la imagen quedó en Google Drive. Recarga antes de intentarlo otra vez.'
        }
      }
      setError(`${failure instanceof Error ? failure.message : 'No se pudo guardar la configuración.'}${warning}`)
    } finally { setBusy(false) }
  }

  const currentLogo = preview ?? (!removeLogo && branding.logo_file_id ? logoUrl(branding.logo_file_id, 512) : null)
  return <>
    <div {...stylex.props(styles.pageHeading)}><div>
      <div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Administración</h1>
      <p {...stylex.props(styles.pageDescription)}>Configura la identidad de la aplicación.</p>
    </div></div>
    <form {...stylex.props(styles.boxed)} onSubmit={(event) => void save(event)}>
      <div {...stylex.props(styles.boxedHeading, styles.boxedGroupHeading)}>Identidad</div>
      <div {...stylex.props(v.formBody)}>
        <label {...stylex.props(v.field, v.fullRow)}>Nombre o razón social
          <input value={name} maxLength={120} placeholder="Mamba" onChange={(event) => setName(event.target.value)} />
        </label>
        <label {...stylex.props(v.field, v.fullRow)}>Slogan
          <input value={slogan} maxLength={160} onChange={(event) => setSlogan(event.target.value)} />
        </label>
        <div {...stylex.props(v.field, v.fullRow)}>Imagen de la aplicación
          <div {...stylex.props(v.logoField)}>
            {currentLogo && <img {...stylex.props(v.logo)} src={currentLogo} alt="Vista previa de la imagen" referrerPolicy="no-referrer" />}
            <input ref={inputRef} type="file" accept={logoTypes.join(',')} aria-label="Seleccionar imagen" onChange={(event) => {
              setFile(event.target.files?.[0] ?? null); setRemoveLogo(false); setError(''); setNotice('')
            }} />
            {(branding.logo_file_id || file) && !removeLogo && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => {
              setFile(null); setRemoveLogo(Boolean(branding.logo_file_id))
              if (inputRef.current) inputRef.current.value = ''
            }}>Quitar imagen</button>}
          </div>
          <span {...stylex.props(v.hint)}>Imagen cuadrada de al menos 512 × 512 píxeles, PNG, JPG, WebP o GIF, hasta 2 MB. Se guarda como PNG de 512 píxeles y será pública para mostrarla en el acceso.</span>
        </div>
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
      <div {...stylex.props(v.formActions)}>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </form>
  </>
}
