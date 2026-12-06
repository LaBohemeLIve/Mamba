import * as stylex from '@stylexjs/stylex'

export const contactStyles = stylex.create({
  checkbox: { width: 18, minHeight: 18, height: 18, margin: 0, padding: 0, cursor: 'pointer' },
  phone: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  whatsapp: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
    color: '#168b49', borderRadius: 6, backgroundColor: { default: 'transparent', ':hover': 'var(--selection)' },
  },
  whatsappIcon: { width: 20, height: 20 },
})
