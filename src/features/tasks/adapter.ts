import type { TaskItem } from '@/src/data/demo-data';
import type { Task, TaskFilterParam } from '@/src/features/tasks/types';

type TaskGroup = TaskItem['group'];

function startOfDay(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dateForDeadline(dueAt?: string | null, dueDate?: string | null): Date | null {
  if (dueDate) { const [y, m, d] = dueDate.split('-').map(Number); return new Date(y, m - 1, d); }
  return dueAt ? new Date(dueAt) : null;
}

function deriveGroup(dueAt?: string | null, dueDate?: string | null): TaskGroup {
  const date = dateForDeadline(dueAt, dueDate);
  if (!date || Number.isNaN(date.getTime())) return 'upcoming';

  const due = startOfDay(date);
  const today = startOfDay(new Date());
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);

  if (due < today) return 'overdue';
  if (due === today) return 'today';
  if (due === tomorrow.getTime()) return 'tomorrow';
  return 'upcoming';
}

function isTodayFilterMatch(dueAt?: string | null, dueDate?: string | null): boolean {
  return deriveGroup(dueAt, dueDate) === 'today';
}

function formatDueLabel(dueAt?: string | null, dueDate?: string | null): string {
  const date = dateForDeadline(dueAt, dueDate);
  if (!date || Number.isNaN(date.getTime())) return '';

  if (dueDate) return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (deriveGroup(dueAt) === 'today') return time;

  const calendarDate = date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${calendarDate} • ${time}`;
}

export function mapTaskToItem(task: Task): TaskItem {
  return {
    id: task._id,
    title: task.title,
    time: formatDueLabel(task.dueAt, task.dueDate),
    done: task.done,
    group: deriveGroup(task.dueAt, task.dueDate),
    notes: task.notes,
  };
}

/** Filter by the device's local calendar day (not the server timezone). */
export function filterTasksByParam(tasks: Task[], filter: TaskFilterParam): Task[] {
  switch (filter) {
    case 'overdue':
      return tasks.filter((task) => deriveGroup(task.dueAt, task.dueDate) === 'overdue');
    case 'today':
      return tasks.filter((task) => isTodayFilterMatch(task.dueAt, task.dueDate));
    case 'upcoming':
      return tasks.filter((task) => {
        const group = deriveGroup(task.dueAt, task.dueDate);
        return group === 'tomorrow' || group === 'upcoming';
      });
    case 'done':
      return tasks.filter((task) => task.done);
    default:
      return tasks;
  }
}

/** Unfinished tasks due before the device's current local calendar day, oldest first. */
export function getIncompleteOverdueTasks(tasks: Task[]): Task[] {
  const today = startOfDay(new Date());
  return tasks
    .filter((task) => {
      const due = dateForDeadline(task.dueAt, task.dueDate);
      return !task.done && !!due && !Number.isNaN(due.getTime()) && startOfDay(due) < today;
    })
    .sort((a, b) => dateForDeadline(a.dueAt, a.dueDate)!.getTime() - dateForDeadline(b.dueAt, b.dueDate)!.getTime());
}

const DONE_VISIBLE_MS = 24 * 60 * 60 * 1000;

/** Open tasks, plus ones completed in the last 24 hours so they don't vanish on tick. */
export function isOpenOrRecentlyDone(task: Task): boolean {
  if (!task.done) return true;
  const completedAt = new Date(task.completedAt ?? task.updatedAt).getTime();
  return Date.now() - completedAt < DONE_VISIBLE_MS;
}

const GROUP_ORDER: { label: string; key: TaskGroup }[] = [
  { label: 'Overdue', key: 'overdue' },
  { label: 'Today', key: 'today' },
  { label: 'Tomorrow', key: 'tomorrow' },
  { label: 'Upcoming', key: 'upcoming' },
];

function completedTime(task: Task): number {
  return new Date(task.completedAt ?? task.updatedAt).getTime() || 0;
}

/**
 * Group tasks into date sections. With `separateDone`, completed tasks go into a
 * trailing "Done" section (most recently completed first) instead of their date section.
 */
export function buildTaskSections(
  tasks: Task[],
  options: { separateDone?: boolean } = {}
): { label: string; tasks: TaskItem[] }[] {
  const { separateDone = false } = options;
  const items = (separateDone ? tasks.filter((task) => !task.done) : tasks).map(mapTaskToItem);
  const sections = GROUP_ORDER.map(({ label, key }) => ({
    label,
    tasks: items.filter((item) => item.group === key),
  })).filter((section) => section.tasks.length > 0);

  if (!separateDone) return sections;

  const done = tasks
    .filter((task) => task.done)
    .sort((a, b) => completedTime(b) - completedTime(a))
    .map(mapTaskToItem);
  return done.length > 0 ? [...sections, { label: 'Done', tasks: done }] : sections;
}
