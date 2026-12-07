import * as stylex from '@stylexjs/stylex'

export const rehearsalStyles = stylex.create({
  badge: { display: 'inline-block', marginRight: 6, padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, backgroundColor: 'var(--selection)', color: 'var(--fg)' },
  inactive: { opacity: 0.55 },
  check: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  checkbox: { width: 18, minHeight: 18, height: 18, margin: 0, padding: 0, cursor: 'pointer' },
  timeInput: { width: 130 },
  summary: { fontSize: 13, color: 'var(--muted)' },
  panel: { padding: 16 },
})
