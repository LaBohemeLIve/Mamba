import * as stylex from '@stylexjs/stylex'
import { artistStyles as a } from './artistsStyles'
import { agreementStyles as g } from './agreementsStyles'
import { agreementTypes, type AgreementDraft } from './agreement'
export function AgreementFields({ value, onChange, autoFocus = false, nameLabel = 'Nombre del acuerdo' }: {
  value: AgreementDraft; onChange: (value: AgreementDraft) => void; autoFocus?: boolean; nameLabel?: string
}) {
  const set = (change: Partial<AgreementDraft>) => onChange({ ...value, ...change })
  return <>
    <label {...stylex.props(a.field, a.full)}>{nameLabel} *
      <input autoFocus={autoFocus} required maxLength={120} value={value.name} onChange={(event) => set({ name: event.target.value })} />
    </label>
    <label {...stylex.props(a.field)}>Mínimo de entradas *
      <input type="number" required min={0} max={2147483647} step={1} value={value.minimum} onChange={(event) => set({ minimum: event.target.value })} />
    </label>
    <label {...stylex.props(a.field)}>Tipo *
      <select {...stylex.props(a.select)} required value={value.type} onChange={(event) => set({ type: event.target.value })}>
        <option value="">Selecciona un tipo</option>{agreementTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
    <div {...stylex.props(a.field)}>
      ¿Costo de sonido incluido?
      <div {...stylex.props(g.switchRow)}>
        <button {...stylex.props(g.switch, value.soundIncluded && g.switchOn)} type="button" role="switch" aria-label="Costo de sonido incluido" aria-checked={value.soundIncluded} onClick={() => set({ soundIncluded: !value.soundIncluded })}>
          <span {...stylex.props(g.knob, value.soundIncluded && g.knobOn)} />
        </button>
        <span>{value.soundIncluded ? 'Sí' : 'No'}</span>
      </div>
    </div>
    {!value.soundIncluded && <label {...stylex.props(a.field)}>Costo de sonido (ARS) *
      <input type="number" required min={0} max={9999999999.99} step="0.01" value={value.soundCost} onChange={(event) => set({ soundCost: event.target.value })} />
    </label>}
    <label {...stylex.props(a.field, a.full)}>Consumisiones incluidas
      <textarea {...stylex.props(a.textarea)} value={value.consumptions} onChange={(event) => set({ consumptions: event.target.value })} />
    </label>
    <label {...stylex.props(a.field, a.full)}>Descripción del acuerdo
      <textarea {...stylex.props(a.textarea)} value={value.description} onChange={(event) => set({ description: event.target.value })} />
    </label>
    <label {...stylex.props(a.field, a.full)}>Condiciones
      <textarea {...stylex.props(a.textarea)} value={value.conditions} onChange={(event) => set({ conditions: event.target.value })} />
    </label>
  </>
}
