'use client'

import { useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Cell, Pie, PieChart } from 'recharts'
import { Input } from '@/components/ui/input'
import { formatTime } from '@/components/todo/shared/utils/dateUtils'
import { parseToLocalDate } from '@/lib/utils/dateUtils'
import type { Activity } from './useStatsData'

const TOP_COUNT = 8
const RECENT_SESSIONS = 5

const formatDay = (date: string) =>
  parseToLocalDate(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const formatShare = (hours: number, total: number) => {
  const percent = (hours / total) * 100
  return percent < 1 ? '<1%' : `${Math.round(percent)}%`
}

function ActivityDetail({ activity }: { activity: Activity }) {
  const [showAll, setShowAll] = useState(false)
  const sessions = showAll ? activity.sessions : activity.sessions.slice(0, RECENT_SESSIONS)

  return (
    <div className="ml-6 mb-2 space-y-3 border-l pl-4 py-2 text-xs">
      {activity.parts.length > 1 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {activity.parts.map(part => (
            <li key={part.name}>
              <span className="font-medium">{part.hours.toFixed(1)}h</span>{' '}
              <span className="text-muted-foreground">{part.name} ({part.count})</span>
            </li>
          ))}
        </ul>
      )}
      <ul className="space-y-1 max-h-72 overflow-y-auto">
        {sessions.map(s => (
          <li key={s.id} className="flex flex-wrap gap-x-3">
            <span className="w-32 shrink-0">{formatDay(s.date)}</span>
            <span className="w-36 shrink-0 text-muted-foreground">{formatTime(s.start)} – {formatTime(s.end)}</span>
            <span className="w-10 shrink-0 text-right tabular-nums">{s.hours.toFixed(1)}h</span>
            {activity.parts.length > 1 && <span>{s.title}</span>}
            {s.description && <span className="text-muted-foreground">{s.description}</span>}
          </li>
        ))}
      </ul>
      {activity.sessions.length > RECENT_SESSIONS && (
        <button type="button" className="underline underline-offset-2 hover:text-foreground text-muted-foreground" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${activity.sessions.length} times`}
        </button>
      )}
    </div>
  )
}

interface Props {
  activities: Activity[]
  workHours: number
}

export function ActivityBreakdown({ activities, workHours }: Props) {
  const [query, setQuery] = useState('')
  const [showSmall, setShowSmall] = useState(false)
  const [openName, setOpenName] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  if (activities.length === 0) {
    return <p className="text-sm text-muted-foreground py-6 text-center">No scheduled tasks in this range.</p>
  }

  const total = activities.reduce((sum, a) => sum + a.hours, 0)
  const max = activities[0].hours
  // Never hide a single leftover item behind a toggle
  const topCount = activities.length <= TOP_COUNT + 1 ? activities.length : TOP_COUNT
  const top = activities.slice(0, topCount)
  const small = activities.slice(topCount)
  const smallHours = small.reduce((sum, a) => sum + a.hours, 0)

  const search = query.trim().toLowerCase()
  const matches = search
    ? activities.filter(a => a.name.toLowerCase().includes(search) || a.parts.some(p => p.name.toLowerCase().includes(search)))
    : []

  const colored = activities.filter(a => a.color).sort((a, b) => a.slot! - b.slot!)
  const otherHours = total - colored.reduce((sum, a) => sum + a.hours, 0)
  const slices = [
    // Color slot order keeps neighbouring slices easy to tell apart
    ...colored.map(a => ({ name: a.name, hours: a.hours, fill: a.color! })),
    ...(otherHours > 0.001 ? [{ name: 'Other', hours: otherHours, fill: 'var(--muted-foreground)' }] : []),
  ]
  const focus = slices.find(s => s.name === hovered)

  const renderRow = (a: Activity) => {
    const open = openName === a.name
    return (
      <li key={a.name}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenName(open ? null : a.name)}
          onMouseEnter={() => setHovered(a.color ? a.name : 'Other')}
          onMouseLeave={() => setHovered(null)}
          className="w-full flex items-center gap-2 rounded px-1 py-1.5 text-sm text-left hover:bg-accent focus-visible:bg-accent"
        >
          <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`} />
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-muted-foreground/40" style={a.color ? { backgroundColor: a.color } : undefined} />
          <span className="flex-1 sm:flex-none sm:w-44 truncate" title={a.name}>{a.name}</span>
          <span className="hidden sm:block flex-1 h-2" aria-hidden>
            <span
              className="block h-full rounded-r bg-muted-foreground/40"
              style={{ width: `${Math.max((a.hours / max) * 100, 0.5)}%`, ...(a.color && { backgroundColor: a.color }) }}
            />
          </span>
          <span className="w-16 text-right tabular-nums font-medium">{a.hours.toFixed(1)}h</span>
          <span className="w-10 text-right tabular-nums text-muted-foreground">{formatShare(a.hours, total)}</span>
          <span className="hidden md:block w-20 text-right tabular-nums text-muted-foreground">
            {a.sessions.length} {a.sessions.length === 1 ? 'time' : 'times'}
          </span>
        </button>
        {open && <ActivityDetail activity={a} />}
      </li>
    )
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-center lg:items-start">
      <div className="relative shrink-0">
        <PieChart width={240} height={240} aria-label="Share of time per activity, same values as the list">
          <Pie
            data={slices}
            dataKey="hours"
            nameKey="name"
            innerRadius={78}
            outerRadius={112}
            startAngle={90}
            endAngle={-270}
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={false}
            onMouseEnter={(_, i) => setHovered(slices[i].name)}
            onMouseLeave={() => setHovered(null)}
          >
            {slices.map(s => (
              <Cell key={s.name} fill={s.fill} opacity={focus && focus.name !== s.name ? 0.35 : 1} />
            ))}
          </Pie>
        </PieChart>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-14">
          <span className="text-2xl font-semibold">{focus ? formatShare(focus.hours, total) : activities.length}</span>
          <span className="text-xs text-muted-foreground break-words max-w-full">
            {focus ? `${focus.name} · ${focus.hours.toFixed(1)}h` : activities.length === 1 ? 'activity' : 'activities'}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full min-w-0">
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Find anything you did..."
            aria-label="Find an activity"
            className="h-9 pl-8"
          />
        </div>

        {search ? (
          matches.length > 0
            ? <ul className="max-h-[28rem] overflow-y-auto">{matches.map(renderRow)}</ul>
            : <p className="text-sm text-muted-foreground py-4">Nothing matches “{query.trim()}” in this range.</p>
        ) : (
          <>
            <ul>{top.map(renderRow)}</ul>
            {small.length > 0 && (
              <div className="mt-1 border-t pt-1">
                <button
                  type="button"
                  aria-expanded={showSmall}
                  onClick={() => setShowSmall(!showSmall)}
                  className="w-full flex items-center gap-2 rounded px-1 py-1.5 text-sm text-left hover:bg-accent focus-visible:bg-accent"
                >
                  <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${showSmall ? 'rotate-90' : ''}`} />
                  <span className="flex-1">{small.length} smaller things</span>
                  <span className="w-16 text-right tabular-nums font-medium">{smallHours.toFixed(1)}h</span>
                  <span className="w-10 text-right tabular-nums text-muted-foreground">{formatShare(smallHours, total)}</span>
                  <span className="hidden md:block w-20" />
                </button>
                {showSmall && <ul className="max-h-96 overflow-y-auto">{small.map(renderRow)}</ul>}
              </div>
            )}
          </>
        )}

        {total - workHours > 0.05 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Adds up to {total.toFixed(1)}h because overlapping tasks are each counted in full here.
          </p>
        )}
      </div>
    </div>
  )
}
