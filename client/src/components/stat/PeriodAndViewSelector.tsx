'use client'

import type { Period, ViewMode } from './useStatsData'

interface Props {
  period: Period
  setPeriod: (p: Period) => void
  viewMode: ViewMode
  setViewMode: (v: ViewMode) => void
  isCustom: boolean
  customStart: string
  setCustomStart: (v: string) => void
  customEnd: string
  setCustomEnd: (v: string) => void
}

const PERIODS: [Period, string][] = [['week', 'This Week'], ['month', 'This Month'], ['year', 'This Year'], ['all', 'All']]
const VIEWS: [ViewMode, string][] = [['day', 'Each Day'], ['week', 'Each Week'], ['month', 'Each Month']]

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md border p-0.5">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`rounded px-2.5 py-1 whitespace-nowrap ${value === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function PeriodAndViewSelector({ period, setPeriod, viewMode, setViewMode, isCustom, customStart, setCustomStart, customEnd, setCustomEnd }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <Segmented label="Period" options={PERIODS} value={isCustom ? null : period} onChange={setPeriod} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">Custom</span>
        <input type="date" aria-label="Custom start date" className="px-2 py-1 border rounded-md bg-background dark:[color-scheme:dark]" value={customStart} max={customEnd || undefined} onChange={e => setCustomStart(e.target.value)} />
        <span className="text-muted-foreground">to</span>
        <input type="date" aria-label="Custom end date" className="px-2 py-1 border rounded-md bg-background dark:[color-scheme:dark]" value={customEnd} min={customStart || undefined} onChange={e => setCustomEnd(e.target.value)} />
        {(customStart || customEnd) && (
          <button type="button" className="px-2 py-1 border rounded-md hover:bg-accent" onClick={() => setPeriod(period)}>Reset</button>
        )}
      </div>
      <div className="lg:ml-auto">
        <Segmented label="Bar size" options={VIEWS} value={viewMode} onChange={setViewMode} />
      </div>
    </div>
  )
}

export default PeriodAndViewSelector
