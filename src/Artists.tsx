import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'

type Option = { id: number; name: string }
type Artist = {
  id: string
  project_name: string
  type_id: number
  genre_id: number
  contact_name: string
  phone: string
  email: string | null
  member_count: number | null
  location: string | null
  ranking: number | null
  conditions: string | null
  last_fee: number | null
}

const pageSize = 10
const rankingLabels = [
  'No convoca público (0 a 10 personas)',
  '10 a 25 personas',
  '25 a 50 personas',
  '50 a 100 personas',
  'Más de 100 personas',
]
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })

export function Artists() {
  const [artists, setArtists] = useState<Artist[]>([])
  const [types, setTypes] = useState<Option[]>([])
  const [genres, setGenres] = useState<Option[]>([])
  const [editing, setEditing] = useState<Artist | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Artist | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [ascending, setAscending] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(0) }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      let query = supabase.from('artists').select('*', { count: 'exact' })
      const term = search.replace(/[%,()*\\]/g, ' ').trim()
      if (term) query = query.or(`project_name.ilike.%${term}%,contact_name.ilike.%${term}%,location.ilike.%${term}%`)
      const [list, typeResult, genreResult] = await Promise.all([
        query.order('project_name', { ascending }).order('id').range(page * pageSize, page * pageSize + pageSize - 1),
        supabase.from('artist_types').select('id, name').order('id'),
        supabase.from('music_genres').select('id, name').order('name'),
      ])
      if (!active) return
      setLoading(false)
      const failure = list.error ?? typeResult.error ?? genreResult.error
      if (failure) { setError(`No se pudieron cargar los artistas: ${failure.message}`); return }
      setArtists(list.data ?? [])
      setTotal(list.count ?? 0)
      setTypes(typeResult.data ?? [])
      setGenres(genreResult.data ?? [])
    }
    void load()
    return () => { active = false }
  }, [search, page, ascending, reload])

  const refresh = () => setReload((value) => value + 1)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const label = (options: Option[], id: number) => options.find((option) => option.id === id)?.name ?? 'No disponible'

  async function remove() {
    if (!deleting) return
    setBusy(true)
    setDeleteError('')
    const { data, error: failure } = await supabase.from('artists').delete().eq('id', deleting.id).select('id').maybeSingle()
    if (failure || !data) { setDeleteError(failure ? `No se pudo eliminar: ${failure.message}` : 'El artista ya no existe o no tienes permiso para eliminarlo.'); setBusy(false); return }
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
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh() }} />}
      {deleting && <Modal title="Eliminar artista" busy={busy} onClose={() => setDeleting(null)}>
        <div {...stylex.props(v.confirmBody)}>¿Eliminar <strong>{deleting.project_name}</strong>? Esta acción no se puede deshacer.</div>
        {deleteError && <div {...stylex.props(styles.modalError)} role="alert">{deleteError}</div>}
        <div {...stylex.props(styles.modalActions)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>{busy ? 'Eliminando…' : 'Eliminar artista'}</button>
        </div>
      </Modal>}
      <div {...stylex.props(v.toolbar)}>
        <input {...stylex.props(v.search)} type="search" aria-label="Buscar artistas" placeholder="Buscar por proyecto, contacto o ubicación" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => setEditing('new')}>Nuevo artista</button>
      </div>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      <section {...stylex.props(styles.boxed)} aria-busy={loading}>
        <div {...stylex.props(a.tableWrap)}>
          <table {...stylex.props(a.table)}>
            <thead><tr>
              <th {...stylex.props(v.th)} aria-sort={ascending ? 'ascending' : 'descending'}>
                <button {...stylex.props(v.sortButton)} type="button" onClick={() => { setAscending(!ascending); setPage(0) }}>Proyecto {ascending ? '↑' : '↓'}</button>
              </th>
              <th {...stylex.props(v.th)}>Tipo</th><th {...stylex.props(v.th)}>Género</th>
              <th {...stylex.props(v.th)}>Contacto</th><th {...stylex.props(v.th)}>Ubicación</th>
              <th {...stylex.props(v.th)}>Ranking</th><th {...stylex.props(v.th)}>Último caché</th>
              <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th>
            </tr></thead>
            <tbody>{artists.map((artist) => <tr key={artist.id}>
              <td {...stylex.props(v.td, v.name)}>{artist.project_name}</td>
              <td {...stylex.props(v.td)}>{label(types, artist.type_id)}</td>
              <td {...stylex.props(v.td)}>{label(genres, artist.genre_id)}</td>
              <td {...stylex.props(v.td)}>{artist.contact_name}<div {...stylex.props(v.muted)}>{artist.phone}</div></td>
              <td {...stylex.props(v.td)}>{artist.location ?? '—'}</td>
              <td {...stylex.props(v.td)}>{artist.ranking ? <span {...stylex.props(a.stars)} aria-label={`${artist.ranking} de 5 estrellas: ${rankingLabels[artist.ranking - 1]}`}>{'★'.repeat(artist.ranking)}{'☆'.repeat(5 - artist.ranking)}</span> : '—'}</td>
              <td {...stylex.props(v.td)}>{artist.last_fee === null ? '—' : money.format(artist.last_fee)}</td>
              <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
                <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setEditing(artist)}>Editar</button>
                <button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" onClick={() => { setDeleteError(''); setDeleting(artist) }}>Eliminar</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {!loading && !error && !artists.length && <div {...stylex.props(styles.emptyState)}>{search ? 'Ningún artista coincide con la búsqueda.' : 'Aún no hay artistas.'}</div>}
        <div {...stylex.props(v.pagination)}><span>{total} {total === 1 ? 'artista' : 'artistas'}</span>
          <div {...stylex.props(v.paginationButtons)}>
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
  artist: Artist | null; types: Option[]; genres: Option[]; onClose: () => void; onSaved: () => void
}) {
  const [name, setName] = useState(artist?.project_name ?? '')
  const [type, setType] = useState(artist ? String(artist.type_id) : '')
  const [genre, setGenre] = useState(artist ? String(artist.genre_id) : '')
  const [contact, setContact] = useState(artist?.contact_name ?? '')
  const [phone, setPhone] = useState(artist?.phone ?? '')
  const [email, setEmail] = useState(artist?.email ?? '')
  const [members, setMembers] = useState(artist?.member_count?.toString() ?? '')
  const [location, setLocation] = useState(artist?.location ?? '')
  const [ranking, setRanking] = useState(artist?.ranking ?? 0)
  const [conditions, setConditions] = useState(artist?.conditions ?? '')
  const [fee, setFee] = useState(artist?.last_fee?.toString() ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !contact.trim() || !phone.trim() || !type || !genre) {
      setError('Completa los campos obligatorios.')
      return
    }
    setBusy(true)
    setError('')
    const values = {
      project_name: name.trim(), type_id: Number(type), genre_id: Number(genre),
      contact_name: contact.trim(), phone: phone.trim(), email: email.trim() || null,
      member_count: members ? Number(members) : null, location: location.trim() || null,
      ranking: ranking || null, conditions: conditions.trim() || null, last_fee: fee === '' ? null : Number(fee),
    }
    const result = artist
      ? await supabase.from('artists').update(values).eq('id', artist.id).select('id').single()
      : await supabase.from('artists').insert(values).select('id').single()
    if (result.error) { setError(`No se pudo guardar el artista: ${result.error.message}`); setBusy(false); return }
    onSaved()
  }

  return <Modal title={artist ? 'Editar artista' : 'Nuevo artista'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.formBody)}>
        <label {...stylex.props(a.field, a.full)}>Nombre del proyecto *
          <input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Tipo *
          <select {...stylex.props(a.select)} required value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Selecciona un tipo</option>{types.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.field)}>Género musical *
          <select {...stylex.props(a.select)} required value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">Selecciona un género</option>{genres.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label {...stylex.props(a.field)}>Nombre de contacto *
          <input required maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Teléfono *
          <input type="tel" required maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} />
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
