'use client'

import { useMemo, useState, useCallback } from 'react'
import { useTheme } from 'next-themes'
import { useQuery } from '@tanstack/react-query'
import { timetableApi, type TimetableTask } from '@/lib/api/timetableApi'
import { formatDateString } from '@/lib/utils/dateUtils'
import { getTaskSpanMinutes } from '@/components/todo/shared/utils/taskSortingUtils'
import { getCourseCode, getPreferredNames, taskNameKey } from '@/components/todo/shared/utils/taskNameUtils'

export type Period = 'all' | 'year' | 'month' | 'week'
export type ViewMode = 'day' | 'week' | 'month'

export interface BarPoint { date: string; hours: number }
export interface PieSlice { name: string; value: number; fill: string }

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

export function useStatsData() {
  const { theme } = useTheme()
  const [period, setPeriodState] = useState<Period>('week')
  const [viewMode, setViewMode] = useState<ViewMode>('day')
  const [customStart, setCustomStart] = useState<string>("")
  const [customEnd, setCustomEnd] = useState<string>("")

  // Wrapper to reset custom dates when period buttons are clicked
  const setPeriod = (p: Period) => {
    setPeriodState(p)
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

  // Fetch all tasks to find the earliest task date
  const { data: allTasks = [] } = useQuery({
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

  const { startStr, endStrEffective, label } = useMemo(() => {
    if (customStart && customEnd) {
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
  }, [period, yearStartStr, monthStartStr, weekStartStr, customStart, customEnd, endStrToday, firstTaskDateStr])

  const { data: rangeTasks = [] } = useQuery({
    queryKey: ['stats','timetable','range', startStr, endStrEffective],
    queryFn: () => timetableApi.getScheduledTasks(startStr, endStrEffective),
    staleTime: 1000 * 60 * 5,
  })

  const LIGHT_COLORS = ['#a5c4dd','#a7d3b2','#e2c897','#e7b8a2','#d6a7a7','#c0add9','#bfa8b6','#a7c9c2','#d3b8a7','#a7b2d3','#b0b8c2','#c2d3a7']
  const DARK_COLORS = ['#2f4a6d','#2f5d47','#6e5125','#6e3c25','#652b2b','#46356e','#5e3447','#333b47','#275550','#5c4326','#3e2f5c','#2f3a5c']
  const isDark = theme === 'dark'
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS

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
      if (t.is_secondary && !t.count_in_stats) continue
      const dateKey = t.instance_date || t.start_date
      if (!dateKey) continue
      if (dateKey > endStrEffective) continue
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

    const entries = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    let limited = entries
    if (period === 'week') limited = entries.slice(-7)
    if (period === 'month') limited = entries.slice(-31)
    if (period === 'all') limited = entries.slice(-60)
    return limited.map(([date, hours]) => ({ date, hours }))
  }, [rangeTasks, period, startStr, endStrEffective, viewMode])

  const pieData: PieSlice[] = useMemo(() => {
    const counted = rangeTasks.filter(t => {
      // Filter out secondary tasks that shouldn't be counted in stats
      if (t.is_secondary && !t.count_in_stats) return false
      const d = t.instance_date || t.start_date
      return !!d && d <= endStrEffective
    })
    const titleOf = (t: TimetableTask) => t.title?.trim() || 'Untitled'
    const names = getPreferredNames(counted.map(titleOf))

    // Tasks of the same course are merged (lab, study, exam...); other names only merge when they are the same name
    const hoursByName = new Map<string, number>()
    for (const t of counted) {
      const title = titleOf(t)
      const name = getCourseCode(title) ?? names.get(taskNameKey(title)) ?? title
      hoursByName.set(name, (hoursByName.get(name) || 0) + parseHours(t.start_time, t.end_time))
    }

    // Always use palette based on current theme, ignore task custom colors
    return [...hoursByName.entries()]
      .filter(([, value]) => value > 0)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, value], index) => ({ name, value, fill: palette[index % palette.length] }))
  }, [rangeTasks, palette, endStrEffective])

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

  const selectedAgg = useMemo(() => {
    const filtered = rangeTasks.filter((t: TimetableTask) => {
      const d = t.instance_date || t.start_date
      if (!d) return false
      return d >= startStr && d <= endStrEffective
    })
    return aggregateDaily(filtered)
  }, [rangeTasks, startStr, endStrEffective, aggregateDaily])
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
    isDark,
    barData,
    pieData,
    allAgg,
    allAvgPerDay,
    selectedAgg,
    selectedAvgPerDay,
    rangeTasks, // Export tasks for hourly heatmap
    startStr, // Export start date for filtering
    endStrEffective, // Export end date for filtering
    firstTaskDateStr, // Export first task date
    scheduledTaskCount, // Export count of scheduled tasks
  }
}



