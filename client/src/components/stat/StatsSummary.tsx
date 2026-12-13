'use client'

import { parseToLocalDate } from '@/lib/utils/dateUtils'

interface Totals { totals: [string, number][]; totalHours: number; highest: number }

interface Props {
  selected: Totals
  selectedAvgPerDay: number
  previous: { hours: number; label: string } | null
  all: Totals
  allAvgPerDay: number
  daysRecording: number
  scheduledTaskCount: number
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 text-3xl font-semibold">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground min-h-4">{note}</div>
    </div>
  )
}

export function StatsSummary({ selected, selectedAvgPerDay, previous, all, allAvgPerDay, daysRecording, scheduledTaskCount }: Props) {
  const highestDate = selected.highest > 0 ? selected.totals.find(([, h]) => h === selected.highest)?.[0] : undefined
  const diff = previous ? selected.totalHours - previous.hours : 0
  const allTime = [
    ['Total work time', `${all.totalHours.toLocaleString('en-US', { maximumFractionDigits: 1 })}h`],
    ['Work each day', `${allAvgPerDay.toFixed(1)}h`],
    ['Highest day', `${all.highest.toFixed(1)}h`],
    ['Days recording', daysRecording.toLocaleString('en-US')],
    ['Scheduled tasks', scheduledTaskCount.toLocaleString('en-US')],
  ]

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Tile
          label="Work time"
          value={`${selected.totalHours.toFixed(1)}h`}
          note={previous ? `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(1)}h vs ${previous.label}` : undefined}
        />
        <Tile label="Work each day" value={`${selectedAvgPerDay.toFixed(1)}h`} note="Average, days off included" />
        <Tile
          label="Highest day"
          value={`${selected.highest.toFixed(1)}h`}
          note={highestDate && parseToLocalDate(highestDate).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
        />
      </div>
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-lg border px-4 py-2.5 text-sm">
        <dt className="font-medium">All time</dt>
        {allTime.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
