'use client'

import { Card } from "../../ui/card"
import { Button } from "../../ui/button"
import { Settings } from "lucide-react"
import EditTaskModal from '@/components/todo/EditTaskModal'
import AddTaskModal from '@/components/todo/global/AddTaskModal'
import { getTaskColors, getCustomColorStyle } from '@/components/todo/shared/utils/sectionUtils'
import {
  useTimetableData,
  useTimetableState,
  useTimetableScrolling,
  useTimetableModalHandlers
} from './hooks'
import { useWorkHourTotals } from './hooks/useWorkHourTotals'
import {
  generateTimeSlots,
  getDayHeader,
  filterHiddenTimeSlots,
  getTaskDurationSlots,
  getTaskLayoutForOverlappingGroup,
  convertTimeSlotTo24Hour,
  SLOT_MINUTES
} from './utils'
import { formatDuration, getTaskSpanMinutes, getTimeInMinutes } from '@/components/todo/shared/utils/taskSortingUtils'
import { formatTime } from '@/components/todo/shared/utils/dateUtils'
import { formatDateString } from '@/lib/utils/dateUtils'
import { TaskData } from '@/types/todoTypes'
import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../../ui/dialog"
import { Label } from "../../ui/label"
import { Input } from "../../ui/input"
import { Switch } from "../../ui/switch"
import { CalendarShareDialog } from '@/components/calendar/CalendarShareDialog'


interface HiddenTimeRange {
  start: string
  end: string
  enabled: boolean
}

interface TimeTableProps {
  selectedDate?: Date
}

const GRID_COLUMNS = { gridTemplateColumns: '3.5rem repeat(7, minmax(0, 1fr))' }

// A task snapped to whole 15-minute boxes; the tooltip has the exact times
const getBox = (task: TaskData): [number, number] => {
  const start = Math.floor(getTimeInMinutes(task.start_time) / SLOT_MINUTES) * SLOT_MINUTES
  return [start, start + getTaskDurationSlots(task) * SLOT_MINUTES]
}

export default function TimeTable({ selectedDate }: TimeTableProps) {
  // Data management
  const {
    isMounted,
    weekDates,
    scheduledTasks,
    isLoadingTasks,
    tasksError,
    handleDataRefresh
  } = useTimetableData({ selectedDate });

  // State management
  const {
    editModalOpen,
    setEditModalOpen,
    addModalOpen,
    setAddModalOpen,
    taskToEdit,
    setTaskToEdit,
    preFilledData,
    setPreFilledData
  } = useTimetableState();

  // Hidden time ranges state
  const [hiddenTimeRanges, setHiddenTimeRanges] = useState<HiddenTimeRange[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Scrolling functionality
  const { tableRef } = useTimetableScrolling();

  // Modal handlers
  const {
    handleTaskClick,
    handleEmptySlotClick,
    handleTaskUpdated,
    handleAddTasks
  } = useTimetableModalHandlers({
    editModalOpen,
    addModalOpen,
    setTaskToEdit,
    setEditModalOpen,
    setAddModalOpen,
    setPreFilledData,
    weekDates,
    handleDataRefresh
  });

  // Get work hour totals for each day
  const { perDayThisWeek } = useWorkHourTotals(weekDates, scheduledTasks);

  // Load hidden time ranges from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('timetable-hidden-ranges')
    if (saved) {
      try {
        setHiddenTimeRanges(JSON.parse(saved))
      } catch (e) {
        console.warn('Failed to parse hidden time ranges:', e)
      }
    }
  }, [])

  // Save hidden time ranges to localStorage
  const saveHiddenTimeRanges = (ranges: HiddenTimeRange[]) => {
    setHiddenTimeRanges(ranges)
    localStorage.setItem('timetable-hidden-ranges', JSON.stringify(ranges))
  }

  // Add new hidden time range
  const addHiddenTimeRange = () => {
    const newRange: HiddenTimeRange = {
      start: '02:00',
      end: '08:00',
      enabled: true
    }
    saveHiddenTimeRanges([...hiddenTimeRanges, newRange])
  }

  // Update hidden time range
  const updateHiddenTimeRange = (index: number, field: keyof HiddenTimeRange, value: string | boolean) => {
    const updated = [...hiddenTimeRanges]
    updated[index] = { ...updated[index], [field]: value }
    saveHiddenTimeRanges(updated)
  }

  // Remove hidden time range
  const removeHiddenTimeRange = (index: number) => {
    const updated = hiddenTimeRanges.filter((_, i) => i !== index)
    saveHiddenTimeRanges(updated)
  }

  // Keep the current time line moving
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  // Define dayNames
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  // Generate all time slots and filter hidden ones
  const allTimeSlots = generateTimeSlots();
  const timeSlots = filterHiddenTimeSlots(allTimeSlots, hiddenTimeRanges);
  const slotStarts = timeSlots.map(slot => getTimeInMinutes(convertTimeSlotTo24Hour(slot)));

  // Where a time sits in a day column, in % from the top. Hidden times take no space.
  const getTop = (minutes: number) =>
    slotStarts.reduce((rows, start) => rows + Math.min(Math.max((minutes - start) / SLOT_MINUTES, 0), 1), 0) / slotStarts.length * 100;
  // Both edges round to whole pixels the same way, so tasks that follow each other never show a 1px gap
  const getPosition = (start: number, end: number) => ({
    top: `round(${getTop(start)}%, 1px)`,
    bottom: `calc(100% - round(${getTop(end)}%, 1px))`,
  });

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowSlot = slotStarts.find(start => nowMinutes >= start && nowMinutes < start + SLOT_MINUTES);
  // Drawn as a shadow, because a border would make these rows taller and push the lines off the tasks
  const gridLine = (index: number) => {
    if (index === 0) return '';
    return slotStarts[index] % 60 === 0
      ? 'shadow-[inset_0_1px_0_color-mix(in_oklab,var(--foreground)_17%,var(--background))]'
      : 'shadow-[inset_0_1px_0_var(--border)]';
  };

  return (
    <div className="w-full flex flex-col" style={{ height: 'calc(100vh - 130px)' }}>
      <div className="flex justify-between items-center mb-2">
        <div className="flex items-center gap-2">
          <CalendarShareDialog />
        </div>
        {tasksError && (
          <div className="text-red-500 text-sm px-4 py-2 bg-red-50 rounded">
            Error loading tasks: {tasksError.message}
          </div>
        )}
        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto">
              <Settings className="h-4 w-4 mr-2" />
              Hide Times
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Hide Time Ranges</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="text-sm text-muted-foreground">
                Configure time ranges to hide from the timetable view.
              </div>
              {hiddenTimeRanges.map((range, index) => (
                <div key={index} className="flex items-center space-x-2 p-3 border rounded-lg">
                  <Switch
                    checked={range.enabled}
                    onCheckedChange={(checked: boolean) => updateHiddenTimeRange(index, 'enabled', checked)}
                  />
                  <div className="flex-1 flex items-center space-x-2">
                    <div className="flex-1">
                      <Label htmlFor={`start-${index}`} className="text-xs">Start</Label>
                      <Input
                        id={`start-${index}`}
                        type="time"
                        value={range.start}
                        onChange={(e) => updateHiddenTimeRange(index, 'start', e.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div className="text-sm">to</div>
                    <div className="flex-1">
                      <Label htmlFor={`end-${index}`} className="text-xs">End</Label>
                      <Input
                        id={`end-${index}`}
                        type="time"
                        value={range.end}
                        onChange={(e) => updateHiddenTimeRange(index, 'end', e.target.value)}
                        className="h-8"
                      />
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeHiddenTimeRange(index)}
                    className="text-red-500 hover:text-red-700"
                  >
                    ×
                  </Button>
                </div>
              ))}
              <Button onClick={addHiddenTimeRange} variant="outline" className="w-full">
                Add Time Range
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <Card className="flex-1 overflow-auto min-h-0 py-0 gap-0">
        <div ref={tableRef} className="flex-1 min-w-[720px] flex flex-col">
          <div className="sticky top-0 z-30 grid bg-background border-b text-sm font-medium" style={GRID_COLUMNS}>
            <div className="sticky left-0 bg-background border-r flex items-center justify-end pr-2 text-[10px] font-normal text-muted-foreground">
              {isLoadingTasks && 'Loading...'}
            </div>
            {dayNames.map((dayName, index) => {
              const headerData = getDayHeader(dayName, index, weekDates, isMounted);

              return (
                <div
                  key={dayName}
                  className={`py-1 text-center border-r last:border-r-0 ${headerData.isToday ? 'bg-foreground/[0.025]' : ''}`}
                >
                  <div>{headerData.dayName}</div>
                  <div className={`text-xs ${headerData.isToday ? 'font-medium' : 'font-normal text-muted-foreground'}`}>
                    {headerData.dateDisplay} <span className="font-medium text-gray-400">[{(perDayThisWeek[index] || 0).toFixed(1)}h]</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rows share the free height, but never get smaller than 12px */}
          <div className="relative flex-1 grid" style={{ ...GRID_COLUMNS, minHeight: timeSlots.length * 12 }}>
            <div className="sticky left-0 z-20 flex flex-col bg-background border-r">
              {timeSlots.map((time, index) => (
                <div key={time} className="flex-1 min-h-0 pr-2 text-right text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
                  {/* Centered on its hour line, except the first one, which the header would cover */}
                  {slotStarts[index] % 60 === 0 && (
                    <span className={`block ${index > 0 ? '-translate-y-1/2' : ''}`}>{time.replace(':00', '')}</span>
                  )}
                </div>
              ))}
            </div>

            {dayNames.map((dayName, dayIndex) => {
              const dayDate = weekDates.length > 0 ? formatDateString(weekDates[dayIndex]) : null;
              const isToday = isMounted && dayDate === formatDateString(now);
              const dayTasks = scheduledTasks.filter(task =>
                dayDate && (task.instance_date || task.start_date) === dayDate && task.start_time && task.end_time
              );

              return (
                <div key={dayName} className={`relative flex flex-col border-r last:border-r-0 ${isToday ? 'bg-foreground/[0.025]' : ''}`}>
                  {timeSlots.map((time, index) => (
                    <div
                      key={time}
                      className={`group flex-1 min-h-0 flex items-center justify-center cursor-pointer overflow-hidden hover:bg-foreground/10 ${gridLine(index)}`}
                      onClick={() => handleEmptySlotClick(dayIndex, time)}
                    >
                      <span className="hidden group-hover:block text-[10px] leading-none text-muted-foreground">{time}</span>
                    </div>
                  ))}

                  {dayTasks.map(task => {
                    const [start, end] = getTaskSpanMinutes(task.start_time, task.end_time);
                    const [boxStart, boxEnd] = getBox(task);
                    if (getTop(boxStart) === getTop(boxEnd)) return null; // Entirely in hidden times

                    // Hovering shows the exact times: under the title, or beside it when two lines do not fit
                    const boxes = (boxEnd - boxStart) / SLOT_MINUTES;
                    const textSize = boxes === 1 ? 'text-[11px] leading-[15px]' : 'text-[12px] leading-tight';

                    return (
                      <button
                        key={task.id}
                        type="button"
                        className="group absolute z-10 min-h-[11px] rounded bg-background cursor-pointer"
                        style={{ ...getPosition(boxStart, boxEnd), ...getTaskLayoutForOverlappingGroup(task, dayTasks) }}
                        onClick={() => handleTaskClick(task)}
                      >
                        <div
                          className={`h-full flex ${boxes > 2 ? 'flex-col' : 'gap-1.5 px-1'} items-center justify-center overflow-hidden rounded border opacity-80 group-hover:opacity-90 ${getTaskColors(task.section, task.priority, task.color)}`}
                          style={{ ...getCustomColorStyle(task.color), ...(boxes === 1 && { borderWidth: 0 }) }} // The text needs the full height of one box
                        >
                          <span className={`max-w-full truncate font-semibold text-gray-900 dark:text-white ${textSize}`}>
                            {task.title}
                          </span>
                          <span className={`hidden group-hover:block max-w-full truncate text-gray-900 dark:text-white ${textSize}`}>
                            {formatTime(task.start_time)} – {formatTime(task.end_time)} · {formatDuration(end - start)}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {/* The current 15-minute box, above the tasks so it still shows during one */}
                  {isToday && nowSlot !== undefined && (
                    <div className="absolute inset-x-0 z-20 bg-foreground/15 pointer-events-none" style={getPosition(nowSlot, nowSlot + SLOT_MINUTES)} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Modals */}
      <EditTaskModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        task={taskToEdit}
        onTaskUpdated={handleTaskUpdated}
      />

      <AddTaskModal
        open={addModalOpen}
        onOpenChange={(open) => {
          setAddModalOpen(open);
          if (!open) {
            setPreFilledData(undefined);
          }
        }}
        onAddTasks={handleAddTasks}
        preFilledData={preFilledData}
      />
    </div>
  )
}