import { useEffect, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { contactStyles as c, labelStyles as l } from './contactsStyles'
import { labelColor, parseLabelNames, readableTextColor, type LabelInfo } from './contactLabels'

export function LabelChip({ name, color }: { name: string; color?: string | null }) {
  const background = labelColor(name, color)
  return <span {...stylex.props(l.chip)} style={{ backgroundColor: background, color: readableTextColor(background) }}>{name}</span>
}

export function LabelChips({ names, info }: { names: string[]; info: Map<string, LabelInfo> }) {
  if (!names.length) return <>—</>
  return <div {...stylex.props(l.chips)}>{names.map((name) => <LabelChip key={name} name={name} color={info.get(name)?.color} />)}</div>
}

export function BulkLabelModal({ ids, labels, onClose, onDone }: {
  ids: string[]
  labels: LabelInfo[]
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [add, setAdd] = useState<Set<string>>(() => new Set())
  const [remove, setRemove] = useState<Set<string>>(() => new Set())
  const [created, setCreated] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const newNames = parseLabelNames(created)
  const toggle = (set: Set<string>, setter: (value: Set<string>) => void, name: string) => {
    const next = new Set(set)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setter(next)
  }

  async function apply() {
    const additions = [...new Set([...add, ...newNames])]
    if (!additions.length && !remove.size) { setError('Elige al menos una etiqueta para agregar o quitar.'); return }
    if (additions.some((name) => remove.has(name))) { setError('Una etiqueta no puede agregarse y quitarse a la vez.'); return }
    if (additions.some((name) => name.length > 50)) { setError('Cada etiqueta puede tener hasta 50 caracteres.'); return }
    setBusy(true); setError('')
    const { data, error: failure } = await supabase.rpc('bulk_contact_labels', { contact_ids: ids, add_labels: additions, remove_labels: [...remove] })
    if (failure) { setError(failure.message); setBusy(false); return }
    onDone(`Etiquetas actualizadas en ${data} ${data === 1 ? 'contacto' : 'contactos'}.`)
  }

  return <Modal title={`Etiquetar ${ids.length} ${ids.length === 1 ? 'contacto' : 'contactos'}`} busy={busy} onClose={onClose}>
    <div>Agregar etiquetas</div>
    <fieldset {...stylex.props(l.group)}>{labels.map((item) => <label {...stylex.props(l.option)} key={item.name}>
      <input {...stylex.props(c.checkbox)} type="checkbox" checked={add.has(item.name)} disabled={busy || remove.has(item.name)} onChange={() => toggle(add, setAdd, item.name)} />
      <LabelChip name={item.name} color={item.color} /></label>)}</fieldset>
    <label {...stylex.props(v.field)}>Etiquetas nuevas (separadas por coma)
      <input value={created} maxLength={500} disabled={busy} onChange={(event) => setCreated(event.target.value)} /></label>
    <div>Quitar etiquetas</div>
    <fieldset {...stylex.props(l.group)}>{labels.map((item) => <label {...stylex.props(l.option)} key={item.name}>
      <input {...stylex.props(c.checkbox)} type="checkbox" checked={remove.has(item.name)} disabled={busy || add.has(item.name) || newNames.includes(item.name)} onChange={() => toggle(remove, setRemove, item.name)} />
      <LabelChip name={item.name} color={item.color} /></label>)}</fieldset>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
    <div {...stylex.props(styles.modalActions)}>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void apply()}>Aplicar</button>
    </div>
  </Modal>
}

function LabelRow({ item, busy, setBusy, onChanged, onError }: {
  item: LabelInfo | null
  busy: boolean
  setBusy: (value: boolean) => void
  onChanged: () => void
  onError: (message: string) => void
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [color, setColor] = useState(labelColor(item?.name ?? '', item?.color))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const dirty = !item || name.trim() !== item.name || color !== labelColor(item.name, item.color)

  async function run(operation: PromiseLike<{ error: { message: string } | null }>, reset = false) {
    setBusy(true); onError('')
    const { error } = await operation
    setBusy(false)
    if (error) { onError(error.message); return }
    if (reset) { setName(''); setColor(labelColor('')) }
    onChanged()
  }

  return <div {...stylex.props(l.row)}>
    <input {...stylex.props(l.color)} type="color" aria-label={`Color de ${item?.name ?? 'la nueva etiqueta'}`} value={color} disabled={busy} onChange={(event) => setColor(event.target.value)} />
    <input {...stylex.props(l.nameInput)} aria-label={item ? `Nombre de ${item.name}` : 'Nombre de la nueva etiqueta'} placeholder={item ? undefined : 'Nueva etiqueta'}
      maxLength={50} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
    {item && <span {...stylex.props(l.count)}>{item.count} {item.count === 1 ? 'contacto' : 'contactos'}</span>}
    <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy || !name.trim() || !dirty}
      onClick={() => void run(supabase.rpc('save_contact_label', { label_name: name.trim(), label_color: color, previous_name: item?.name ?? null }), !item)}>
      {item ? 'Guardar' : 'Crear'}</button>
    {item && (confirmDelete
      ? <><button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" disabled={busy}
          onClick={() => void run(supabase.rpc('delete_contact_label', { label_name: item.name }))}>Confirmar</button>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancelar</button></>
      : <button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>Eliminar</button>)}
  </div>
}

export function LabelsTab() {
  const [labels, setLabels] = useState<LabelInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void supabase.rpc('contact_label_stats').then(({ data, error: failure }) => {
      if (!active) return
      if (failure || !Array.isArray(data)) setError(`No se pudieron cargar las etiquetas: ${failure?.message ?? 'respuesta inválida'}`)
      else { setLabels(data); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  return <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
    <p {...stylex.props(v.hint)}>Renombrar una etiqueta la actualiza en todos los contactos; si el nombre ya existe, ambas se fusionan. Eliminar una etiqueta la quita de todos los contactos.</p>
    <LabelRow key={`new-${labels.length}`} item={null} busy={busy || loading} setBusy={setBusy} onChanged={() => setReload((value) => value + 1)} onError={setError} />
    <div {...stylex.props(l.list)}>{labels.map((item) => <LabelRow key={`${item.name}-${item.color}`} item={item} busy={busy || loading} setBusy={setBusy} onChanged={() => setReload((value) => value + 1)} onError={setError} />)}
      {!loading && !labels.length && <div>No hay etiquetas.</div>}</div>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
  </section>
}
