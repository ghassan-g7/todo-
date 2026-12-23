// أعمدة اللوحة: الأسماء والترتيب مشتركة بين الأيام، والبطاقات خاصة بكل يوم.
import { byRank, rankBetween } from '../core/rank.js';
import { isLive, UserError } from '../core/schema.js';
import { newId } from '../core/ids.js';
import { columnsOf, lane, placeTask } from './tasks.js';

const nameOf = (value) => {
  const name = String(value ?? '').trim();
  if (!name) throw new UserError('اكتب اسم العمود');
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
  return addColumn(t, { name: `${column.name} (نسخة)`, color: column.color, sort: column.sort, afterId: id });
}

export const renameColumn = (t, id, name) => t.patch('columns', id, { name: nameOf(name) });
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

export function moveLane(t, date, fromId, toId) {
  const cards = lane(t, date, fromId);
  cards.forEach((card) => placeTask(t, card.id, { columnId: toId }));
  return cards.length;
}

/** أثر حذف العمود على كل الأيام. */
export function columnImpact(t, id) {
  const tasks = t.all('tasks').filter((x) => x.columnId === id);
  const live = tasks.filter(isLive);
  return { total: tasks.length, live: live.length, days: new Set(live.map((x) => x.date)).size };
}

export function deleteColumn(t, id, destinationId) {
  const column = t.get('columns', id);
  if (column.role === 'done') throw new UserError('لا يمكن حذف عمود الإنجاز الوحيد');
  if (columnsOf(t).filter((c) => c.role !== 'done').length < 2) throw new UserError('يجب أن يبقى عمود واحد على الأقل للمهام المفتوحة');
  const cards = t.all('tasks').filter((x) => x.columnId === id).sort(byRank);
  if (cards.length) {
    if (!destinationId || destinationId === id || !t.get('columns', destinationId)) throw new UserError('اختر عمودًا تنتقل إليه المهام');
    // النقل إلى عمود الإنجاز هنا سيسجّل إنجازات لم تحدث
    if (t.get('columns', destinationId).role === 'done') throw new UserError('اختر عمودًا غير عمود الإنجاز');
    for (const card of cards) {
      if (isLive(card)) placeTask(t, card.id, { columnId: destinationId });
      else t.patch('tasks', card.id, { columnId: destinationId });
    }
  }
  for (const task of t.all('tasks')) if (task.prevColumnId === id) t.patch('tasks', task.id, { prevColumnId: null });
  t.delete('columns', id);
}
