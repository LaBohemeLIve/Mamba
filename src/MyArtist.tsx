import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { projectStyles as c } from './projectsStyles'
import { Modal } from './Modal'
import { ActionMenu } from './EventActions'
import { supabase } from './lib/supabase'
import { logoUrl } from './lib/drive'

type Option = { id: number; name: string }
type Project = {
  id: string; project_name: string; type_id: number; genre_id: number; contact_name: string | null; phone: string | null
  email: string | null; member_count: number | null; location: string | null
  logo_file_id: string | null; archived_at: string | null
}

export function MyArtist() {
  const [projects, setProjects] = useState<Project[]>([])
  const [types, setTypes] = useState<Option[]>([])
  const [genres, setGenres] = useState<Option[]>([])
  const [editing, setEditing] = useState<Project | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((key) => key + 1)

  useEffect(() => {
    async function run() {
    const [mine, typeRows, genreRows] = await Promise.all([
      supabase.rpc('my_artists'),
      supabase.from('artist_types').select('id, name').order('name'),
      supabase.from('music_genres').select('id, name').order('name'),
    ])
    if (mine.error || typeRows.error || genreRows.error) setError('No se pudieron cargar tus proyectos.')
    else { setError(''); setProjects(mine.data as Project[]); setTypes(typeRows.data); setGenres(genreRows.data) }
    setLoading(false)
    }
    void run()
  }, [reloadKey])

  async function archive(project: Project) {
    setNotice(''); setError('')
    const archiving = !project.archived_at
    const { error: failure } = await supabase.rpc('archive_my_artist', { artist: project.id, archive: archiving })
    if (failure) { setError(`No se pudo ${archiving ? 'archivar' : 'restaurar'} el proyecto: ${failure.message}`); return }
    setNotice(archiving ? 'Proyecto archivado.' : 'Proyecto restaurado.')
    load()
  }

  const name = (options: Option[], id: number) => options.find((item) => item.id === id)?.name ?? '—'
  const visible = projects.filter((project) => showArchived || !project.archived_at)
  const archivedCount = projects.filter((project) => project.archived_at).length

  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div>
        <div {...stylex.props(styles.sectionKicker)}>ESPACIO DE TRABAJO / MIS PROYECTOS</div>
        <h1 {...stylex.props(styles.pageTitle)}>Mis proyectos</h1>
        <p {...stylex.props(styles.pageDescription)}>Todos tus proyectos artísticos están vinculados a esta cuenta.</p>
      </div>
    </div>
    {editing && <ProjectForm project={editing === 'new' ? null : editing} types={types} genres={genres} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); setNotice('Proyecto guardado.'); load() }} />}
    <div {...stylex.props(v.toolbar)}>
      <label><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Mostrar archivados ({archivedCount})</label>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error) && !projects.length} onClick={() => { setNotice(''); setEditing('new') }}>Nuevo proyecto</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(c.grid)} aria-busy={loading}>
      {visible.map((project) => <article {...stylex.props(c.card, Boolean(project.archived_at) && c.archived)} key={project.id}>
        <div {...stylex.props(c.top)}>
          <div {...stylex.props(c.avatar)} aria-hidden="true">
            {project.logo_file_id ? <img {...stylex.props(c.logo)} src={logoUrl(project.logo_file_id)} alt="" referrerPolicy="no-referrer" /> : project.project_name.charAt(0).toUpperCase()}
          </div>
          <div {...stylex.props(c.title)}>
            <h2 {...stylex.props(c.name)}>{project.project_name}</h2>
            <p {...stylex.props(c.sub)}>{name(types, project.type_id)} · {name(genres, project.genre_id)}</p>
          </div>
          <ActionMenu label={`Opciones de ${project.project_name}`} actions={[
            { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
            { value: 'archive' as const, label: project.archived_at ? 'Restaurar' : 'Archivar', icon: 'M4 7h16v4H4zM6 11v9h12v-9M10 15h4', danger: !project.archived_at, separator: true },
          ]} onSelect={(action) => { if (action === 'edit') { setNotice(''); setEditing(project) } else void archive(project) }} />
        </div>
        <dl {...stylex.props(c.facts)}>
          {project.location && <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Ubicación</dt><dd {...stylex.props(c.value)}>{project.location}</dd></div>}
          {project.member_count && <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Integrantes</dt><dd {...stylex.props(c.value)}>{project.member_count}</dd></div>}
          {project.contact_name && <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Contacto</dt><dd {...stylex.props(c.value)}>{project.contact_name}</dd></div>}
        </dl>
        {project.archived_at && <span {...stylex.props(c.badge)}>Archivado</span>}
      </article>)}
    </section>
    {!loading && !error && !visible.length && <div {...stylex.props(styles.emptyState)}>No tienes proyectos {showArchived ? '' : 'activos '}todavía.</div>}
  </>
}

function ProjectForm({ project, types, genres, onClose, onSaved }: {
  project: Project | null; types: Option[]; genres: Option[]; onClose: () => void; onSaved: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (field: string) => String(form.get(field) ?? '').trim()
    const number = (field: string) => text(field) === '' ? null : Number(text(field))
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('save_my_artist', {
      artist: project?.id ?? null, project: text('project'), type: Number(text('type')), genre: Number(text('genre')),
      contact: text('contact'), contact_email: text('email'), members: number('members'), place: text('place'),
          })
    if (failure) { setError(`No se pudo guardar: ${failure.message}`); setBusy(false); return }
    onSaved()
  }

  return <Modal title={project ? 'Editar proyecto' : 'Nuevo proyecto'} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void submit(event)}>
      <div {...stylex.props(v.formBody)}>
        {project?.logo_file_id && <div {...stylex.props(v.field, v.fullRow)}>Logo
          <img {...stylex.props(v.logo)} src={logoUrl(project.logo_file_id)} alt="Logo del proyecto" referrerPolicy="no-referrer" /></div>}
        <label {...stylex.props(a.field, a.full)}>Nombre del proyecto *
          <input name="project" autoFocus required maxLength={120} defaultValue={project?.project_name ?? ''} /></label>
        <label {...stylex.props(a.field)}>Tipo *
          <select {...stylex.props(a.select)} name="type" required defaultValue={project?.type_id ?? ''}>
            <option value="" disabled>Selecciona un tipo</option>{types.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label {...stylex.props(a.field)}>Género musical *
          <select {...stylex.props(a.select)} name="genre" required defaultValue={project?.genre_id ?? ''}>
            <option value="" disabled>Selecciona un género</option>{genres.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label {...stylex.props(a.field)}>Nombre de contacto
          <input name="contact" maxLength={120} defaultValue={project?.contact_name ?? ''} /></label>
        <label {...stylex.props(a.field)}>Email
          <input name="email" type="email" maxLength={254} defaultValue={project?.email ?? ''} /></label>
        <label {...stylex.props(a.field)}>Cantidad de integrantes
          <input name="members" type="number" min={1} max={10000} step={1} defaultValue={project?.member_count ?? ''} /></label>
        <label {...stylex.props(a.field)}>Ubicación
          <input name="place" maxLength={200} defaultValue={project?.location ?? ''} /></label>
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar proyecto'}</button>
      </div>
    </form>
  </Modal>
}
