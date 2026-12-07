import * as stylex from '@stylexjs/stylex'

export const contactStyles = stylex.create({
  actionBar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', borderBottom: '1px solid var(--border, #d1d5db)' },
  selectionInfo: { fontSize: 13, opacity: 0.8 },
  iconGroup: { display: 'flex', alignItems: 'center', gap: 6 },
  iconButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, minWidth: 36, height: 36, minHeight: 36, padding: 0 },
  buttonIcon: { width: 20, height: 20 },
  tabs: { display: 'flex', gap: 4, borderBottom: '1px solid var(--border, #d1d5db)', marginBottom: 16, overflowX: 'auto' },
  tab: { padding: '8px 16px', border: 0, borderBottom: '2px solid transparent', background: 'transparent', color: 'inherit', cursor: 'pointer', font: 'inherit', whiteSpace: 'nowrap' },
  tabActive: { borderBottomColor: 'var(--accent, #2563eb)', fontWeight: 700 },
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
