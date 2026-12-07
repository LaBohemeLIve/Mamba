import { useEffect, useMemo, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { ActionMenu } from './EventActions'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { artistSearchFilter } from './artistSearch'
import { deleteLogo, logoTypes, logoUrl, maxLogoBytes, uploadLogo } from './lib/drive'

type Option = { id: number; name: string }
type Artist = {
  id: string
  project_name: string
  type_id: number | null
  genre_id: number | null
  contact_name: string | null
  phone: string | null
  email: string | null
  member_count: number | null
  location: string | null
  ranking: number | null
  conditions: string | null
  last_fee: number | null
  logo_file_id: string | null
}

const rankingLabels = [
  'No convoca público (0 a 10 personas)',
  '10 a 25 personas',
  '25 a 50 personas',
  '50 a 100 personas',
  'Más de 100 personas',
]
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })

export function Artists({ initialArtistId }: { initialArtistId?: string | null }) {
  const [artists, setArtists] = useState<Artist[]>([])
  const [types, setTypes] = useState<Option[]>([])
  const [genres, setGenres] = useState<Option[]>([])
  const [editing, setEditing] = useState<Artist | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Artist | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [typeFilter, setTypeFilter] = useState('')
  const [genreFilter, setGenreFilter] = useState('')
  const [rankingFilter, setRankingFilter] = useState('')
  const [total, setTotal] = useState(0)
  const [ascending, setAscending] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!initialArtistId) return
    let active = true
    void supabase.from('artists').select('*').eq('id', initialArtistId).maybeSingle().then(({ data, error: failure }) => {
      if (!active) return
      if (failure || !data) setNotice(failure ? `No se pudo abrir el artista: ${failure.message}` : 'El artista vinculado ya no existe.')
      else setEditing(data)
    })
    return () => { active = false }
  }, [initialArtistId])

  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(0) }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput, search])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      let query = supabase.from('artists').select('*', { count: 'exact' })
      if (search) query = query.or(artistSearchFilter(search))
      if (typeFilter) query = query.eq('type_id', Number(typeFilter))
      if (genreFilter) query = query.eq('genre_id', Number(genreFilter))
      if (rankingFilter) query = query.eq('ranking', Number(rankingFilter))
      const [list, typeResult, genreResult] = await Promise.all([
        query.order('project_name', { ascending }).order('id').range(page * pageSize, page * pageSize + pageSize - 1),
        supabase.from('artist_types').select('id, name').order('id'),
        supabase.from('music_genres').select('id, name').order('name'),
      ])
      if (!active) return
      setLoading(false)
      const failure = list.error ?? typeResult.error ?? genreResult.error
      if (failure) { setError(`No se pudieron cargar los artistas: ${failure.message}`); return }
      if (page > 0 && list.count !== null && page * pageSize >= list.count) {
        setPage(Math.max(0, Math.ceil(list.count / pageSize) - 1))
        return
      }
      setArtists(list.data ?? [])
      setTotal(list.count ?? 0)
      setTypes(typeResult.data ?? [])
      setGenres(genreResult.data ?? [])
    }
    void load()
    return () => { active = false }
  }, [search, page, pageSize, typeFilter, genreFilter, rankingFilter, ascending, reload])

  const refresh = () => setReload((value) => value + 1)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const hasFilters = Boolean(search || typeFilter || genreFilter || rankingFilter)
  const label = (options: Option[], id: number | null) => options.find((option) => option.id === id)?.name ?? 'Sin completar'

  async function remove() {
    if (!deleting) return
    setBusy(true)
    setDeleteError('')
    setNotice('')
    const { data, error: failure } = await supabase.from('artists').delete().eq('id', deleting.id).select('id').maybeSingle()
    if (failure || !data) { setDeleteError(failure ? `No se pudo eliminar: ${failure.message}` : 'El artista ya no existe o no tienes permiso para eliminarlo.'); setBusy(false); return }
    if (deleting.logo_file_id) {
      try {
        await deleteLogo('artists', deleting.logo_file_id)
      } catch {
        setNotice('El artista se eliminó, pero no se pudo eliminar su logo de Google Drive.')
      }
    }
    if (artists.length === 1 && page > 0) setPage(page - 1)
    setBusy(false)
    setDeleting(null)
    refresh()
  }

  return (
    <>
      <div {...stylex.props(styles.pageHeading)}>
        <div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
          <h1 {...stylex.props(styles.pageTitle)}>Artistas</h1>
          <p {...stylex.props(styles.pageDescription)}>Gestiona proyectos artísticos y sus contactos.</p>
        </div>
      </div>
      {editing && <ArtistForm key={editing === 'new' ? 'new' : editing.id}
        artist={editing === 'new' ? null : editing} types={types} genres={genres}
        onClose={() => setEditing(null)} onSaved={(warning) => { setEditing(null); setNotice(warning); refresh() }} />}
      {deleting && <Modal title="Eliminar artista" busy={busy} onClose={() => setDeleting(null)}>
        <div {...stylex.props(v.confirmBody)}>¿Eliminar <strong>{deleting.project_name}</strong>? Esta acción no se puede deshacer.</div>
        {deleteError && <div {...stylex.props(styles.modalError)} role="alert">{deleteError}</div>}
        <div {...stylex.props(styles.modalActions)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>{busy ? 'Eliminando…' : 'Eliminar artista'}</button>
        </div>
      </Modal>}
      <div {...stylex.props(v.toolbar)}>
        <input {...stylex.props(v.search)} type="search" aria-label="Buscar artistas" placeholder="Buscar por proyecto, contacto, teléfono, email o ubicación" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => setEditing('new')}>Nuevo artista</button>
      </div>
      <div {...stylex.props(a.filters)} aria-label="Filtros de artistas">
        <label {...stylex.props(a.filterLabel)}>Tipo
          <select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(0) }}>
            <option value="">Todos los tipos</option>
            {types.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.filterLabel)}>Género musical
          <select value={genreFilter} onChange={(event) => { setGenreFilter(event.target.value); setPage(0) }}>
            <option value="">Todos los géneros</option>
            {genres.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.filterLabel)}>Ranking
          <select value={rankingFilter} onChange={(event) => { setRankingFilter(event.target.value); setPage(0) }}>
            <option value="">Todos los rankings</option>
            {rankingLabels.map((label, index) => <option value={index + 1} key={label}>{index + 1} {index === 0 ? 'estrella' : 'estrellas'} · {label}</option>)}
          </select>
        </label>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={!searchInput && !typeFilter && !genreFilter && !rankingFilter}
          onClick={() => { setSearchInput(''); setSearch(''); setTypeFilter(''); setGenreFilter(''); setRankingFilter(''); setPage(0) }}>Limpiar filtros</button>
      </div>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      {notice && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{notice}</div>}
      <section {...stylex.props(styles.boxed)} aria-busy={loading}>
        <div {...stylex.props(a.tableWrap)}>
          <table {...stylex.props(a.table)}>
            <thead><tr>
              <th {...stylex.props(v.th, v.logoCell)}><span {...stylex.props(styles.srOnly)}>Logo</span></th>
              <th {...stylex.props(v.th)} aria-sort={ascending ? 'ascending' : 'descending'}>
                <button {...stylex.props(v.sortButton)} type="button" onClick={() => { setAscending(!ascending); setPage(0) }}>Proyecto {ascending ? '↑' : '↓'}</button>
              </th>
              <th {...stylex.props(v.th)}>Tipo</th><th {...stylex.props(v.th)}>Género</th>
              <th {...stylex.props(v.th)}>Contacto</th><th {...stylex.props(v.th)}>Ubicación</th>
              <th {...stylex.props(v.th)}>Ranking</th><th {...stylex.props(v.th)}>Último caché</th>
              <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th>
            </tr></thead>
            <tbody>{artists.map((artist) => <tr key={artist.id}>
              <td {...stylex.props(v.td)}>{artist.logo_file_id
                ? <img {...stylex.props(v.logo)} src={logoUrl(artist.logo_file_id)} alt={`Logo de ${artist.project_name}`} loading="lazy" referrerPolicy="no-referrer" />
                : <span {...stylex.props(v.logoPlaceholder)} aria-hidden="true">{artist.project_name.slice(0, 2).toUpperCase()}</span>}</td>
              <td {...stylex.props(v.td, v.name)}>{artist.project_name}</td>
              <td {...stylex.props(v.td)}>{label(types, artist.type_id)}</td>
              <td {...stylex.props(v.td)}>{label(genres, artist.genre_id)}</td>
              <td {...stylex.props(v.td)}>{artist.contact_name ?? 'Sin completar'}<div {...stylex.props(v.muted)}>{artist.phone}</div></td>
              <td {...stylex.props(v.td)}>{artist.location ?? '—'}</td>
              <td {...stylex.props(v.td)}>{artist.ranking ? <span {...stylex.props(a.stars)} aria-label={`${artist.ranking} de 5 estrellas: ${rankingLabels[artist.ranking - 1]}`}>{'★'.repeat(artist.ranking)}{'☆'.repeat(5 - artist.ranking)}</span> : '—'}</td>
              <td {...stylex.props(v.td)}>{artist.last_fee === null ? '—' : money.format(artist.last_fee)}</td>
              <td {...stylex.props(v.td)}><ActionMenu label={`Opciones de ${artist.project_name}`} actions={[
  { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
  { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true },
]} onSelect={(action) => { if (action === 'edit') setEditing(artist); else { setDeleteError(''); setDeleting(artist) } }} /></td>
            </tr>)}</tbody>
          </table>
        </div>
        {!loading && !error && !artists.length && <div {...stylex.props(styles.emptyState)}>{hasFilters ? 'Ningún artista coincide con los filtros.' : 'Aún no hay artistas.'}</div>}
        <div {...stylex.props(v.pagination)}><span>{total} {total === 1 ? 'artista' : 'artistas'}</span>
          <div {...stylex.props(v.paginationButtons)}>
            <label {...stylex.props(a.pageSizeLabel)}>Por página
              <select aria-label="Artistas por página" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}>
                {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <button {...stylex.props(styles.button, styles.secondary)} disabled={page === 0 || loading} type="button" onClick={() => setPage(page - 1)}>Anterior</button>
            <span>Página {page + 1} de {pages}</span>
            <button {...stylex.props(styles.button, styles.secondary)} disabled={page + 1 >= pages || loading} type="button" onClick={() => setPage(page + 1)}>Siguiente</button>
          </div>
        </div>
      </section>
    </>
  )
}

function ArtistForm({ artist, types, genres, onClose, onSaved }: {
  artist: Artist | null; types: Option[]; genres: Option[]; onClose: () => void; onSaved: (warning: string) => void
}) {
  const [name, setName] = useState(artist?.project_name ?? '')
  const [type, setType] = useState(artist?.type_id?.toString() ?? '')
  const [genre, setGenre] = useState(artist?.genre_id?.toString() ?? '')
  const [contact, setContact] = useState(artist?.contact_name ?? '')
  const [phone, setPhone] = useState(artist?.phone ?? '')
  const [email, setEmail] = useState(artist?.email ?? '')
  const [members, setMembers] = useState(artist?.member_count?.toString() ?? '')
  const [location, setLocation] = useState(artist?.location ?? '')
  const [ranking, setRanking] = useState(artist?.ranking ?? 0)
  const [conditions, setConditions] = useState(artist?.conditions ?? '')
  const [fee, setFee] = useState(artist?.last_fee?.toString() ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [fileError, setFileError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const preview = useMemo(() => file ? URL.createObjectURL(file) : null, [file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  function chooseFile(next: File | null) {
    if (!next) return
    setFile(null)
    if (!logoTypes.includes(next.type)) { setFileError('El logo debe ser PNG, JPG, WebP o GIF.'); return }
    if (next.size > maxLogoBytes) { setFileError('El logo no puede superar 2 MB.'); return }
    setFileError('')
    setFile(next)
    setRemoveLogo(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (fileError) return
    if (!name.trim() || ((!artist || artist.contact_name) && !contact.trim())
      || ((!artist || artist.phone) && !phone.trim()) || ((!artist || artist.type_id) && !type)
      || ((!artist || artist.genre_id) && !genre)) {
      setError('Completa los campos obligatorios.')
      return
    }
    setBusy(true)
    setError('')
    let newFileId: string | null = null
    try {
      if (file) newFileId = await uploadLogo('artists', file)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo subir el logo.')
      setBusy(false)
      return
    }
    const previousId = artist?.logo_file_id ?? null
    const logo_file_id = newFileId ?? (removeLogo ? null : previousId)
    const values = {
      project_name: name.trim(), type_id: type ? Number(type) : null, genre_id: genre ? Number(genre) : null,
      contact_name: contact.trim() || null, phone: phone.trim() || null, email: email.trim() || null,
      member_count: members ? Number(members) : null, location: location.trim() || null,
      ranking: ranking || null, conditions: conditions.trim() || null, last_fee: fee === '' ? null : Number(fee),
      logo_file_id,
    }
    const result = artist
      ? await supabase.from('artists').update(values).eq('id', artist.id).select('id').single()
      : await supabase.from('artists').insert(values).select('id').single()
    if (result.error) {
      let cleanupWarning = ''
      if (newFileId) {
        try { await deleteLogo('artists', newFileId) }
        catch { cleanupWarning = ' No se pudo eliminar el logo recién subido de Google Drive.' }
      }
      setError(`No se pudo guardar el artista: ${result.error.message}.${cleanupWarning}`)
      setBusy(false)
      return
    }
    let warning = ''
    if (previousId && previousId !== logo_file_id) {
      try { await deleteLogo('artists', previousId) }
      catch { warning = 'El artista se guardó, pero no se pudo eliminar el logo anterior de Google Drive.' }
    }
    onSaved(warning)
  }

  const currentLogo = preview ?? (!removeLogo && artist?.logo_file_id ? logoUrl(artist.logo_file_id) : null)

  return <Modal title={artist ? 'Editar artista' : 'Nuevo artista'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.formBody)}>
        <div {...stylex.props(v.field, v.fullRow)}>
          Logo (opcional)
          <div {...stylex.props(v.logoField)}>
            {currentLogo && <img {...stylex.props(v.logo)} src={currentLogo} alt="Logo actual" referrerPolicy="no-referrer" />}
            <input type="file" accept={logoTypes.join(',')} aria-label="Seleccionar logo" onChange={(event) => { chooseFile(event.target.files?.[0] ?? null); event.target.value = '' }} />
            {(fileError || ((artist?.logo_file_id || file) && !removeLogo)) && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setFile(null); setRemoveLogo(Boolean(artist?.logo_file_id)); setFileError('') }}>Quitar logo</button>}
          </div>
          <span {...stylex.props(v.hint)}>PNG, JPG, WebP o GIF de hasta 2 MB. Se guarda en Google Drive y es visible para quien tenga el enlace.</span>
          {fileError && <div {...stylex.props(styles.modalError)} role="alert">{fileError}</div>}
        </div>
        <label {...stylex.props(a.field, a.full)}>Nombre del proyecto *
          <input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Tipo{(!artist || artist.type_id) ? ' *' : ''}
          <select {...stylex.props(a.select)} required={!artist || Boolean(artist.type_id)} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Selecciona un tipo</option>{types.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.field)}>Género musical{(!artist || artist.genre_id) ? ' *' : ''}
          <select {...stylex.props(a.select)} required={!artist || Boolean(artist.genre_id)} value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">Selecciona un género</option>{genres.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.field)}>Nombre de contacto{(!artist || artist.contact_name) ? ' *' : ''}
          <input required={!artist || Boolean(artist.contact_name)} maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Teléfono{(!artist || artist.phone) ? ' *' : ''}
          <input type="tel" required={!artist || Boolean(artist.phone)} maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Email
          <input type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Cantidad de integrantes
          <input type="number" min={1} max={10000} step={1} value={members} onChange={(e) => setMembers(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Ubicación
          <input maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Último caché (ARS)
          <input type="number" min={0} max={9999999999.99} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
        </label>
        <fieldset {...stylex.props(a.full)}><legend>Ranking</legend>
          <div {...stylex.props(a.starGroup)}>
            <label {...stylex.props(a.starOption)}><input {...stylex.props(a.radio)} type="radio" name="ranking" checked={ranking === 0} onChange={() => setRanking(0)} />Sin ranking</label>
            {rankingLabels.map((label, index) => <label {...stylex.props(a.starOption)} key={label} title={label}>
              <input {...stylex.props(a.radio)} type="radio" name="ranking" checked={ranking === index + 1} onChange={() => setRanking(index + 1)} />
              <span aria-hidden="true">★ {index + 1}</span><span {...stylex.props(styles.srOnly)}>{index + 1} estrellas: {label}</span>
            </label>)}
          </div>
          {ranking > 0 && <p {...stylex.props(a.hint)}>{rankingLabels[ranking - 1]}</p>}
        </fieldset>
        <label {...stylex.props(a.field, a.full)}>Condiciones
          <textarea {...stylex.props(a.textarea)} value={conditions} onChange={(e) => setConditions(e.target.value)} />
        </label>
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar artista'}</button>
      </div>
    </form>
  </Modal>
}
