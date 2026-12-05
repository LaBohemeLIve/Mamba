import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { formatTime, type AgendaEvent, type AgendaSlot } from './agenda'
import { SlotMenu } from './SlotActions'
import { slotsStyles as s } from './slotsStyles'

type SlotAction = 'add' | 'edit' | 'clear' | 'delete'

export function SortableSlots({ event, busy, onReorder, onAction }: {
  event: AgendaEvent
  busy: boolean
  onReorder: (event: AgendaEvent, sourceId: string, targetId: string) => void
  onAction: (slot: AgendaSlot, action: SlotAction) => void
}) {
  const slots = [...event.agenda_slots].sort((a, b) => a.start_minute - b.start_minute)
  const pointer = useRef<{ id: number; source: string; x: number; y: number; dragging: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [drag, setDrag] = useState<{ source: string; target: string | null } | null>(null)
  const [controls, setControls] = useState<string | null>(null)

  function move(source: string, offset: number) {
    const index = slots.findIndex((slot) => slot.id === source)
    const target = slots[index + offset]
    if (!busy && index >= 0 && target) onReorder(event, source, target.id)
  }

  function keyDown(key: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (key.key === 'ArrowUp' || key.key === 'ArrowDown') {
      key.preventDefault()
      move(id, key.key === 'ArrowUp' ? -1 : 1)
    }
    if (key.key === 'Escape') setControls(null)
  }

  function pointerDown(input: PointerEvent<HTMLButtonElement>, id: string) {
    if (busy || slots.length < 2 || !input.isPrimary || input.button !== 0) return
    pointer.current = { id: input.pointerId, source: id, x: input.clientX, y: input.clientY, dragging: false }
    input.currentTarget.setPointerCapture(input.pointerId)
  }

  function pointerMove(input: PointerEvent<HTMLButtonElement>) {
    const current = pointer.current
    if (!current || current.id !== input.pointerId) return
    if (!current.dragging && Math.hypot(input.clientX - current.x, input.clientY - current.y) < 6) return
    current.dragging = true
    const target = document.elementFromPoint(input.clientX, input.clientY)?.closest<HTMLElement>('[data-slot-id]')
    setDrag({ source: current.source, target: target?.dataset.eventId === event.id ? target.dataset.slotId ?? null : null })
  }

  function pointerEnd(input: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const current = pointer.current
    if (!current || current.id !== input.pointerId) return
    pointer.current = null
    setDrag(null)
    if (!current.dragging) return
    suppressClick.current = true
    window.setTimeout(() => { suppressClick.current = false }, 0)
    if (cancelled) return
    const target = document.elementFromPoint(input.clientX, input.clientY)?.closest<HTMLElement>('[data-slot-id]')
    if (target?.dataset.eventId === event.id && target.dataset.slotId && target.dataset.slotId !== current.source) {
      onReorder(event, current.source, target.dataset.slotId)
    }
  }

  return <span {...stylex.props(s.slotList)}>
    {slots.map((slot, index) => {
      const label = `${slot.show_name ?? 'Disponible'}, ${formatTime(slot.start_minute)} – ${formatTime(slot.end_minute)}`
      return <span {...stylex.props(s.slot, Boolean(slot.show_name) && s.occupied, drag?.source === slot.id && s.dragSource, drag?.target === slot.id && drag.source !== slot.id && s.dragTarget)}
        key={slot.id} data-slot-id={slot.id} data-event-id={event.id}>
        <button {...stylex.props(s.dragHandle)} type="button" disabled={busy || slots.length < 2}
          aria-label={`Reordenar slot ${label} de ${event.name}`}
          aria-expanded={controls === slot.id}
          title="Arrastra para reordenar; también puedes usar las flechas del teclado o los botones"
          onPointerDown={(input) => pointerDown(input, slot.id)} onPointerMove={pointerMove}
          onPointerUp={(input) => pointerEnd(input, false)} onPointerCancel={(input) => pointerEnd(input, true)}
          onKeyDown={(input) => keyDown(input, slot.id)}
          onClick={() => { if (!suppressClick.current) setControls(controls === slot.id ? null : slot.id) }}>
          <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="4" r="1.5" /><circle cx="11" cy="4" r="1.5" />
            <circle cx="5" cy="10" r="1.5" /><circle cx="11" cy="10" r="1.5" />
            <circle cx="5" cy="16" r="1.5" /><circle cx="11" cy="16" r="1.5" />
          </svg>
        </button>
        <span {...stylex.props(s.slotName)}>{slot.show_name ?? 'Disponible'}</span>
        <span {...stylex.props(s.slotTime)}>{formatTime(slot.start_minute)} – {formatTime(slot.end_minute)}</span>
        <span {...stylex.props(s.slotMenu)}><SlotMenu slot={slot} onSelect={(action) => onAction(slot, action)} /></span>
        {controls === slot.id && <span {...stylex.props(s.reorderControls)}>
          <button {...stylex.props(s.moveButton)} type="button" disabled={busy || index === 0} aria-label={`Subir ${label}`} onClick={() => move(slot.id, -1)}>↑ Subir</button>
          <button {...stylex.props(s.moveButton)} type="button" disabled={busy || index === slots.length - 1} aria-label={`Bajar ${label}`} onClick={() => move(slot.id, 1)}>↓ Bajar</button>
        </span>}
      </span>
    })}
    {!slots.length && <span {...stylex.props(s.noSlots)}>Sin slots definidos</span>}
  </span>
}
