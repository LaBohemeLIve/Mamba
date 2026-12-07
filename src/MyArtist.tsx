import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { supabase } from './lib/supabase'
import { logoUrl } from './lib/drive'

type Option = { id: number; name: string }
type MyArtistData = {
  project_name: string; type_id: number; genre_id: number; contact_name: string | null; phone: string | null
  email: string | null; member_count: number | null; location: string | null; conditions: string | null
  last_fee: number | null; logo_file_id: string | null
}

export function MyArtist() {
  const [artist, setArtist] = useState<MyArtistData | null>(null)
  const [types, setTypes] = useState<Option[]>([])
  const [genres, setGenres] = useState<Option[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    async function load() {
      const [mine, typeRows, genreRows] = await Promise.all([
        supabase.rpc('my_artist'),
        supabase.from('artist_types').select('id, name').order('name'),
        supabase.from('music_genres').select('id, name').order('name'),
      ])
      if (mine.error || typeRows.error || genreRows.error) setError('No se pudo cargar tu ficha de artista.')
      else { setArtist(mine.data as MyArtistData | null); setTypes(typeRows.data); setGenres(genreRows.data) }
      setLoading(false)
    }
    void load()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const number = (name: string) => text(name) === '' ? null : Number(text(name))
    setBusy(true); setError(''); setNotice('')
    const values = {
      project: text('project'), type: Number(text('type')), genre: Number(text('genre')), contact: text('contact'),
      contact_email: text('email'), members: number('members'), place: text('place'), terms: text('terms'), fee: number('fee'),
    }
    const { error: failure } = await supabase.rpc('update_my_artist', values)
    if (failure) setError(`No se pudo guardar: ${failure.message}`)
    else {
      setNotice('Tu ficha se guardó.')
      setArtist((current) => current && {
        ...current, project_name: values.project, type_id: values.type, genre_id: values.genre, contact_name: values.contact || null,
        email: values.contact_email || null, member_count: values.members, location: values.place || null,
        conditions: values.terms || null, last_fee: values.fee,
      })
    }
    setBusy(false)
  }

  if (loading) return <p role="status">Cargando…</p>
  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div>
        <div {...stylex.props(styles.sectionKicker)}>ESPACIO DE TRABAJO / MI FICHA</div>
        <h1 {...stylex.props(styles.pageTitle)}>Mi ficha de artista</h1>
        <p {...stylex.props(styles.pageDescription)}>Revisa y actualiza la información de tu proyecto.</p>
      </div>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    {!artist && !error && <p>Tu usuario todavía no tiene una ficha de artista asociada.</p>}
    {artist && <form key={JSON.stringify(artist)} onSubmit={(event) => void submit(event)}>
      <div {...stylex.props(v.formBody)}>
        {artist.logo_file_id && <div {...stylex.props(v.field, v.fullRow)}>Logo
          <img {...stylex.props(v.logo)} src={logoUrl(artist.logo_file_id)} alt="Logo del proyecto" referrerPolicy="no-referrer" /></div>}
        <label {...stylex.props(a.field, a.full)}>Nombre del proyecto *
          <input name="project" required maxLength={120} defaultValue={artist.project_name} /></label>
        <label {...stylex.props(a.field)}>Tipo *
          <select {...stylex.props(a.select)} name="type" required defaultValue={artist.type_id}>{types.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label {...stylex.props(a.field)}>Género musical *
          <select {...stylex.props(a.select)} name="genre" required defaultValue={artist.genre_id}>{genres.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label {...stylex.props(a.field)}>Nombre de contacto
          <input name="contact" maxLength={120} defaultValue={artist.contact_name ?? ''} /></label>
        <label {...stylex.props(a.field)}>Teléfono (para cambiarlo, contacta a un administrador)
          <input type="tel" value={artist.phone ?? ''} readOnly /></label>
        <label {...stylex.props(a.field)}>Email
          <input name="email" type="email" maxLength={254} defaultValue={artist.email ?? ''} /></label>
        <label {...stylex.props(a.field)}>Cantidad de integrantes
          <input name="members" type="number" min={1} max={10000} step={1} defaultValue={artist.member_count ?? ''} /></label>
        <label {...stylex.props(a.field)}>Ubicación
          <input name="place" maxLength={200} defaultValue={artist.location ?? ''} /></label>
        <label {...stylex.props(a.field)}>Último caché (ARS)
          <input name="fee" type="number" min={0} max={9999999999.99} step="0.01" defaultValue={artist.last_fee ?? ''} /></label>
        <label {...stylex.props(a.field, a.full)}>Condiciones
          <textarea {...stylex.props(a.textarea)} name="terms" defaultValue={artist.conditions ?? ''} /></label>
      </div>
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </form>}
  </>
}
