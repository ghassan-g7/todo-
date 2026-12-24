// قراءات مشتركة: اللوحة والقائمة والتقويم والبحث والإحصائيات تقرأ المهام نفسها.
import { byRank } from './rank.js';
import { addDays, dueMoment, toKey, weekOf } from './dates.js';
import { isLive, PRIORITIES } from './schema.js';
import { fold } from './text.js';
import { occursOn } from './recurrence.js';
import { byTime, occurrenceKey } from './state.js';
import { focusByDay } from '../app/focus.js';

export const columns = (state) => [...state.columns.values()].sort(byRank);
export const isDone = (state, task) => state.columns.get(task.columnId)?.role === 'done';
export const isOverdue = (state, task, now = new Date()) =>
  !!task.due && !isDone(state, task) && dueMoment(task.due) <= now;
export const steps = (task) => [task.checklist.filter((s) => s.done).length, task.checklist.length];

const dueValue = (task) => (task.due ? dueMoment(task.due).getTime() : Infinity);
const urgency = (task) => (PRIORITIES.includes(task.priority) ? PRIORITIES.indexOf(task.priority) : PRIORITIES.length);
export const sorters = {
  manual: byRank,
  priority: (a, b) => urgency(a) - urgency(b) || byRank(a, b),
  due: (a, b) => (dueValue(a) === dueValue(b) ? byRank(a, b) : dueValue(a) - dueValue(b)),
};

export const dayTasks = (state, date) => state.tasksOn(date).filter(isLive);

export function board(state, date, keep = () => true) {
  const tasks = [...dayTasks(state, date), ...dayTasks(state, 'later')];
  return columns(state).map((column) => {
    const all = tasks.filter((x) => x.columnId === column.id);
    return { column, total: all.length, tasks: all.filter(keep).sort(sorters[column.sort] ?? byRank) };
  });
}

/** نسخ متكررة ستظهر في اليوم ولم تُولّد بعد. */
const upcoming = (state, date) => {
  const out = [];
  for (const s of state.series.values()) {
    if (!state.byOccurrence.has(occurrenceKey(s.id, date)) && occursOn(s, date)) {
      out.push(s.segments.filter((x) => x.from <= date).at(-1).fields);
    }
  }
  return out;
};

export function daySummary(state, date) {
  const tasks = dayTasks(state, date);
  const ahead = upcoming(state, date);
  const dots = [];
  let plain = ahead.some((f) => !f.labels.length);
  for (const source of [...tasks.sort(byRank), ...ahead]) {
    if (!source.labels.length) plain = true;
    for (const id of source.labels) {
      const color = state.labels.get(id)?.color;
      if (color && !dots.includes(color)) dots.push(color);
    }
  }
  if (plain) dots.push('neutral');
  return {
    total: tasks.length + ahead.length,
    done: tasks.filter((x) => isDone(state, x)).length,
    dots: dots.slice(0, 3),
  };
}

/** سجلات «رُحّلت» ليوم: آخر نقل لكل مهمة لم تعد موجودة في هذا اليوم. */
export function movedAway(state, date) {
  const latest = new Map();
  for (const id of state.movesFrom.get(date) ?? []) {
    const ev = state.moves.get(id);
    if (ev.undone || ev.to.date === date) continue;
    const task = state.tasks.get(ev.taskId);
    if (task && task.date === date && !task.deletedAt) continue;
    const prior = latest.get(ev.taskId);
    if (!prior || byTime(prior, ev) < 0) latest.set(ev.taskId, ev);
  }
  return [...latest.values()].sort(byTime);
}

export const pinsOn = (state, date) =>
  (state.days.get(date)?.pins ?? []).map((id) => state.tasks.get(id))
    .filter((x) => x && isLive(x) && x.date === date && !isDone(state, x));

/* ---------- البحث ---------- */

export const NO_FILTERS = Object.freeze({ text: '', status: [], priority: [], label: [], project: [], timing: [] });
export const FILTER_KEYS = ['status', 'priority', 'label', 'project', 'timing'];
export const filterCount = (f) => FILTER_KEYS.reduce((n, k) => n + f[k].length, 0) + (f.text.trim() ? 1 : 0);

/** تطابق في كل الفئات المختارة، وأي قيمة داخل الفئة الواحدة تكفي. */
export function matcher(state, filters, now = new Date()) {
  const words = fold(filters.text).split(' ').filter(Boolean);
  const today = toKey(now);
  const week = weekOf(today);
  const timing = {
    overdue: (x) => isOverdue(state, x, now),
    today: (x) => x.due?.date === today,
    week: (x) => !!x.due && x.due.date >= week[0] && x.due.date <= week[6],
    none: (x) => !x.due,
  };
  return (task) => {
    if (words.length) {
      const hay = fold([
        task.title, task.description,
        ...task.checklist.map((s) => s.text),
        ...task.labels.map((id) => state.labels.get(id)?.name ?? ''),
        state.projects.get(task.projectId)?.name ?? '',
      ].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    const { status, priority, label, project } = filters;
    if (status.length && !status.includes(task.columnId ?? 'inbox')) return false;
    if (priority.length && !priority.includes(task.priority ?? 'none')) return false;
    if (label.length && !label.some((id) => (id === 'none' ? !task.labels.length : task.labels.includes(id)))) return false;
    if (project.length && !project.includes(task.projectId ?? 'none')) return false;
    if (filters.timing.length && !filters.timing.some((k) => timing[k](task))) return false;
    return true;
  };
}

export function search(state, filters, { date = null } = {}) {
  const keep = matcher(state, filters);
  const source = date ? [...state.tasksOn(date), ...state.tasksOn('later')] : [...state.tasks.values()];
  const order = new Map(columns(state).map((c, i) => [c.id, i]));
  return source.filter((x) => isLive(x) && keep(x)).sort((a, b) =>
    (a.date ?? '') !== (b.date ?? '') ? ((a.date ?? '') < (b.date ?? '') ? 1 : -1)
      : (order.get(a.columnId) ?? 0) - (order.get(b.columnId) ?? 0) || byRank(a, b));
}

/* ---------- الإحصائيات ---------- */

/** يوم الإنجاز الفعلي. المؤرشف يُحسب، والمحذوف والمجهول التاريخ لا يُحسبان. */
const completedOn = (state, task) =>
  (!task.deletedAt && !task.completionUnknown && isDone(state, task) ? task.completedOn : null);

export function stats(state, from, to, now = Date.now()) {
  const completed = [];
  const remaining = [];
  const perDay = new Map();
  for (const task of state.tasks.values()) {
    const day = completedOn(state, task);
    if (day && day >= from && day <= to) {
      completed.push(task);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    if (isLive(task) && task.date && task.date >= from && task.date <= to && !isDone(state, task)) remaining.push(task);
  }
  const moved = [...state.moves.values()].filter((ev) => !ev.undone && ev.from.date >= from && ev.from.date <= to);
  const focus = new Map();
  let focusSeconds = 0;
  for (const s of state.sessions.values()) {
    for (const [day, secs] of focusByDay(s, now)) {
      if (day < from || day > to) continue;
      focusSeconds += secs;
      const row = focus.get(s.taskId) ?? { taskId: s.taskId, title: s.taskTitle, seconds: 0 };
      row.seconds += secs;
      focus.set(s.taskId, row);
    }
  }
  completed.sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1));
  remaining.sort((a, b) => (a.date === b.date ? byRank(a, b) : a.date < b.date ? -1 : 1));
  moved.sort((a, b) => (a.at === b.at ? byTime(a, b) : byTime(b, a)));
  return { completed, remaining, moved, perDay, focusSeconds, focus: [...focus.values()].sort((a, b) => b.seconds - a.seconds) };
}

/** أيام متتالية فيها إنجاز واحد على الأقل. قبل أول إنجاز اليوم تُعرض سلسلة الأمس. */
export function streak(state, today) {
  const days = new Set();
  for (const task of state.tasks.values()) {
    const day = completedOn(state, task);
    if (day) days.add(day);
  }
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) { n++; cursor = addDays(cursor, -1); }
  return n;
}

export const focusSecondsFor = (state, taskId, now = Date.now()) => {
  let sum = 0;
  for (const s of state.sessions.values()) if (s.taskId === taskId) for (const v of focusByDay(s, now).values()) sum += v;
  return sum;
};
