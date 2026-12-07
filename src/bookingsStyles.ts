import * as stylex from '@stylexjs/stylex'

export const bookingStyles = stylex.create({
  filters: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  roomSelect: { width: 'auto', minWidth: 160 },
  timeGrid: { display: 'grid', gridTemplateColumns: '56px repeat(var(--days), minmax(0, 1fr))', minWidth: 'var(--min-width)', backgroundColor: 'var(--surface)' },
  headCell: { padding: '8px 6px', color: 'var(--muted)', backgroundColor: 'var(--subtle)', borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: 'var(--border)', fontSize: 12, fontWeight: 600, textAlign: 'center', textTransform: 'capitalize' },
  headButton: { color: 'inherit', backgroundColor: 'transparent', borderWidth: 0, fontSize: 'inherit', fontWeight: 'inherit', textTransform: 'capitalize', cursor: 'pointer' },
  headToday: { color: 'var(--fg)', fontWeight: 800 },
  hours: { position: 'relative', borderRightWidth: 1, borderRightStyle: 'solid', borderRightColor: 'var(--border)' },
  hourLabel: { position: 'absolute', right: 6, transform: 'translateY(-50%)', color: 'var(--muted)', fontSize: 11 },
  column: { position: 'relative', borderLeftWidth: 1, borderLeftStyle: 'solid', borderLeftColor: 'var(--border)', cursor: 'pointer', backgroundImage: 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)', backgroundSize: '100% var(--hour-height)' },
  block: { position: 'absolute', boxSizing: 'border-box', overflow: 'hidden', padding: '4px 6px', color: '#111827', borderRadius: 6, borderWidth: 1, borderStyle: 'solid', borderColor: 'rgba(0,0,0,0.18)', fontSize: 12, lineHeight: 1.3, cursor: 'pointer', textAlign: 'left' },
  blockTitle: { fontWeight: 700, overflowWrap: 'anywhere', paddingRight: 24 },
  blockMeta: { opacity: 0.8, fontSize: 11 },
  blockMenu: { position: 'absolute', top: 2, right: 2 },
  monthChip: { display: 'flex', alignItems: 'center', gap: 4, width: '100%', padding: '3px 6px', color: '#111827', borderWidth: 0, borderRadius: 5, fontSize: 11, textAlign: 'left', cursor: 'pointer' },
  chipText: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  monthDay: { minWidth: 0, minHeight: 112, padding: 8, backgroundColor: 'var(--subtle)' },
  monthList: { display: 'grid', gap: 3, marginTop: 6 },
  twoCols: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  results: { maxHeight: 140, overflowY: 'auto' },
})
