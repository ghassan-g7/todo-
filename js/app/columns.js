// أعمدة اللوحة: الأسماء والترتيب مشتركة بين الأيام، والبطاقات خاصة بكل يوم.
import { byRank, rankBetween } from '../core/rank.js';
import { columnName, DEFAULT_COLUMNS, isLive, UserError } from '../core/schema.js';
import { newId } from '../core/ids.js';
import { tr } from '../core/i18n.js';
import { columnsOf, placeTask } from './tasks.js';

const nameOf = (value) => {
  const name = String(value ?? '').trim();
  if (!name) throw new UserError('error.columnName');
  return name.slice(0, 40);
};

export function addColumn(t, { name, color = 'blue', sort = 'manual', afterId = null }) {
  const columns = columnsOf(t);
  const i = afterId ? columns.findIndex((c) => c.id === afterId) : columns.length - 1;
  return t.put('columns', {
    id: newId(), name: nameOf(name), role: 'custom', color, sort, collapsed: false,
    createdAt: t.iso, rank: rankBetween(columns[i]?.rank ?? null, columns[i + 1]?.rank ?? null),
  });
}

/** نسخة فارغة من بنية العمود. الدور لا يُنسخ حتى يبقى عمود الإنجاز وحيداً. */
export function duplicateColumn(t, id) {
  const column = t.get('columns', id);
  return addColumn(t, { name: tr('lane.copyName', { column: columnName(column) }), color: column.color, sort: column.sort, afterId: id });
}

/** الاسم المدمج نفسه يعيد العمود إلى اسمه المترجم، وأي اسم آخر يثبت كما كُتب في كل اللغات. */
export function renameColumn(t, id, name) {
  const text = nameOf(name);
  const builtin = DEFAULT_COLUMNS.find((c) => c.id === id);
  if (builtin && text === tr(`column.${id}`)) return t.patch('columns', id, { name: builtin.name, renamed: false });
  return t.patch('columns', id, { name: text, renamed: true });
}
export const styleColumn = (t, id, fields) => t.patch('columns', id, fields);

export function shiftColumn(t, id, step) {
  const columns = columnsOf(t);
  const i = columns.findIndex((c) => c.id === id);
  const j = i + step;
  if (j < 0 || j >= columns.length) return false;
  const rest = columns.filter((c) => c.id !== id);
  t.patch('columns', id, { rank: rankBetween(rest[j - 1]?.rank ?? null, rest[j]?.rank ?? null) });
  return true;
}

export function deleteColumn(t, id, destinationId) {
  const column = t.get('columns', id);
  if (id === 'later') throw new UserError('lane.global');
  if (column.role === 'done') throw new UserError('error.doneColumn');
  if (columnsOf(t).filter((c) => c.role !== 'done' && c.id !== 'later').length < 2) throw new UserError('error.lastColumn');
  const cards = t.all('tasks').filter((x) => x.columnId === id).sort(byRank);
  if (cards.length) {
    if (!destinationId || destinationId === id || !t.get('columns', destinationId)) throw new UserError('error.destination');
    // النقل إلى عمود الإنجاز هنا سيسجّل إنجازات لم تحدث
    if (t.get('columns', destinationId).role === 'done') throw new UserError('error.destinationDone');
    for (const card of cards) {
      if (isLive(card) || destinationId === 'later') placeTask(t, card.id, { columnId: destinationId });
      else t.patch('tasks', card.id, { columnId: destinationId });
    }
  }
  for (const task of t.all('tasks')) if (task.prevColumnId === id) t.patch('tasks', task.id, { prevColumnId: null });
  t.delete('columns', id);
}
