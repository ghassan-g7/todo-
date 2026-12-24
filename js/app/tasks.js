// عمليات المهام. كل دالة تعمل داخل Mutation واحدة، فإما أن تُحفظ كاملة أو لا تُحفظ.
import { byRank, rankBetween } from '../core/rank.js';
import { cleanTitle, emptyTask, isLater, isLive, PIN_LIMIT, TITLE_MAX, UserError } from '../core/schema.js';
import { newId } from '../core/ids.js';
import { num } from '../core/text.js';

const must = (t, id) => {
  const task = t.get('tasks', id);
  if (!task) throw new UserError('error.taskGone');
  return task;
};

export const columnsOf = (t) => t.all('columns').sort(byRank);
export const doneColumn = (t) => columnsOf(t).find((c) => c.role === 'done');
export const todoColumn = (t) =>
  t.get('columns', 'todo') ?? columnsOf(t).find((c) => c.role !== 'done' && c.id !== 'later');

/** البطاقات الظاهرة على لوحة يوم، بالترتيب اليدوي. */
export const lane = (t, date, columnId) =>
  t.tasksOn(columnId === 'later' ? 'later' : date).filter((x) => x.columnId === columnId && isLive(x)).sort(byRank);

/**
 * رتبة موضع داخل عمود. البطاقات الظاهرة تُستخدم مراسي،
 * فيبقى ترتيب البطاقات التي أخفاها الفلتر كما هو.
 */
function rankAt(t, date, columnId, movingId, { beforeId = null, afterId = null, atStart = false } = {}) {
  const cards = lane(t, date, columnId).filter((x) => x.id !== movingId);
  let index = atStart ? 0 : cards.length;
  const before = beforeId ? cards.findIndex((x) => x.id === beforeId) : -1;
  const after = afterId ? cards.findIndex((x) => x.id === afterId) : -1;
  if (after !== -1) index = after + 1;
  else if (before !== -1) index = before;

  const prev = cards[index - 1]?.rank ?? null;
  const next = cards[index]?.rank ?? null;
  if (prev === null || next === null || prev < next) return rankBetween(prev, next);

  // رتب متساوية (بيانات مدموجة): أعد ترقيم العمود مع حفظ ترتيبه
  let last = null;
  let result = null;
  cards.forEach((card, i) => {
    if (i === index) { last = rankBetween(last, null); result = last; }
    last = rankBetween(last, null);
    t.patch('tasks', card.id, { rank: last });
  });
  return result ?? rankBetween(last, null);
}

const place = (task) => ({ date: task.date, columnId: task.columnId, rank: task.rank });

function dropPin(t, task, reason) {
  if (!task.date) return;
  const day = t.get('days', task.date);
  if (!day?.pins.includes(task.id)) return;
  t.patch('days', task.date, { pins: day.pins.filter((id) => id !== task.id) });
  t.event('unpin', task, { reason });
}

export function addTask(t, { title, date = null, columnId = null, atStart = false, ...fields }) {
  const text = cleanTitle(title);
  if (text.length > TITLE_MAX) throw new UserError('error.titleLong', { n: num(TITLE_MAX) });
  if (columnId === 'later') date = null;
  const target = columnId === 'later' ? t.get('columns', 'later') : date ? (t.get('columns', columnId) ?? todoColumn(t)) : null;
  const done = target?.role === 'done';
  const task = t.put('tasks', {
    ...emptyTask(),
    ...fields,
    id: fields.id ?? newId(),
    title: text,
    date,
    columnId: target?.id ?? null,
    rank: rankAt(t, date, target?.id ?? null, null, { atStart }),
    prevColumnId: done ? todoColumn(t).id : null,
    completedAt: done ? t.iso : null,
    completedOn: done ? t.today : null,
  });
  t.event('create', task, { to: place(task) });
  if (done) t.event('complete', task);
  return task;
}

export function updateTask(t, id, fields) {
  const task = must(t, id);
  const next = { ...fields };
  if ('title' in next) {
    next.title = cleanTitle(next.title);
    // عنوان قديم أطول من الحد يبقى كما هو ما لم يُعدّل
    if (next.title.length > TITLE_MAX && next.title !== task.title) throw new UserError('error.titleLong', { n: num(TITLE_MAX) });
  }
  return t.patch('tasks', id, next);
}

/**
 * النقل الوحيد في التطبيق: زر الإنجاز والسحب والقوائم تمر كلها من هنا،
 * لذلك يُحسب الإنجاز مرة واحدة مهما كانت الطريقة.
 */
export function placeTask(t, id, { date, columnId, beforeId, afterId, atStart } = {}) {
  const task = must(t, id);
  const source = t.get('columns', task.columnId);
  const target = (isLater(task) && date && !columnId ? null : t.get('columns', columnId ?? task.columnId)) ?? todoColumn(t);
  const toDate = target.id === 'later' ? null : date ?? task.date ?? t.today;
  const dateChanged = toDate !== task.date;
  const wasDone = source?.role === 'done';
  const isDone = target.role === 'done';

  const next = {
    date: toDate,
    columnId: target.id,
    rank: rankAt(t, toDate, target.id, id, { beforeId, afterId, atStart }),
  };
  if (!wasDone && isDone) {
    Object.assign(next, {
      prevColumnId: task.columnId, completedAt: t.iso, completedOn: t.today, completionUnknown: false,
    });
  } else if (wasDone && !isDone) {
    Object.assign(next, {
      prevColumnId: null, completedAt: null, completedOn: null, completionUnknown: false,
    });
  }

  if (dateChanged || (!wasDone && isDone)) dropPin(t, task, isDone ? 'complete' : 'move');
  const moved = t.patch('tasks', id, next);

  if (wasDone && !isDone) t.event('reopen', moved, { from: place(task), completedAt: task.completedAt });
  if (dateChanged && isLater(moved)) {
    t.event('stage', moved, { from: place(task), to: place(moved) });
  } else if (dateChanged) {
    // اللقطة تصف المهمة كما كانت لحظة مغادرة اليوم
    const ev = t.event(task.date ? 'move' : 'schedule', task.date ? task : moved, { from: place(task), to: place(moved) });
    if (wasDone && !isDone) ev.snapshot.done = false;
  } else if (moved.columnId !== task.columnId && !isDone && !wasDone) {
    t.event('stage', moved, { from: place(task), to: place(moved) });
  }
  if (!wasDone && isDone) t.event('complete', moved, { from: place(task) });
  return moved;
}

export function toggleDone(t, id, selectedDate = t.today) {
  const task = must(t, id);
  if (!task.date && !isLater(task)) throw new UserError('error.ideaNeedsDay');
  if (t.get('columns', task.columnId)?.role !== 'done') {
    return placeTask(t, id, { date: task.date ?? selectedDate, columnId: doneColumn(t).id });
  }
  const back = t.get('columns', task.prevColumnId);
  return placeTask(t, id, { columnId: back && back.role !== 'done' ? back.id : todoColumn(t).id });
}

/** نقل إلى يوم آخر: نهاية العمود نفسه في اليوم الجديد. */
export function moveToDate(t, id, date, { reopen = false } = {}) {
  const task = must(t, id);
  if (task.date === date) return task;
  const column = t.get('columns', task.columnId);
  if (column?.role === 'done') {
    if (!reopen) throw new UserError('error.doneMove');
    const back = t.get('columns', task.prevColumnId);
    return placeTask(t, id, { date, columnId: back && back.id !== 'later' && back.role !== 'done' ? back.id : todoColumn(t).id });
  }
  return placeTask(t, id, { date, columnId: isLater(task) ? todoColumn(t).id : column?.id ?? todoColumn(t).id });
}

/** ترحيل مجموعة مع حفظ ترتيبها النسبي. */
export function rollover(t, ids, date) {
  const order = new Map(columnsOf(t).map((c, i) => [c.id, i]));
  const tasks = ids.map((id) => must(t, id))
    .filter((x) => t.get('columns', x.columnId)?.role !== 'done' && x.date && x.date !== date)
    .sort((a, b) => order.get(a.columnId) - order.get(b.columnId) || byRank(a, b));
  tasks.forEach((x) => moveToDate(t, x.id, date));
  return tasks.length;
}

/** تحريك خطوة واحدة بين البطاقات الظاهرة. */
export function nudge(t, id, step, visibleIds) {
  const i = visibleIds.indexOf(id);
  const other = visibleIds[i + step];
  if (i === -1 || !other) return false;
  const task = must(t, id);
  placeTask(t, id, { columnId: task.columnId, ...(step < 0 ? { beforeId: other } : { afterId: other }) });
  return true;
}

const freshSteps = (steps) => steps.map((s) => ({ id: newId(), text: s.text, done: false }));

/** نسخة مستقلة: معرّف جديد، بلا إنجاز ولا وقت مسجّل. */
export function copyTask(t, id, date) {
  const task = must(t, id);
  const column = t.get('columns', task.columnId);
  const columnId = column && !(date && isLater(task)) && column.role !== 'done' ? column.id : todoColumn(t).id;
  const copy = addTask(t, {
    title: task.title.slice(0, TITLE_MAX), date, columnId,
    description: task.description, labels: [...task.labels], projectId: task.projectId,
    priority: task.priority, estimate: task.estimate,
    due: task.due && (!date || task.due.date >= date) ? task.due : null, reminder: task.reminder,
    checklist: freshSteps(task.checklist), links: task.links.map((l) => ({ ...l, id: newId() })),
    cover: task.cover,
  });
  if (copy.title !== task.title) t.patch('tasks', copy.id, { title: task.title });
  return t.get('tasks', copy.id);
}

export function archiveTasks(t, ids) {
  for (const id of ids) {
    const task = must(t, id);
    if (task.archivedAt || task.deletedAt) continue;
    dropPin(t, task, 'archive');
    t.event('archive', t.patch('tasks', id, { archivedAt: t.iso }));
  }
}

export function trashTasks(t, ids) {
  for (const id of ids) {
    const task = must(t, id);
    if (task.deletedAt) continue;
    dropPin(t, task, 'delete');
    t.event('delete', t.patch('tasks', id, { deletedAt: t.iso }));
  }
}

/** استعادة من الأرشيف أو السلة إلى الموضع السابق، أو إلى وجهة بديلة. */
export function restoreTasks(t, ids, fallback = {}) {
  for (const id of ids) {
    const task = must(t, id);
    const fields = task.deletedAt ? { deletedAt: null } : { archivedAt: null };
    t.patch('tasks', id, fields);
    if (task.date && !t.get('columns', task.columnId)) {
      const target = t.get('columns', fallback.columnId) ?? todoColumn(t);
      placeTask(t, id, { date: fallback.date ?? task.date, columnId: target.id });
    } else if (fallback.date && fallback.date !== task.date) {
      const column = t.get('columns', fallback.columnId ?? task.columnId);
      placeTask(t, id, { date: fallback.date, columnId: column?.id });
    }
    t.event('restore', t.get('tasks', id));
  }
}

/** حذف نهائي. يترك أثراً في السلسلة حتى لا تتولّد النسخة المتكررة من جديد. */
export function purgeTasks(t, ids) {
  for (const id of ids) {
    const task = must(t, id);
    if (!task.deletedAt) throw new UserError('error.purge');
    const series = task.seriesId && t.get('series', task.seriesId);
    if (series && !series.skipped.includes(task.seriesDate)) {
      t.patch('series', series.id, { skipped: [...series.skipped, task.seriesDate] });
    }
    t.delete('tasks', id);
    t.purged.add(id);
    if (task.cover?.type === 'image'
      && !t.all('tasks').some((x) => x.cover?.imageId === task.cover.imageId)
      && !t.all('templates').some((x) => x.fields.cover?.imageId === task.cover.imageId)) {
      t.delete('images', task.cover.imageId, { id: task.cover.imageId });
    }
  }
}

export function pinTask(t, id, replaceId = null) {
  const task = must(t, id);
  if (!task.date || t.get('columns', task.columnId)?.role === 'done') throw new UserError('error.pinActive');
  const pins = (t.get('days', task.date)?.pins ?? []).filter((p) => p !== replaceId);
  if (pins.includes(id)) return true;
  if (pins.length >= PIN_LIMIT) return false;
  if (replaceId) t.event('unpin', must(t, replaceId), { reason: 'replace' });
  t.put('days', { ...(t.get('days', task.date) ?? { id: task.date }), pins: [...pins, id] });
  t.event('pin', task);
  return true;
}

export function unpinTask(t, id) { dropPin(t, must(t, id), 'manual'); }
