import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { slotsStyles as s } from './slotsStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { addDays, formatTime, inferSlot, type AgendaEvent } from './agenda'

export type EventAction = 'move' | 'duplicate' | 'add_slot' | 'rename' | 'clear_event' | 'clear_slots' | 'delete'

const actionLabels: Record<EventAction, string> = {
  move: 'Mover de fecha',
  duplicate: 'Duplicar',
  add_slot: 'Agregar slot',
  rename: 'Renombrar evento',
  clear_event: 'Vaciar evento',
  clear_slots: 'Vaciar slots',
  delete: 'Eliminar evento',
}

const actionIcons: Record<EventAction, string> = {
  move: 'M8 3v4m8-4v4M4 9h16M5 5h14v16H5zM9 15h6m-2-2 2 2-2 2',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  add_slot: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9ZM12 7v5l3 2M18 3v4m-2-2h4',
  rename: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4',
  clear_event: 'M4 4h16v16H4zM8 12h8',
  clear_slots: 'M4 5h16M4 10h16M4 15h10m3-2 4 4m0-4-4 4',
  delete: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5',
}

export function EventMenu({ event, onSelect }: { event: AgendaEvent; onSelect: (action: EventAction) => void }) {
  const actions: EventAction[] = ['move', 'duplicate', 'add_slot', 'rename', 'clear_event', 'clear_slots', 'delete']
  return <ActionMenu label={`Opciones de ${event.name}`} actions={actions.map((action) => ({
    value: action, label: actionLabels[action], icon: actionIcons[action], danger: action === 'delete', separator: action === 'clear_event',
  }))} onSelect={onSelect} />
}

export function ActionMenu<T extends string>({ label, actions, onSelect, occupied = false }: {
  label: string
  actions: { value: T; label: string; icon: string; danger?: boolean; separator?: boolean; disabled?: boolean }[]
  onSelect: (action: T) => void
  occupied?: boolean
}) {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const isOpen = position !== null

  useEffect(() => {
    if (!isOpen) return
    const frame = requestAnimationFrame(() => menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus())
    function dismiss(event: MouseEvent) {
      if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setPosition(null)
    }
    function scroll(event: Event) {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return
      const rect = trigger.current?.getBoundingClientRect()
      if (!rect) return
      setPosition({
        left: Math.max(8, Math.min(rect.right - 210, window.innerWidth - 218)),
        top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 360)),
      })
    }
    document.addEventListener('mousedown', dismiss)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', scroll)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', dismiss)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', scroll)
    }
  }, [isOpen])

  function toggle() {
    if (position) return setPosition(null)
    const rect = trigger.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({
      left: Math.max(8, Math.min(rect.right - 210, window.innerWidth - 218)),
      top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 360)),
    })
  }

  function keyboard(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setPosition(null)
      trigger.current?.focus()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const current = items.findIndex((item) => item === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return (
    <>
      <button {...stylex.props(s.menuTrigger, occupied && s.occupiedMenuTrigger)} ref={trigger} type="button" aria-label={label}
        aria-haspopup="menu" aria-expanded={Boolean(position)} aria-controls={position ? menuId : undefined} onClick={toggle}>⋮</button>
      {position && createPortal(
        <div {...stylex.props(s.eventMenu)} ref={menu} id={menuId} role="menu" aria-label={label}
          style={{ left: position.left, top: position.top }} onKeyDown={keyboard}>
          {actions.map((action) => (
            <div key={action.value}>
              {action.separator && <div {...stylex.props(s.menuSeparator)} role="separator" />}
              <button {...stylex.props(s.menuItem, action.danger && s.menuDanger)} type="button" role="menuitem" disabled={action.disabled}
                onClick={() => { setPosition(null); trigger.current?.focus(); onSelect(action.value) }}>
                <svg {...stylex.props(styles.navIcon)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={action.icon} /></svg>
                {action.label}
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

export function EventActionModal({ event, action, onClose, onDone }: {
  event: AgendaEvent
  action: EventAction
  onClose: () => void
  onDone: (date?: string) => void
}) {
  const [date, setDate] = useState(() => addDays(event.start_date, 1))
  const [name, setName] = useState(event.name)
  const [start, setStart] = useState(formatTime(event.start_minute).slice(0, 5))
  const [end, setEnd] = useState(formatTime(event.end_minute).slice(0, 5))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    if ((action === 'move' || action === 'duplicate') && (!date || date === event.start_date)) {
      setError('Selecciona una fecha diferente.')
      return
    }
    if (action === 'rename' && !name.trim()) {
      setError('Escribe un nombre para el evento.')
      return
    }
    const slot = inferSlot(start, end, event.start_minute)
    if (action === 'add_slot' && (!Number.isFinite(slot.start) || !Number.isFinite(slot.end) ||
      slot.start < event.start_minute || slot.end > event.end_minute || slot.end <= slot.start)) {
      setError('El slot debe tener horarios diferentes y estar dentro del evento.')
      return
    }
    setBusy(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('agenda_event_action', {
      p_event_id: event.id, p_action: action,
      p_date: action === 'move' || action === 'duplicate' ? date : null,
      p_name: action === 'rename' ? name.trim() : null,
      p_start_minute: action === 'add_slot' ? slot.start : null,
      p_end_minute: action === 'add_slot' ? slot.end : null,
    })
    if (rpcError) {
      setError(`No se pudo completar la operación: ${rpcError.message}`)
      setBusy(false)
      return
    }
    onDone(action === 'move' || action === 'duplicate' ? date : undefined)
  }

  const descriptions: Partial<Record<EventAction, string>> = {
    move: 'El evento y sus slots, incluidos los shows asignados, se moverán a la nueva fecha.',
    duplicate: 'Se copiarán el evento y todos sus slots, sin los shows asignados.',
    add_slot: `El slot debe estar dentro de ${formatTime(event.start_minute)} – ${formatTime(event.end_minute)} y no superponerse con otros.`,
    rename: 'El nuevo nombre se aplicará a este evento.',
    clear_event: 'Se quitarán los shows asignados; los slots y horarios se conservarán.',
    clear_slots: 'Se eliminarán todos los slots y sus asignaciones de shows. El evento se conservará.',
    delete: 'Se eliminarán el evento, todos sus slots y sus asignaciones de shows. Esta acción no se puede deshacer.',
  }

  return (
    <Modal title={actionLabels[action]} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <div {...stylex.props(s.actionBody)}>
          <p {...stylex.props(s.actionDescription)}><strong>{event.name}</strong> · {event.venues.name}</p>
          <p {...stylex.props(s.actionDescription)}>{descriptions[action]}</p>
          {(action === 'move' || action === 'duplicate') && (
            <label {...stylex.props(s.field)}>Nueva fecha
              <input autoFocus type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          )}
          {action === 'rename' && (
            <label {...stylex.props(s.field)}>Nombre del evento
              <input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {action === 'add_slot' && (
            <div {...stylex.props(s.slotRow)}>
              <label {...stylex.props(s.field)}>Inicio del slot
                <input autoFocus type="time" required value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
              <label {...stylex.props(s.field)}>Fin del slot
                <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />
              </label>
            </div>
          )}
        </div>
        {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
        <div {...stylex.props(styles.modalActions)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>
            {busy ? 'Procesando…' : actionLabels[action]}
          </button>
        </div>
      </form>
    </Modal>
  )
}
