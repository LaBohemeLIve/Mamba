import * as stylex from '@stylexjs/stylex'

export const agreementStyles = stylex.create({
  switchRow: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, fontWeight: 400 },
  switch: {
    display: 'inline-flex', alignItems: 'center', width: 42, height: 24, padding: 2,
    borderWidth: 0, borderRadius: 12, backgroundColor: 'var(--muted)',
  },
  switchOn: { backgroundColor: 'var(--primary-bg)' },
  knob: { width: 20, height: 20, borderRadius: '50%', backgroundColor: 'var(--subtle)', transition: 'transform 0.15s ease' },
  knobOn: { transform: 'translateX(18px)' },
})
