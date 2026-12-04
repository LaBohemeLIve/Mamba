import { useEffect, useId, useRef, type ReactNode } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'

export function Modal({ title, children, onClose, busy = false }: {
  title: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])

  return (
    <dialog {...stylex.props(styles.modal)} ref={ref} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!busy) onClose()
        }
      }}>
      <div {...stylex.props(styles.modalHeader)}>
        <h2 {...stylex.props(styles.modalTitle)} id={titleId}>{title}</h2>
        <button {...stylex.props(styles.modalClose)} type="button" onClick={onClose} disabled={busy} aria-label="Cerrar">×</button>
      </div>
      {children}
    </dialog>
  )
}
