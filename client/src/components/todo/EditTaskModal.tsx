import { useEffect, useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CreateTaskData, TaskData, EditTaskModalProps } from '@/types/todoTypes';
import { transformCreateTaskData, updateTaskData } from '@/lib/utils/transformers';
import { useTodoMutations, useTaskFormLogic, validateEditTask, confirmOvernightTasks, getRecurringDescription, isRecurringInstance } from './shared/';
import { TaskBasicFields, RecurringSection, DateTimeFields, ScheduleField, SecondaryTaskField, TaskFormData } from './shared/components/TaskFormComponents';
import { useQuery } from '@tanstack/react-query';
import { todoApi } from '@/lib/api/todos';
import { todoKeys } from '@/lib/queryKeys';
import { formatDateString, parseToLocalDate } from '@/lib/utils/dateUtils';

export default function EditTaskModal({ open, onOpenChange, task, onTaskUpdated }: EditTaskModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<'instance' | 'future' | 'series'>('instance');

  const { createTaskMutation, updateTaskMutation, deleteTaskMutation, createTaskOverrideMutation } = useTodoMutations();

  // Fetch all existing tasks to get task names for suggestions
  const { data: allTasks = [] } = useQuery({
    queryKey: todoKeys.all,
    queryFn: todoApi.getAll,
    enabled: open, // Only fetch when modal is open
  });

  // Extract unique task names with their closest dates
  const existingTaskNamesWithDates = useMemo(() => {
    const taskMap = new Map<string, { name: string; closestDate: Date }>();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    allTasks.forEach(task => {
      if (task.title?.trim()) {
        const name = task.title.trim();
        // Use instance_date for recurring tasks, otherwise start_date
        const taskDateStr = task.instance_date || task.start_date;
        const taskDate = taskDateStr ? new Date(taskDateStr) : null;
        
        if (taskDate) {
          taskDate.setHours(0, 0, 0, 0);
          const existing = taskMap.get(name);
          
          if (!existing) {
            taskMap.set(name, { name, closestDate: taskDate });
          } else {
            // Keep the date closest to today
            const existingDiff = Math.abs(existing.closestDate.getTime() - today.getTime());
            const currentDiff = Math.abs(taskDate.getTime() - today.getTime());
            
            if (currentDiff < existingDiff) {
              taskMap.set(name, { name, closestDate: taskDate });
            }
          }
        } else if (!taskMap.has(name)) {
          // If no date, use a far future date so they appear last
          taskMap.set(name, { name, closestDate: new Date('9999-12-31') });
        }
      }
    });

    // Sort by closest date (closest to today first)
    return Array.from(taskMap.values())
      .sort((a, b) => {
        const diffA = Math.abs(a.closestDate.getTime() - today.getTime());
        const diffB = Math.abs(b.closestDate.getTime() - today.getTime());
        return diffA - diffB;
      });
  }, [allTasks]);

  // Extract just the names for backward compatibility
  const existingTaskNames = useMemo(() => {
    return existingTaskNamesWithDates.map(item => item.name);
  }, [existingTaskNamesWithDates]);

  // Helper function to get original task data for recurring instances
  const getOriginalTaskData = (task: TaskData): TaskFormData => {
    if (isRecurringInstance(task)) {
      // For recurring instances, use the original task's start_date from the database
      return {
        title: task.title || '',
        section: task.section || 'daily',
        priority: task.priority || 'low',
        description: task.description || '',
        start_date: task.start_date || '', // Use the actual start_date from database
        end_date: task.end_date || '',
        start_time: task.start_time || '',
        end_time: task.end_time || '',
        is_recurring: task.is_recurring || false,
        recurring_days: task.recurring_days || [],
        is_schedule: task.is_schedule || false,
        is_secondary: task.is_secondary || false,
        count_in_stats: task.count_in_stats !== undefined ? task.count_in_stats : true,
        count_in_work_hours: task.count_in_work_hours !== undefined ? task.count_in_work_hours : true,
      };
    } else {
      // For regular tasks, use all the original data
      return {
        title: task.title || '',
        section: task.section || 'daily',
        priority: task.priority || 'low',
        description: task.description || '',
        start_date: task.start_date || '',
        end_date: task.end_date || '',
        start_time: task.start_time || '',
        end_time: task.end_time || '',
        is_recurring: task.is_recurring || false,
        recurring_days: task.recurring_days || [],
        is_schedule: task.is_schedule || false,
        is_secondary: task.is_secondary || false,
        count_in_stats: task.count_in_stats !== undefined ? task.count_in_stats : true,
        count_in_work_hours: task.count_in_work_hours !== undefined ? task.count_in_work_hours : true,
      };
    }
  };

  // Use shared hook for task logic
  const {
    task: editableTask,
    setTask: setEditableTask,
    updateField,
    toggleDay,
    toggleEveryDay,
    isEveryDaySelected,
    isDaySelected,
    isEndDateDisabled,
    getMinEndDate,
    handleEndDateBlur,
  } = useTaskFormLogic();

  // Reset form when task changes or modal opens
  useEffect(() => {
    if (task && open) {
      const taskData = getOriginalTaskData(task);
      setEditableTask(taskData);
      setError(null);
      // Default to instance mode for recurring task instances
      setEditMode(isRecurringInstance(task) ? 'instance' : 'series');
    }
  }, [task, open, setEditableTask]);

  const getPreviousDateString = (dateString: string) => {
    const date = parseToLocalDate(dateString);
    date.setDate(date.getDate() - 1);
    return formatDateString(date);
  };

  const handleSave = async () => {
    if (!task?.id) return;

    setError(null);
    setIsSubmitting(true);

    try {
      // Validate the task
      const validation = validateEditTask(editableTask);

      if (!validation.isValid) {
        setError(validation.errors.join('\n'));
        setIsSubmitting(false);
        return;
      }

      if (!confirmOvernightTasks([editableTask])) {
        setIsSubmitting(false);
        return;
      }

      if (isRecurringInstance(task)) {
        if (editMode === 'instance') {
          // Create override for this specific instance
          const overrideData = {
            title: editableTask.title !== task.title ? editableTask.title : undefined,
            start_date: editableTask.start_date !== task.instance_date ? editableTask.start_date : undefined,
            end_date: editableTask.end_date !== task.end_date ? editableTask.end_date : undefined,
            start_time: editableTask.start_time !== task.start_time ? editableTask.start_time : undefined,
            end_time: editableTask.end_time !== task.end_time ? editableTask.end_time : undefined,
            description: editableTask.description !== task.description ? editableTask.description : undefined,
            priority: editableTask.priority !== task.priority ? editableTask.priority : undefined,
            is_schedule: editableTask.is_schedule !== task.is_schedule ? editableTask.is_schedule : undefined,
            is_secondary: editableTask.is_secondary !== task.is_secondary ? editableTask.is_secondary : undefined,
            count_in_stats: editableTask.count_in_stats !== task.count_in_stats ? editableTask.count_in_stats : undefined,
            count_in_work_hours: editableTask.count_in_work_hours !== task.count_in_work_hours ? editableTask.count_in_work_hours : undefined,
          };

          // Remove undefined values
          const cleanOverrideData = Object.fromEntries(
            Object.entries(overrideData).filter(([, value]) => value !== undefined)
          );

          if (Object.keys(cleanOverrideData).length > 0) {
            await createTaskOverrideMutation.mutateAsync({
              parentTaskId: task.parent_task_id!,
              instanceDate: task.instance_date!,
              overrideData: cleanOverrideData
            });
          }
        } else if (editMode === 'future') {
          const instanceDate = task.instance_date!;
          const previousDate = getPreviousDateString(instanceDate);

          // End the old series the day before, so past instances remain unchanged
          await updateTaskMutation.mutateAsync({
            id: task.parent_task_id!,
            updates: updateTaskData({ end_date: previousDate })
          });

          // Create a new task starting from this instance date, with the updated values
          let createData: CreateTaskData = transformCreateTaskData({
            ...editableTask,
            start_date: instanceDate,
          } as TaskFormData);

          createData = {
            ...createData,
            start_date: instanceDate,
          };

          if (!editableTask.is_recurring) {
            createData = {
              ...createData,
              is_recurring: false,
              recurring_days: [],
            };
          }

          await createTaskMutation.mutateAsync(createData);
        } else {
          let taskDataToUpdate: Partial<TaskData> = transformCreateTaskData(editableTask);

          if (!editableTask.is_recurring) {
            taskDataToUpdate = {
              ...taskDataToUpdate,
              is_recurring: false,
              recurring_days: []
            };
          }

          const updates = updateTaskData(taskDataToUpdate);
          await updateTaskMutation.mutateAsync({ id: task.parent_task_id!, updates });
        }
      } else {
        let taskDataToUpdate: Partial<TaskData> = transformCreateTaskData(editableTask);

        if (!editableTask.is_recurring) {
          taskDataToUpdate = {
            ...taskDataToUpdate,
            is_recurring: false,
            recurring_days: []
          };
        }

        const updates = updateTaskData(taskDataToUpdate);
        await updateTaskMutation.mutateAsync({ id: task.id, updates });
      }

      // Save the last used color to localStorage
      if (editableTask.color) {
        localStorage.setItem('lastUsedTaskColor', editableTask.color);
      }

      // Notify parent component
      onTaskUpdated();
      // Close modal
      onOpenChange(false);

    } catch (error) {
      console.error('Error updating task:', error);
      setError(error instanceof Error ? error.message : 'Failed to update task. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setError(null);
    onOpenChange(false);
  };

  // Add delete handler function
  const handleDelete = async () => {
    if (!task?.id) return;

    setError(null);
    setIsSubmitting(true);

    try {
      if (isRecurringInstance(task)) {
        // Use the edit mode to determine delete behavior
        if (editMode === 'instance') {
          // Delete this instance only - create skip override
          const confirmMessage = `Are you sure you want to delete this instance (${task.instance_date})?`;
          if (!window.confirm(confirmMessage)) return;
          
          await createTaskOverrideMutation.mutateAsync({
            parentTaskId: task.parent_task_id!,
            instanceDate: task.instance_date!,
            overrideData: { is_skipped: true }
          });
        } else if (editMode === 'future') {
          const confirmMessage = `Are you sure you want to delete this instance and all future instances starting from (${task.instance_date})?`;
          if (!window.confirm(confirmMessage)) return;

          const instanceDate = task.instance_date!;
          const previousDate = getPreviousDateString(instanceDate);
          await updateTaskMutation.mutateAsync({
            id: task.parent_task_id!,
            updates: updateTaskData({ end_date: previousDate })
          });
        } else {
          // Delete entire series
          const confirmMessage = 'Are you sure you want to delete the entire recurring series?';
          if (!window.confirm(confirmMessage)) return;
          
          await deleteTaskMutation.mutateAsync(task.parent_task_id!);
        }
      } else {
        // Non-recurring task deletion
        const confirmMessage = 'Are you sure you want to delete this task?';
        if (!window.confirm(confirmMessage)) return;
        
        await deleteTaskMutation.mutateAsync(task.id);
      }

      // Notify parent component
      onTaskUpdated();
      // Close modal
      onOpenChange(false);
    } catch (error) {
      console.error('Error deleting task:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete task. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!task) return null;

  const isRecurringInstanceTask = isRecurringInstance(task);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Task</DialogTitle>
        </DialogHeader>

        {error && (
          <div className="bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 text-sm p-3 rounded-md whitespace-pre-line">
            {error}
          </div>
        )}

        {/* Edit Mode Selector for recurring instances */}
        {isRecurringInstanceTask && (
          <div className="p-3 bg-blue-50 dark:bg-blue-950 rounded-md">
            <label className="text-sm font-medium mb-2 block">What would you like to edit?</label>
            <div className="flex gap-4 flex-wrap">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="editMode"
                  value="instance"
                  checked={editMode === 'instance'}
                  onChange={(e) => setEditMode(e.target.value as 'instance' | 'future' | 'series')}
                  className="text-blue-600"
                />
                <span className="text-sm">Only this instance ({task.instance_date})</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="editMode"
                  value="future"
                  checked={editMode === 'future'}
                  onChange={(e) => setEditMode(e.target.value as 'instance' | 'future' | 'series')}
                  className="text-blue-600"
                />
                <span className="text-sm">This task and the task in the future</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="editMode"
                  value="series"
                  checked={editMode === 'series'}
                  onChange={(e) => setEditMode(e.target.value as 'instance' | 'future' | 'series')}
                  className="text-blue-600"
                />
                <span className="text-sm">Entire recurring series</span>
              </label>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {/* Task Container */}
          <div className="p-4 border rounded-lg bg-gray-50 dark:bg-gray-800 space-y-4">
            {/* Header Row with Task Label */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">Edit Task</span>
                {editableTask.is_recurring && (
                  <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 px-2 py-1 rounded-full">
                    Recurring: {getRecurringDescription(editableTask)}
                  </span>
                )}
              </div>
            </div>

            {/* Basic Task Fields */}
            <TaskBasicFields
              task={editableTask}
              updateField={updateField}
              isSubmitting={isSubmitting}
              fieldPrefix="-edit"
              existingTaskNames={existingTaskNames}
              disabledFields={{
                title: editMode === 'instance',
                description: editMode === 'instance',
                section: editMode === 'instance',
                priority: editMode === 'instance'
              }}
            />

            {/* Recurring Section - Show when editing series or future */}
            {editMode !== 'instance' && (
              <RecurringSection
                task={editableTask}
                updateField={updateField}
                isSubmitting={isSubmitting}
                fieldPrefix="-edit"
                showRecurringToggle={editableTask.section === 'none'}
                shouldShowSection={editableTask.section === 'daily' || editableTask.section === 'none'}
                toggleDay={toggleDay}
                toggleEveryDay={toggleEveryDay}
                isEveryDaySelected={isEveryDaySelected}
                isDaySelected={isDaySelected}
              />
            )}

            {/* Date and Time Fields */}
            <DateTimeFields
              task={editableTask}
              updateField={updateField}
              isSubmitting={isSubmitting}
              isEndDateDisabled={isEndDateDisabled()}
              getMinEndDate={getMinEndDate}
              handleEndDateBlur={(value) => handleEndDateBlur(value, updateField)}
              savedEndTime={task.end_time || ''}
            />

            {/* Schedule Field */}
            <ScheduleField
              task={editableTask}
              updateField={updateField}
              isSubmitting={isSubmitting}
              fieldPrefix="-edit"
              forceChecked={task.section === 'none'}
            />

            {/* Secondary Task Field */}
            <SecondaryTaskField
              task={editableTask}
              updateField={updateField}
              isSubmitting={isSubmitting}
              fieldPrefix="-edit"
            />
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex justify-between pt-4">
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={isSubmitting}
            className="flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            {isSubmitting ? 'Deleting...' : 'Delete Task'}
          </Button>

          <div className="flex gap-2">
            <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}