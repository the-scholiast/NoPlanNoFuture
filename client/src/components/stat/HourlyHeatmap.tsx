'use client'

import { useMemo, useState } from 'react'
import type { TimetableTask } from '@/lib/api/timetableApi'
import { getTaskSpanMinutes } from '@/components/todo/shared/utils/taskSortingUtils'
import { parseToLocalDate } from '@/lib/utils/dateUtils'

interface Props {
  tasks: TimetableTask[]
  isDark: boolean
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const HOURS = Array.from({ length: 24 }, (_, h) => h)
// One hue, near-zero closest to the background
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']

const formatHour = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`

export function HourlyHeatmap({ tasks, isDark }: Props) {
  const [active, setActive] = useState<string | null>(null)

  // Hours worked per weekday (Monday first) and hour of day
  const grid = useMemo(() => {
    const result = DAYS.map(() => HOURS.map(() => 0))
    tasks.forEach(task => {
      const date = task.instance_date || task.start_date
      if (!date || !task.start_time || !task.end_time) return
      const weekday = (parseToLocalDate(date).getDay() + 6) % 7
      const [start, end] = getTaskSpanMinutes(task.start_time, task.end_time)

      // Past hour 24 the time belongs to the next day
      for (let h = Math.floor(start / 60); h * 60 < end; h++) {
        const minutes = Math.min(end, (h + 1) * 60) - Math.max(start, h * 60)
        result[(weekday + Math.floor(h / 24)) % 7][h % 24] += minutes / 60
      }
    })
    return result
  }, [tasks])

  const byHour = HOURS.map(h => grid.reduce((sum, row) => sum + row[h], 0))
  const byDay = grid.map(row => row.reduce((sum, hours) => sum + hours, 0))
  const ramp = isDark ? [...RAMP].reverse() : RAMP
  const getColor = (hours: number, max: number) =>
    hours > 0 ? ramp[Math.min(Math.floor((hours / max) * ramp.length), ramp.length - 1)] : 'var(--muted)'

  const peakHour = byHour.indexOf(Math.max(...byHour))
  const summary = byHour.some(h => h > 0)
    ? `Most time on ${DAYS[byDay.indexOf(Math.max(...byDay))]}s, and between ${formatHour(peakHour)} and ${formatHour(peakHour + 1)}.`
    : 'No scheduled tasks in this range.'

  const renderRow = (name: string, row: number[]) => {
    const max = name === 'All days' ? Math.max(...byHour) : Math.max(...grid.flat())
    return (
      <div key={name} className={`grid items-center gap-0.5 ${name === 'All days' ? 'mb-2' : ''}`} style={{ gridTemplateColumns: '4.5rem repeat(24, minmax(0, 1fr))' }}>
        <span className="text-xs text-muted-foreground">{name === 'All days' ? name : name.slice(0, 3)}</span>
        {row.map((hours, h) => {
          const text = `${name}, ${formatHour(h)} – ${formatHour(h + 1)}: ${hours.toFixed(1)}h`
          return (
            <div
              key={h}
              role="img"
              aria-label={text}
              className="h-6 rounded-sm hover:ring-2 ring-foreground/60"
              style={{ backgroundColor: getColor(hours, max) }}
              onMouseEnter={() => setActive(text)}
              onMouseLeave={() => setActive(null)}
              onClick={() => setActive(text)}
            />
          )
        })}
      </div>
    )
  }

  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">{active ?? summary}</p>
      <div className="overflow-x-auto">
        <div className="min-w-[640px] space-y-0.5">
          {renderRow('All days', byHour)}
          {grid.map((row, i) => renderRow(DAYS[i], row))}
          <div className="grid gap-0.5 pt-1 text-[11px] text-muted-foreground" style={{ gridTemplateColumns: '4.5rem repeat(24, minmax(0, 1fr))' }}>
            <span />
            {HOURS.map(h => <span key={h} className="whitespace-nowrap">{h % 3 === 0 && formatHour(h)}</span>)}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <span>Less</span>
        <div className="flex gap-0.5">
          {ramp.map(color => <div key={color} className="w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />)}
        </div>
        <span>More (All days has its own scale)</span>
      </div>
    </div>
  )
}
