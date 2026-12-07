import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { rehearsalStyles as r } from './rehearsalStyles'
import { Modal } from './Modal'
import { ActionMenu } from './EventActions'
import { supabase } from './lib/supabase'
import { formatPrice, isPromotion, type Promotion } from './rehearsal'

export function PromotionsTab() {
  const [items, setItems] = useState<Promotion[]>([])
  const [editing, setEditing] = useState<Promotion | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Promotion | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void supabase.from('rehearsal_promotions').select('id, name, monthly_hours, price').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar las promociones: ${failure.message}`)
      else if (!data || !data.every(isPromotion)) setError('El servidor devolvió datos de promociones inválidos.')
      else { setItems(data); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  const refresh = () => setReload((value) => value + 1)

  async function remove() {
    if (!deleting) return
    setBusy(true); setActionError('')
    const { data, error: failure } = await supabase.from('rehearsal_promotions').delete().eq('id', deleting.id).select('id')
    if (failure || !data) { setActionError(failure?.message ?? 'No se pudo eliminar la promoción.'); setBusy(false); return }
    setNotice(data.length ? 'Promoción eliminada.' : 'La promoción ya no existe.')
    setDeleting(null); setBusy(false); refresh()
  }

  return <>
    {editing && <PromotionForm promotion={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); setNotice('Promoción guardada.'); refresh() }} />}
    {deleting && <Modal title="Eliminar promoción" busy={busy} onClose={() => setDeleting(null)}>
      <div {...stylex.props(v.confirmBody)}>Se eliminará definitivamente la promoción <strong>{deleting.name}</strong>. Esta acción no se puede deshacer.</div>
      {actionError && <div {...stylex.props(styles.modalError)} role="alert">{actionError}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>Eliminar</button>
      </div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <span {...stylex.props(r.summary)}>{items.length} {items.length === 1 ? 'promoción' : 'promociones'}</span>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => { setNotice(''); setEditing('new') }}>Nueva promoción</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error} <button type="button" {...stylex.props(styles.button, styles.secondary)} onClick={refresh}>Reintentar</button></div>}
    {!deleting && actionError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{actionError}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Nombre', 'Horas mensuales', 'Importe'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}
          <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>
          <td {...stylex.props(v.td, v.name)}>{item.name}</td>
          <td {...stylex.props(v.td)}>{item.monthly_hours} {item.monthly_hours === 1 ? 'hora' : 'horas'}</td>
          <td {...stylex.props(v.td)}>{formatPrice(item.price)}</td>
          <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
            <ActionMenu label={`Opciones de ${item.name}`} actions={[
              { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
              { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true, separator: true },
            ]} onSelect={(action) => {
              setNotice(''); setActionError('')
              if (action === 'edit') setEditing(item)
              else setDeleting(item)
            }} />
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !items.length && <div {...stylex.props(styles.emptyState)}>Aún no hay promociones.</div>}
    </section>
  </>
}

function PromotionForm({ promotion, onClose, onSaved }: { promotion: Promotion | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(promotion?.name ?? '')
  const [hours, setHours] = useState(String(promotion?.monthly_hours ?? ''))
  const [price, setPrice] = useState(String(promotion?.price ?? ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const monthly = Number(hours)
    const amount = Number(price)
    if (!name.trim() || name.trim().length > 80) { setError('Indica un nombre de hasta 80 caracteres.'); return }
    if (!hours.trim() || !Number.isFinite(monthly) || monthly <= 0 || monthly > 744) { setError('Las horas mensuales deben ser un número entre 0,01 y 744.'); return }
    if (!price.trim() || !Number.isFinite(amount) || amount < 0 || amount > 9999999999) { setError('El importe debe ser un número mayor o igual a 0.'); return }
    setBusy(true); setError('')
    const values = { name: name.trim(), monthly_hours: Math.round(monthly * 100) / 100, price: Math.round(amount * 100) / 100 }
    const { error: failure } = promotion
      ? await supabase.from('rehearsal_promotions').update(values).eq('id', promotion.id)
      : await supabase.from('rehearsal_promotions').insert(values)
    if (failure) {
      setError(failure.code === '23505' ? 'Ya existe una promoción con ese nombre.' : failure.message)
      setBusy(false)
      return
    }
    onSaved()
  }

  return <Modal title={promotion ? 'Editar promoción' : 'Nueva promoción'} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Nombre<input autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Horas mensuales
        <input type="number" min={0.01} max={744} step="any" inputMode="decimal" value={hours} onChange={(event) => setHours(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Importe (ARS)
        <input type="number" min={0} step="0.01" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
    </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar promoción'}</button>
      </div>
    </form>
  </Modal>
}
