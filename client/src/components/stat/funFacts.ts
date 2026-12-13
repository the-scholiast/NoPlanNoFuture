import { formatDateString, parseToLocalDate } from '@/lib/utils/dateUtils'
import { formatTime } from '@/components/todo/shared/utils/dateUtils'
import { getTaskSpanMinutes } from '@/components/todo/shared/utils/taskSortingUtils'
import type { Activity, Session } from './useStatsData'

export interface FunFact { label: string; value: string; detail: string }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NIGHT_START = 20 * 60
const DAY_START = 5 * 60 // Anything that starts earlier still belongs to the night before
const DAY = 24 * 60

const formatDay = (date: string) =>
  parseToLocalDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const nextDay = (date: string) => {
  const d = parseToLocalDate(date)
  return formatDateString(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))
}
const maxBy = <T,>(items: T[], score: (item: T) => number) =>
  items.reduce((best, item) => (score(item) > score(best) ? item : best))

// dailyTotals: hours per day that has tasks, oldest first. start and end are the selected range.
export function getFunFacts(activities: Activity[], dailyTotals: [string, number][], start: string, end: string): FunFact[] {
  const worked = dailyTotals.filter(([, hours]) => hours > 0)
  if (worked.length < 3) return [] // Too little to call a pattern

  const facts: FunFact[] = []
  const sessions = activities.flatMap(a => a.sessions)

  // Longest run of days without a gap
  let run = { from: worked[0][0], to: worked[0][0], days: 1 }
  let streak = run
  for (const [date] of worked.slice(1)) {
    run = date === nextDay(run.to) ? { ...run, to: date, days: run.days + 1 } : { from: date, to: date, days: 1 }
    if (run.days > streak.days) streak = run
  }
  const ongoing = streak.to === end || nextDay(streak.to) === end
  facts.push({
    label: 'Longest streak',
    value: `${streak.days} ${streak.days === 1 ? 'day' : 'days'}`,
    detail: ongoing ? `Since ${formatDay(streak.from)}, and still going` : `${formatDay(streak.from)} – ${formatDay(streak.to)}`,
  })

  const longest = maxBy(sessions, s => s.hours)
  facts.push({ label: 'Longest single block', value: `${longest.hours.toFixed(1)}h`, detail: `${longest.title}, ${formatDay(longest.date)}` })

  const daysOf = (a: Activity) => new Set(a.sessions.map(s => s.date)).size
  const habit = maxBy(activities, daysOf)
  facts.push({ label: 'Strongest habit', value: habit.name, detail: `On ${daysOf(habit)} of ${worked.length} active days` })

  // Average per weekday, days off included. Needs two of each weekday to mean something.
  const count = WEEKDAYS.map(() => 0)
  for (let d = start; d <= end; d = nextDay(d)) count[parseToLocalDate(d).getDay()]++
  if (Math.min(...count) >= 2) {
    const sum = WEEKDAYS.map(() => 0)
    worked.forEach(([date, hours]) => { sum[parseToLocalDate(date).getDay()] += hours })
    const average = (day: number) => sum[day] / count[day]
    const days = WEEKDAYS.map((_, i) => i)
    const best = maxBy(days, average)
    const lightest = maxBy(days, d => -average(d))
    facts.push({
      label: 'Strongest weekday',
      value: WEEKDAYS[best],
      detail: `${average(best).toFixed(1)}h on average, ${WEEKDAYS[lightest]} only ${average(lightest).toFixed(1)}h`,
    })
  }

  const spans = sessions.map(s => {
    const [from, to] = getTaskSpanMinutes(s.start, s.end)
    return from < DAY_START ? [from + DAY, to + DAY] : [from, to]
  })
  const total = spans.reduce((sum, [from, to]) => sum + to - from, 0)
  const night = spans.reduce((sum, [from, to]) => sum + Math.max(0, to - Math.max(from, NIGHT_START)), 0)
  const nightShare = Math.round((night / total) * 100)
  facts.push({
    label: nightShare >= 25 ? 'Night owl' : 'Daytime person',
    value: `${nightShare >= 25 ? nightShare : 100 - nightShare}%`,
    detail: `of your time is ${nightShare >= 25 ? 'after' : 'before'} 8 PM`,
  })

  const latest = maxBy(spans.map(([, to], i): [number, Session] => [to, sessions[i]]), ([to]) => to)[1]
  facts.push({ label: 'Latest finish', value: formatTime(latest.end) ?? latest.end, detail: `${latest.title}, ${formatDay(latest.date)}` })

  return facts
}
