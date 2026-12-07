import * as stylex from '@stylexjs/stylex'

export const artistStyles = stylex.create({
  filters: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, marginBottom: 16 },
  filterLabel: { display: 'grid', gap: 5, flex: '1 1 180px', maxWidth: 300, color: 'var(--muted)', fontSize: 12, fontWeight: 600 },
  pageSizeLabel: { display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' },
  tableWrap: { position: 'relative', overflowX: 'auto' },
  table: { width: '100%', minWidth: 850, borderCollapse: 'collapse', fontSize: 14 },
  field: { display: 'block', fontSize: 13, fontWeight: 600 },
  select: { marginTop: 6 },
  textarea: {
    display: 'block', width: '100%', minHeight: 88, marginTop: 6, padding: '8px 12px',
    color: 'var(--fg)', backgroundColor: 'var(--input-bg)',
    borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--input-border)', borderRadius: 10,
    font: 'inherit', fontWeight: 400, resize: 'vertical',
  },
  full: { gridColumn: '1 / -1' },
  stars: { color: '#b7791f', whiteSpace: 'nowrap', fontSize: 16 },
  starGroup: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  starOption: {
    display: 'flex', alignItems: 'center', gap: 4, padding: '5px 8px', borderWidth: 1,
    borderStyle: 'solid', borderColor: 'var(--border)', borderRadius: 8, fontWeight: 400,
  },
  radio: { width: 'auto', minHeight: 0, margin: 0 },
  hint: { margin: '6px 0 0', color: 'var(--muted)', fontSize: 12, fontWeight: 400 },
})
