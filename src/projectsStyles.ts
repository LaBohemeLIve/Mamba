import * as stylex from '@stylexjs/stylex'

export const projectStyles = stylex.create({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 },
  card: {
    display: 'flex', minWidth: 0, flexDirection: 'column', gap: 12, padding: 16, color: 'var(--fg)',
    backgroundColor: 'var(--surface)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', borderRadius: 14,
  },
  archived: { opacity: 0.65 },
  top: { display: 'flex', alignItems: 'center', gap: 12 },
  avatar: {
    display: 'flex', width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    color: 'var(--primary-fg)', backgroundColor: 'var(--primary-bg)', borderRadius: 12, fontSize: 20, fontWeight: 700,
  },
  logo: { width: '100%', height: '100%', objectFit: 'cover' },
  title: { minWidth: 0, flex: 1 },
  name: { margin: 0, fontSize: 17, fontWeight: 600, overflowWrap: 'anywhere' },
  sub: { margin: '2px 0 0', color: 'var(--muted)', fontSize: 13 },
  facts: { display: 'grid', gap: 6, margin: 0, fontSize: 14 },
  fact: { display: 'flex', gap: 8, overflowWrap: 'anywhere' },
  value: { margin: 0 },
  factLabel: { flexShrink: 0, color: 'var(--muted)' },
  badge: {
    alignSelf: 'flex-start', padding: '2px 10px', color: 'var(--muted)', borderWidth: 1, borderStyle: 'solid',
    borderColor: 'var(--border)', borderRadius: 999, fontSize: 12, fontWeight: 600,
  },
})
