import * as stylex from '@stylexjs/stylex'

export const tabStyles = stylex.create({
  tabs: { display: 'inline-flex', gap: 4, padding: 4, marginBottom: 16, maxWidth: '100%', overflowX: 'auto', borderRadius: 12, backgroundColor: 'var(--selection)' },
  tab: {
    padding: '7px 18px', borderWidth: 0, borderStyle: 'none', borderRadius: 9, font: 'inherit', fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer',
    color: 'var(--muted)', backgroundColor: { default: 'transparent', ':hover': 'var(--secondary-hover)' }, boxShadow: 'none',
    transition: 'background-color 150ms, color 150ms, box-shadow 150ms',
  },
  tabActive: { color: 'var(--fg)', fontWeight: 600, backgroundColor: { default: 'var(--subtle)', ':hover': 'var(--subtle)' }, boxShadow: '0 1px 3px rgba(0,0,0,.18)' },
})
