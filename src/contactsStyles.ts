import * as stylex from '@stylexjs/stylex'

export const contactStyles = stylex.create({
  actionBar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', borderBottom: '1px solid var(--border, #d1d5db)' },
  selectionInfo: { fontSize: 13, opacity: 0.8 },
  iconGroup: { display: 'flex', alignItems: 'center', gap: 6 },
  iconButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, minWidth: 36, height: 36, minHeight: 36, padding: 0 },
  buttonIcon: { width: 20, height: 20 },
  tabs: { display: 'inline-flex', gap: 4, padding: 4, marginBottom: 16, maxWidth: '100%', overflowX: 'auto', borderRadius: 12, backgroundColor: 'var(--selection)' },
  tab: {
    padding: '7px 18px', border: 0, borderRadius: 9, font: 'inherit', fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer',
    color: 'var(--muted)', backgroundColor: { default: 'transparent', ':hover': 'var(--secondary-hover)' }, boxShadow: 'none',
    transition: 'background-color 150ms, color 150ms, box-shadow 150ms',
  },
  tabActive: { color: 'var(--fg)', fontWeight: 600, backgroundColor: { default: 'var(--subtle)', ':hover': 'var(--subtle)' }, boxShadow: '0 1px 3px rgba(0,0,0,.18)' },
  checkbox: { width: 18, minHeight: 18, height: 18, margin: 0, padding: 0, cursor: 'pointer' },
  phone: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  whatsapp: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
    color: '#168b49', borderRadius: 6, backgroundColor: { default: 'transparent', ':hover': 'var(--selection)' },
  },
  whatsappIcon: { width: 20, height: 20 },
})

export const labelStyles = stylex.create({
  chips: { display: 'flex', flexWrap: 'wrap', gap: 4 },
  chip: { display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, lineHeight: 1.5, whiteSpace: 'nowrap' },
  list: { display: 'grid', gap: 8, maxHeight: '50vh', overflowY: 'auto', margin: '12px 0' },
  row: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  nameInput: { flex: '1 1 160px', minWidth: 0 },
  color: { width: 40, height: 32, padding: 0, cursor: 'pointer' },
  count: { minWidth: 70, fontSize: 13, opacity: 0.75 },
  group: { display: 'flex', flexWrap: 'wrap', gap: 8, margin: '8px 0 16px', padding: 0, border: 0 },
  option: { display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' },
})
