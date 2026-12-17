import type {Task} from '../types';
import {
  completeRunningTimersForTask,
  completeTask,
  getTaskById,
  setTaskDueDate,
} from '../db/database';
import {afterTaskChange, cancelTaskNotifications, cancelTimerNotification} from './notifications';

/**
 * Completes a task everywhere: recurring tasks roll forward, reminders and running
 * timers are cancelled, and the widget/calendar are refreshed via afterTaskChange.
 */
export async function markTaskDone(taskId: number): Promise<void> {
  const {task: updated} = await completeTask(taskId);
  await cancelTaskNotifications(taskId);
  await afterTaskChange(updated);
  const timerIds = await completeRunningTimersForTask(taskId);
  await Promise.all(timerIds.map(id => cancelTimerNotification(id)));
}

/**
 * New due date when a task is moved to `day`: keeps its time of day,
 * or 9:00 AM if it had no due date.
 */
export function movedDueDate(task: Pick<Task, 'dueDate'>, day: Date): Date {
  const next = new Date(day);
  if (task.dueDate) {
    const old = new Date(task.dueDate);
    next.setHours(old.getHours(), old.getMinutes(), 0, 0);
  } else {
    next.setHours(9, 0, 0, 0);
  }
  return next;
}

/** Moves a task to another day, re-arming its reminder and calendar event. */
export async function moveTaskToDay(taskId: number, day: Date): Promise<void> {
  const task = await getTaskById(taskId);
  if (!task) {
    return;
  }
  const due = movedDueDate(task, day).toISOString();
  await setTaskDueDate(taskId, due);
  await cancelTaskNotifications(taskId);
  await afterTaskChange({...task, dueDate: due});
}
