import * as stylex from '@stylexjs/stylex'

export const venueStyles = stylex.create({
  toolbar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
  search: { width: { default: 320, '@media (max-width: 640px)': '100%' }, maxWidth: '100%' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: {
    padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)',
    backgroundColor: 'var(--surface)', borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: 'var(--border)',
  },
  sortButton: {
    display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0, color: 'inherit', backgroundColor: 'transparent',
    borderWidth: 0, font: 'inherit', cursor: 'pointer',
  },
  td: {
    padding: '10px 16px', verticalAlign: 'middle',
    borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: 'var(--border)',
  },
  hideOnMobile: { display: { default: 'table-cell', '@media (max-width: 640px)': 'none' } },
  logoCell: { width: 64 },
  logo: {
    width: 40, height: 40, objectFit: 'contain', borderRadius: 8, backgroundColor: 'var(--selection)',
    borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)',
  },
  logoPlaceholder: {
    display: 'inline-flex', width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8,
    color: 'var(--muted)', backgroundColor: 'var(--selection)', fontSize: 12, fontWeight: 600,
  },
  name: { fontWeight: 600 },
  muted: { color: 'var(--muted)' },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 8 },
  danger: { color: 'var(--error-fg)' },
  confirmBody: { padding: 16, fontSize: 14, lineHeight: 1.5 },
  pagination: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 16px', fontSize: 13, color: 'var(--muted)' },
  paginationButtons: { display: 'flex', alignItems: 'center', gap: 8 },
  formBody: { display: 'grid', gap: 16, padding: 16, gridTemplateColumns: { default: '1fr 1fr', '@media (max-width: 640px)': '1fr' } },
  fullRow: { gridColumn: '1 / -1' },
  field: { display: 'block', fontSize: 14, fontWeight: 600 },
  logoField: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  formActions: { display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '0 16px 16px' },
  hint: { display: 'block', marginTop: 4, color: 'var(--muted)', fontSize: 12, fontWeight: 400 },
})
