'use client'

import { useEffect, useRef } from 'react'
import { ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { parseToLocalDate } from '@/lib/utils/dateUtils'
import type { BarPoint, ViewMode } from './useStatsData'

interface Props {
  data: BarPoint[]
  viewMode: ViewMode
  isDark: boolean
  onOpen: (bucket: string) => void
}

const formatBucket = (bucket: string, viewMode: ViewMode, long = false) => {
  if (viewMode === 'month') {
    return parseToLocalDate(`${bucket}-01`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  }
  const day = parseToLocalDate(bucket).toLocaleDateString('en-US',
    long ? { weekday: viewMode === 'day' ? 'short' : undefined, month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' })
  return long && viewMode === 'week' ? `Week of ${day}` : day
}

export function TimeSpentChart({ data, viewMode, isDark, onOpen }: Props) {
  const scroller = useRef<HTMLDivElement>(null)

  // Long ranges scroll sideways; start at the newest bar
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [data])

  if (data.length <= 1) {
    return (
      <p className="text-sm text-muted-foreground py-4">
        {data.length === 1
          ? `${formatBucket(data[0].date, viewMode, true)}: ${data[0].hours.toFixed(1)}h. Pick a longer range or a smaller bar size to compare.`
          : 'No days in this range.'}
      </p>
    )
  }

  const average = data.reduce((sum, d) => sum + d.hours, 0) / data.length

  return (
    <>
      <div ref={scroller} className="overflow-x-auto">
        <ChartContainer
          config={{ hours: { label: 'Hours', color: isDark ? '#338ced' : '#257de0' } }}
          className="aspect-auto h-[280px] w-full"
          style={{ minWidth: data.length * 14 }}
        >
          <BarChart data={data} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} tickFormatter={d => formatBucket(d, viewMode)} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
            <ChartTooltip
              content={({ active, payload }) => {
                const point = active ? payload?.[0]?.payload as BarPoint | undefined : undefined
                return point ? (
                  <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-md">
                    <div className="text-sm font-semibold">{point.hours.toFixed(1)}h</div>
                    <div className="text-muted-foreground">{formatBucket(point.date, viewMode, true)}</div>
                  </div>
                ) : null
              }}
            />
            <Bar
              dataKey="hours"
              fill="var(--color-hours)"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
              className="cursor-pointer"
              onClick={(d: { payload?: BarPoint }) => d.payload && onOpen(d.payload.date)}
            />
            <ReferenceLine y={average} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="6 4" />
          </BarChart>
        </ChartContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Dashed line: average {average.toFixed(1)}h per {viewMode}. Click a bar to see only that {viewMode}.
      </p>
    </>
  )
}
