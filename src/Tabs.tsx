import * as stylex from '@stylexjs/stylex'
import { tabStyles as t } from './tabsStyles'

export function Tabs<T extends string>({ label, tabs, value, onChange }: {
  label: string
  tabs: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return <div {...stylex.props(t.tabs)} role="tablist" aria-label={label}>
    {tabs.map((item) => <button key={item.id} {...stylex.props(t.tab, value === item.id && t.tabActive)} type="button" role="tab"
      aria-selected={value === item.id} onClick={() => onChange(item.id)}>{item.label}</button>)}
  </div>
}
