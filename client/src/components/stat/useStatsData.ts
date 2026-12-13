'use client'

import { useMemo, useState, useCallback } from 'react'
import { useTheme } from 'next-themes'
import { useQuery } from '@tanstack/react-query'
import { timetableApi, type TimetableTask } from '@/lib/api/timetableApi'
import { formatDateString, parseToLocalDate } from '@/lib/utils/dateUtils'
import { getTaskSpanMinutes } from '@/components/todo/shared/utils/taskSortingUtils'
import { getCourseCode, getPreferredNames, taskNameKey } from '@/components/todo/shared/utils/taskNameUtils'

export type Period = 'all' | 'year' | 'month' | 'week'
export type ViewMode = 'day' | 'week' | 'month'

export interface BarPoint { date: string; hours: number }
export interface Session { id: string; date: string; title: string; start: string; end: string; hours: number; description?: string }
export interface ActivityPart { name: string; hours: number; count: number }
export interface Activity {
  name: string
  hours: number
  color?: string // Only the top activities get one
  slot?: number // Position of that color in the palette
  parts: ActivityPart[] // Names merged into this activity, e.g. lab / study of a course
  sessions: Session[] // Newest first
}

const NO_TASKS: TimetableTask[] = []

// Validated for adjacent color-blind contrast in this order, so slices must stay in slot order
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac']
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b']

const parseHours = (start?: string, end?: string): number => {
  if (!start || !end) return 0
  const [s, e] = getTaskSpanMinutes(start, end)
  return (e - s) / 60
}

function calculateNonOverlappingHours(tasks: TimetableTask[]): number {
  const timed = tasks.filter(t => t.start_time && t.end_time)
  if (timed.length === 0) return 0

  const sorted = [...timed].sort((a, b) => {
    const [ah, am] = a.start_time!.split(':').map(Number)
    const [bh, bm] = b.start_time!.split(':').map(Number)
    return (ah * 60 + am) - (bh * 60 + bm)
  })

  let total = 0
  let currentEnd = 0

  for (const t of sorted) {
    const [start, end] = getTaskSpanMinutes(t.start_time, t.end_time)

    if (start >= currentEnd) {
      total += (end - start) / 60
      currentEnd = end
    } else if (end > currentEnd) {
      total += (end - currentEnd) / 60
      currentEnd = end
    }
  }

  return total
}

// Tasks of the same course are merged (lab, study, exam...); other names only merge when they are the same name
function summarizeActivities(tasks: TimetableTask[]): Activity[] {
  const titleOf = (t: TimetableTask) => t.title?.trim() || 'Untitled'
  const names = getPreferredNames(tasks.map(titleOf))
  const byName = new Map<string, Activity>()

  for (const t of tasks) {
    const hours = parseHours(t.start_time, t.end_time)
    if (hours <= 0) continue
    const title = names.get(taskNameKey(titleOf(t))) ?? titleOf(t)
    const name = getCourseCode(title) ?? title

    let activity = byName.get(name)
    if (!activity) byName.set(name, activity = { name, hours: 0, parts: [], sessions: [] })
    activity.hours += hours
    activity.sessions.push({
      id: t.id, date: t.instance_date || t.start_date!, title, start: t.start_time!, end: t.end_time!, hours, description: t.description,
    })
    const part = activity.parts.find(p => p.name === title)
    if (part) { part.hours += hours; part.count++ }
    else activity.parts.push({ name: title, hours, count: 1 })
  }

  const activities = [...byName.values()].sort((a, b) => b.hours - a.hours)
  for (const a of activities) {
    a.parts.sort((x, y) => y.hours - x.hours)
    a.sessions.sort((x, y) => (y.date + y.start).localeCompare(x.date + x.start))
  }
  return activities
}

// The all-time top activities always keep their own color; the rest of this range's top ones fill the free slots
function assignColors(activities: Activity[], allTime: Activity[], palette: string[]): Activity[] {
  const top = activities.slice(0, palette.length)
  const slots: (string | undefined)[] = palette.map(() => undefined)
  if (top.length === palette.length) {
    allTime.slice(0, palette.length).forEach((a, i) => { if (top.some(t => t.name === a.name)) slots[i] = a.name })
  }
  for (const a of top) if (!slots.includes(a.name)) slots[slots.indexOf(undefined)] = a.name
  return activities.map(a => {
    const slot = slots.indexOf(a.name)
    return slot >= 0 ? { ...a, color: palette[slot], slot } : a
  })
}

// Same stretch one period earlier, e.g. Mon-Wed this week is compared with Mon-Wed last week
function getPreviousRange(start: string, end: string, period: Period, isCustom: boolean): { start: string; end: string; label: string } | null {
  const s = parseToLocalDate(start)
  const e = parseToLocalDate(end)
  const addDays = (d: Date, n: number) => formatDateString(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
  if (isCustom) {
    const days = Math.round((e.getTime() - s.getTime()) / 86400000) + 1
    return { start: addDays(s, -days), end: addDays(s, -1), label: days === 1 ? 'the day before' : `the ${days} days before` }
  }
  if (period === 'week') return { start: addDays(s, -7), end: addDays(e, -7), label: 'same days last week' }
  if (period === 'month') {
    const lastDay = new Date(e.getFullYear(), e.getMonth(), 0).getDate()
    return {
      start: formatDateString(new Date(s.getFullYear(), s.getMonth() - 1, 1)),
      end: formatDateString(new Date(e.getFullYear(), e.getMonth() - 1, Math.min(e.getDate(), lastDay))),
      label: 'same days last month',
    }
  }
  if (period === 'year') {
    return { start: `${s.getFullYear() - 1}-01-01`, end: formatDateString(new Date(e.getFullYear() - 1, e.getMonth(), e.getDate())), label: 'same time last year' }
  }
  return null
}

export function useStatsData() {
  const { resolvedTheme } = useTheme()
  const [period, setPeriodState] = useState<Period>('year')
  const [viewMode, setViewMode] = useState<ViewMode>('week')
  const [customStart, setCustomStart] = useState<string>("")
  const [customEnd, setCustomEnd] = useState<string>("")

  // Wrapper to reset custom dates when period buttons are clicked
  const setPeriod = (p: Period) => {
    setPeriodState(p)
    // Start with a bar size that fits the range
    setViewMode(p === 'all' ? 'month' : p === 'year' ? 'week' : 'day')
    // Reset custom dates when selecting predefined periods
    if (p === 'year' || p === 'month' || p === 'week' || p === 'all') {
      setCustomStart('')
      setCustomEnd('')
    }
  }

  const today = useMemo(() => new Date(), [])
  const endStrToday = useMemo(() => formatDateString(today), [today])
  const yearStartStr = useMemo(() => formatDateString(new Date(today.getFullYear(), 0, 1)), [today])
  const monthStartStr = useMemo(() => formatDateString(new Date(today.getFullYear(), today.getMonth(), 1)), [today])
  const weekStartStr = useMemo(() => {
    const d = new Date(today)
    const day = d.getDay()
    const diff = d.getDate() - day + (day === 0 ? -6 : 1)
    return formatDateString(new Date(d.setDate(diff)))
  }, [today])
  const allStartStr = '2000-01-01'

  // Fetch all tasks once; every range below is a slice of it
  const { data: allTasks = NO_TASKS, isLoading, isError } = useQuery({
    queryKey: ['stats','timetable','range','all', '2000-01-01', endStrToday],
    queryFn: () => timetableApi.getScheduledTasks('2000-01-01', endStrToday),
    staleTime: 1000 * 60 * 5,
  })

  // Find the earliest task date from allTasks
  const firstTaskDateStr = useMemo(() => {
    if (allTasks.length === 0) return allStartStr
    
    let earliestDate: string | null = null
    
    for (const task of allTasks) {
      // Filter out secondary tasks that shouldn't be counted in stats
      if (task.is_secondary && !task.count_in_stats) continue
      
      // Use instance_date for recurring tasks, otherwise start_date
      const taskDate = task.instance_date || task.start_date
      if (!taskDate) continue
      
      if (!earliestDate || taskDate < earliestDate) {
        earliestDate = taskDate
      }
    }
    
    return earliestDate || allStartStr
  }, [allTasks, allStartStr])

  const isCustom = !!(customStart && customEnd)
  const { startStr, endStrEffective, label } = useMemo(() => {
    if (isCustom) {
      const effEnd = customEnd > endStrToday ? endStrToday : customEnd
      return { startStr: customStart, endStrEffective: effEnd, label: 'Custom Range' }
    }
    switch (period) {
      case 'year':
        return { startStr: yearStartStr, endStrEffective: endStrToday, label: 'This Year' }
      case 'month':
        return { startStr: monthStartStr, endStrEffective: endStrToday, label: 'This Month' }
      case 'week':
        return { startStr: weekStartStr, endStrEffective: endStrToday, label: 'This Week' }
      case 'all':
      default:
        return { startStr: firstTaskDateStr, endStrEffective: endStrToday, label: 'All' }
    }
  }, [period, yearStartStr, monthStartStr, weekStartStr, isCustom, customStart, customEnd, endStrToday, firstTaskDateStr])

  // Tasks of the selected range, without secondary tasks that shouldn't be counted in stats
  const rangeTasks = useMemo(() => allTasks.filter(t => {
    if (t.is_secondary && !t.count_in_stats) return false
    const d = t.instance_date || t.start_date
    return !!d && d >= startStr && d <= endStrEffective
  }), [allTasks, startStr, endStrEffective])

  const isDark = resolvedTheme === 'dark'

  function getWeekKey(dateStr: string): string {
    const [y, m, d] = dateStr.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    const day = date.getDay()
    const diff = date.getDate() - day + (day === 0 ? -6 : 1)
    const monday = new Date(date)
    monday.setDate(diff)
    const ky = monday.getFullYear()
    const km = String(monday.getMonth() + 1).padStart(2, '0')
    const kd = String(monday.getDate()).padStart(2, '0')
    return `${ky}-${km}-${kd}`
  }

  function getMonthKey(dateStr: string): string {
    const [y, m] = dateStr.split('-')
    return `${y}-${m}`
  }

  const barData: BarPoint[] = useMemo(() => {
    const byDate = new Map<string, TimetableTask[]>()
    for (const t of rangeTasks) {
      const dateKey = (t.instance_date || t.start_date)!
      if (!byDate.has(dateKey)) byDate.set(dateKey, [])
      byDate.get(dateKey)!.push(t)
    }

    const toBucket = (dateKey: string) =>
      viewMode === 'week' ? getWeekKey(dateKey) : viewMode === 'month' ? getMonthKey(dateKey) : dateKey

    // Seed every bucket in range with 0 so days/weeks/months without tasks still show
    const map = new Map<string, number>()
    const [sy, sm, sd] = startStr.split('-').map(Number)
    for (let d = new Date(sy, sm - 1, sd); formatDateString(d) <= endStrEffective; d.setDate(d.getDate() + 1)) {
      map.set(toBucket(formatDateString(d)), 0)
    }

    for (const [dateKey, dayTasks] of byDate.entries()) {
      const bucket = toBucket(dateKey)
      map.set(bucket, (map.get(bucket) || 0) + calculateNonOverlappingHours(dayTasks))
    }

    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, hours]) => ({ date, hours }))
  }, [rangeTasks, startStr, endStrEffective, viewMode])

  const allTimeActivities = useMemo(
    () => summarizeActivities(allTasks.filter(t => !t.is_secondary || t.count_in_stats)),
    [allTasks]
  )
  const activities = useMemo(
    () => assignColors(summarizeActivities(rangeTasks), allTimeActivities, isDark ? SERIES_DARK : SERIES_LIGHT),
    [rangeTasks, allTimeActivities, isDark]
  )

  const aggregateDaily = useCallback((tasks: TimetableTask[]) => {
    const byDate = new Map<string, TimetableTask[]>()
    for (const t of tasks) {
      if (t.is_secondary && !t.count_in_stats) continue
      const dateKey = t.instance_date || t.start_date
      if (!dateKey) continue
      if (!byDate.has(dateKey)) byDate.set(dateKey, [])
      byDate.get(dateKey)!.push(t)
    }
    const totals = [...byDate.entries()]
      .map(([date, dayTasks]) => [date, calculateNonOverlappingHours(dayTasks)] as [string, number])
      .sort((a, b) => a[0].localeCompare(b[0]))
    const totalHours = totals.reduce((s, [,h]) => s + h, 0)
    const highest = totals.reduce((m, [,h]) => Math.max(m, h), 0)
    return { totals, totalHours, highest }
  }, [])

  const allAgg = useMemo(() => aggregateDaily(allTasks), [allTasks, aggregateDaily])
  const allDaysCount = useMemo(() => {
    if (allAgg.totals.length === 0) return 0
    const first = allAgg.totals[0][0]
    const last = allAgg.totals[allAgg.totals.length-1][0]
    const d1 = new Date(first)
    const d2 = new Date(last)
    const diff = Math.floor((d2.getTime()-d1.getTime())/86400000) + 1
    return Math.max(diff, 1)
  }, [allAgg])
  const allAvgPerDay = allDaysCount ? allAgg.totalHours / allDaysCount : 0

  const selectedAgg = useMemo(() => aggregateDaily(rangeTasks), [rangeTasks, aggregateDaily])

  // Hours of the previous period, or null when there is nothing fair to compare with
  const previous = useMemo(() => {
    const range = getPreviousRange(startStr, endStrEffective, period, isCustom)
    if (!range || range.start < firstTaskDateStr) return null
    const hours = allAgg.totals.reduce((sum, [d, h]) => (d >= range.start && d <= range.end ? sum + h : sum), 0)
    return { hours, label: range.label }
  }, [startStr, endStrEffective, period, isCustom, firstTaskDateStr, allAgg])

  // Open the day, week or month behind a bar
  const openBar = (bucket: string) => {
    const [y, m, d] = bucket.split('-').map(Number)
    const end = viewMode === 'day' ? bucket
      : formatDateString(viewMode === 'week' ? new Date(y, m - 1, d + 6) : new Date(y, m, 0))
    setCustomStart(viewMode === 'month' ? `${bucket}-01` : bucket)
    setCustomEnd(end)
    setViewMode('day')
  }

  const selectedDaysCount = useMemo(() => {
    if (!startStr || !endStrEffective) return 0
    const d1 = new Date(startStr)
    const d2 = new Date(endStrEffective)
    const diff = Math.floor((d2.getTime()-d1.getTime())/86400000) + 1
    return Math.max(diff, 1)
  }, [startStr, endStrEffective])
  const selectedAvgPerDay = selectedDaysCount ? selectedAgg.totalHours / selectedDaysCount : 0

  // Count unique scheduled tasks (only parent tasks, not instances)
  const scheduledTaskCount = useMemo(() => {
    const uniqueTaskIds = new Set<string>()
    
    for (const task of allTasks) {
      // Only count scheduled tasks
      if (!task.is_schedule) continue
      
      // For recurring task instances, use parent_task_id to count the parent task only once
      // For regular tasks, use the task id itself
      const taskId = task.parent_task_id || task.id
      uniqueTaskIds.add(taskId)
    }
    
    return uniqueTaskIds.size
  }, [allTasks])

  return {
    period, setPeriod,
    viewMode, setViewMode,
    customStart, setCustomStart,
    customEnd, setCustomEnd,
    label,
    isCustom,
    isDark,
    isLoading,
    isError,
    barData,
    openBar,
    activities,
    previous,
    allAgg,
    allDaysCount,
    allAvgPerDay,
    selectedAgg,
    selectedAvgPerDay,
    rangeTasks, // Export tasks for hourly heatmap
    startStr, // Export start date for filtering
    endStrEffective, // Export end date for filtering
    scheduledTaskCount, // Export count of scheduled tasks
  }
}
