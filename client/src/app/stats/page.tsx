'use client'

import type { ReactNode } from 'react'
import { PeriodAndViewSelector } from '@/components/stat/PeriodAndViewSelector'
import { ActivityBreakdown } from '@/components/stat/ActivityBreakdown'
import { TimeSpentChart } from '@/components/stat/TimeSpentChart'
import { StatsSummary } from '@/components/stat/StatsSummary'
import { HourlyHeatmap } from '@/components/stat/HourlyHeatmap'
import { useStatsData } from '@/components/stat/useStatsData'
import { parseToLocalDate } from '@/lib/utils/dateUtils'

const formatDate = (date: string) =>
  parseToLocalDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 text-base font-semibold">{title}</h3>
      {children}
    </section>
  )
}

export default function Page() {
  const s = useStatsData()
  const range = s.startStr === s.endStrEffective ? formatDate(s.startStr) : `${formatDate(s.startStr)} – ${formatDate(s.endStrEffective)}`

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="overflow-auto flex-1 min-h-0">
        <div className="p-3 space-y-4 max-w-6xl mx-auto">
          <PeriodAndViewSelector
            period={s.period}
            setPeriod={s.setPeriod}
            viewMode={s.viewMode}
            setViewMode={s.setViewMode}
            isCustom={s.isCustom}
            customStart={s.customStart}
            setCustomStart={s.setCustomStart}
            customEnd={s.customEnd}
            setCustomEnd={s.setCustomEnd}
          />

          {s.isLoading || s.isError ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {s.isError ? 'Could not load your stats. Refresh the page to try again.' : 'Loading your stats...'}
            </p>
          ) : (
            <>
              <p className="text-sm"><span className="font-medium">{s.label}</span> <span className="text-muted-foreground">{range}</span></p>

              <StatsSummary
                selected={s.selectedAgg}
                selectedAvgPerDay={s.selectedAvgPerDay}
                previous={s.previous}
                all={s.allAgg}
                allAvgPerDay={s.allAvgPerDay}
                daysRecording={s.allDaysCount}
                scheduledTaskCount={s.scheduledTaskCount}
              />

              <Section title="Time spent">
                <TimeSpentChart data={s.barData} viewMode={s.viewMode} isDark={s.isDark} onOpen={s.openBar} />
              </Section>

              <Section title="What we spend on">
                <ActivityBreakdown key={range} activities={s.activities} workHours={s.selectedAgg.totalHours} />
              </Section>

              <Section title="Hourly work distribution">
                <HourlyHeatmap tasks={s.rangeTasks} isDark={s.isDark} />
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
