import * as stylex from '@stylexjs/stylex'
import { slotsStyles as s } from './slotsStyles'
import { formatTime } from './agenda'

export function ShowRuler({ start, end }: { start: number; end: number }) {
  const ticks = [start]
  for (let hour = Math.ceil(start / 60) * 60; hour < end; hour += 60) {
    if (hour - start >= 30 && end - hour >= 30) ticks.push(hour)
  }
  ticks.push(end)
  return (
    <div {...stylex.props(s.rulerScroll)} aria-label={`Horario de shows: ${formatTime(start)} a ${formatTime(end)}`}>
      <div {...stylex.props(s.ruler)} style={{ minWidth: Math.max(320, (end - start) * 80 / 60) }}>
        {ticks.map((tick, index) => (
          <span {...stylex.props(s.tick)} key={tick}
            style={{ left: `${(tick - start) / (end - start) * 100}%`, transform: index === 0 ? 'none' : index === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
            {formatTime(tick)}
          </span>
        ))}
      </div>
    </div>
  )
}
