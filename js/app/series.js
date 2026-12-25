// المهام المتكررة: توليد محلي بهوية ثابتة (السلسلة + التاريخ الأصلي).
import { addDays, diffDays } from '../core/dates.js';
import { newId } from '../core/ids.js';
import { occursOn, occurrencesBetween, matches, segmentOn, slotNumber, positiveWhole } from '../core/recurrence.js';
import { occurrenceKey } from '../core/state.js';
import { emptyTask, UserError } from '../core/schema.js';
import { rankBetween } from '../core/rank.js';
import { lane, todoColumn, trashTasks, placeTask } from './tasks.js';

const CATCH_UP_DAYS = 400;
const SHARED = ['title', 'description', 'labels', 'projectId', 'priority', 'estimate', 'links', 'cover', 'reminder'];

/** ما تشترك فيه نسخ السلسلة. الموعد يُحفظ كفارق أيام عن يوم العمل. */
export function seriesFields(task, columnId = null) {
  const fields = Object.fromEntries(SHARED.map((k) => [k, task[k]]));
  fields.checklist = task.checklist.map((s) => s.text);
  fields.due = task.due && task.date ? { offset: diffDays(task.date, task.due.date), time: task.due.time ?? null } : null;
  fields.columnId = columnId;
  return fields;
}

const dueFor = (fields, date) => (fields.due ? { date: addDays(date, fields.due.offset), time: fields.due.time } : null);

export function checkRule(rule, start) {
  if (rule.interval != null && (rule.freq !== 'daily' || !positiveWhole(rule.interval))) throw new UserError('error.interval');
  if (rule.count != null && (!positiveWhole(rule.count) || rule.end)) throw new UserError('error.repeatCount');
  if (rule.freq === 'weekly' && !rule.weekdays?.length) throw new UserError('error.repeatDays');
  if (rule.end && rule.end < start) throw new UserError('error.repeatEnd');
  return rule;
}

// The editor works relative to the selected occurrence, not the original series.
export function ruleForTask(series, date) {
  const seg = segmentOn(series, date);
  if (!seg?.rule) return null;
  const rule = { ...seg.rule };
  if (rule.count) rule.count = Math.max(1, rule.count - slotNumber(rule, seg.from, date) + 1);
  return rule;
}

function targetColumn(t, id) {
  const c = t.get('columns', id);
  return c && c.id !== 'later' && c.role !== 'done' ? c : todoColumn(t);
}

/** يحوّل مهمة قائمة إلى أول نسخة في سلسلة جديدة. */
export function startSeries(t, task, rule, targetId = task.columnId) {
  if (!task.date) throw new UserError('error.repeatNeedsDay');
  checkRule(rule, task.date);
  const target = targetColumn(t, targetId);
  const series = t.put('series', {
    id: newId(), createdAt: t.iso, skipped: [], through: task.date,
    segments: [{ from: task.date, rule, fields: seriesFields(task, target.id) }],
  });
  t.patch('tasks', task.id, { seriesId: series.id, seriesDate: task.date });
  return series;
}

function spawn(t, series, date) {
  const seg = series.segments.filter((s) => s.from <= date).at(-1);
  const { columnId, checklist, due, ...fields } = seg.fields;
  const column = targetColumn(t, columnId);
  const task = t.put('tasks', {
    ...emptyTask(), ...fields,
    id: occurrenceKey(series.id, date),
    date, columnId: column.id,
    rank: rankBetween(lane(t, date, column.id).at(-1)?.rank ?? null, null),
    due: dueFor(seg.fields, date),
    checklist: checklist.map((text) => ({ id: newId(), text, done: false })),
    seriesId: series.id, seriesDate: date,
  });
  t.event('create', task, { to: { date, columnId: column.id, rank: task.rank }, auto: true });
}

/** أيام ينقصها توليد، دون كتابة أي شيء. */
export function pendingOccurrences(state, dates, today) {
  const out = [];
  for (const series of state.series.values()) {
    const wanted = new Set(dates.filter((d) => occursOn(series, d)));
    const first = series.through ? addDays(series.through, 1) : series.segments[0].from;
    if (first <= today) {
      const floor = addDays(today, -CATCH_UP_DAYS);
      occurrencesBetween(series, first < floor ? floor : first, today).forEach((d) => wanted.add(d));
    }
    for (const date of wanted) {
      if (!state.byOccurrence.has(occurrenceKey(series.id, date))) out.push([series.id, date]);
    }
  }
  return out;
}

export function generate(t, dates) {
  let made = 0;
  for (const [seriesId, date] of pendingOccurrences(t.state, dates, t.today)) {
    if (t.occurrence(seriesId, date)) continue;
    spawn(t, t.get('series', seriesId), date);
    made++;
  }
  for (const series of t.all('series')) {
    if (!series.through || series.through < t.today) t.patch('series', series.id, { through: t.today });
  }
  return made;
}

const later = (t, seriesId, from, exceptId) => t.all('tasks').filter((x) =>
  x.seriesId === seriesId && x.seriesDate >= from && x.id !== exceptId
  && !x.deletedAt && !x.archivedAt && t.get('columns', x.columnId)?.role !== 'done');

/** «هذه وما بعدها»: مقطع جديد ابتداءً من النسخة المحددة. الماضي والمنجز لا يتغيران. */
export function editSeriesFrom(t, task, rule, targetId = null, { keepDetails = false } = {}) {
  checkRule(rule, task.seriesDate);
  const series = t.get('series', task.seriesId);
  const from = task.seriesDate;
  const previous = segmentOn(series, from);
  const target = targetColumn(t, targetId ?? previous?.fields?.columnId);
  const fields = keepDetails && previous?.fields
    ? { ...previous.fields, columnId: target.id }
    : seriesFields({ ...task, date: task.date ?? from }, target.id);
  t.patch('series', series.id, {
    segments: [...series.segments.filter((s) => s.from < from), { from, rule, fields }],
  });
  for (const other of later(t, series.id, from, task.id)) {
    const moved = other.date !== other.seriesDate;
    if (!moved && !matches(rule, from, other.seriesDate)) { t.delete('tasks', other.id); continue; }
    const oldColumn = targetColumn(t, segmentOn(series, other.seriesDate)?.fields?.columnId);
    if (!moved && other.columnId === oldColumn.id && target.id !== oldColumn.id) {
      placeTask(t, other.id, { columnId: target.id });
    }
    if (keepDetails) continue;
    const known = new Map(other.checklist.map((s) => [s.text, s]));
    const { columnId, checklist, due, ...shared } = fields;
    t.patch('tasks', other.id, {
      ...shared,
      due: other.date ? dueFor(fields, other.date) : other.due,
      checklist: checklist.map((text) => known.get(text) ?? { id: newId(), text, done: false }),
    });
  }
}

/** إيقاف السلسلة من تاريخ معيّن مع إبقاء النسخة الحالية أو إرسالها إلى السلة. */
export function stopSeriesFrom(t, task, { trashCurrent = false } = {}) {
  const series = t.get('series', task.seriesId);
  const from = task.seriesDate;
  t.patch('series', series.id, {
    segments: [...series.segments.filter((s) => s.from < from), { from, rule: null, fields: null }],
  });
  for (const other of later(t, series.id, from, task.id)) {
    if (other.date === other.seriesDate) t.delete('tasks', other.id);
  }
  if (trashCurrent) trashTasks(t, [task.id]);
}
