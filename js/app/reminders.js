// التذكيرات المحلية: كل موعد يُنبَّه إليه مرة واحدة، حتى مع أكثر من نافذة.
import { dueMoment } from '../core/dates.js';
import { isLive } from '../core/schema.js';

const keyOf = (due) => `${due.date} ${due.time ?? ''}`;

export function takeDueReminders(t) {
  const seen = t.get('meta', 'reminders')?.seen ?? {};
  const due = [];
  const next = {};
  for (const task of t.all('tasks')) {
    if (!task.due || !task.reminder || !isLive(task) || t.get('columns', task.columnId)?.role === 'done') continue;
    const key = keyOf(task.due);
    if (seen[task.id] === key) next[task.id] = key;
    else if (dueMoment(task.due) <= t.now) { next[task.id] = key; due.push(task); }
  }
  if (due.length) t.put('meta', { id: 'reminders', seen: next });
  return due;
}

/** فحص سريع بلا كتابة. */
export function hasDueReminders(state, now) {
  const seen = state.meta.get('reminders')?.seen ?? {};
  for (const task of state.tasks.values()) {
    if (task.due && task.reminder && isLive(task) && seen[task.id] !== keyOf(task.due)
      && state.columns.get(task.columnId)?.role !== 'done' && dueMoment(task.due) <= now) return true;
  }
  return false;
}
