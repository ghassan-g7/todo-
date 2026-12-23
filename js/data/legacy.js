// ترحيل القائمة القديمة (localStorage.todoTasks). المصدر لا يُعدّل ولا يُحذف أبداً.
import { hash } from '../core/ids.js';
import { emptyTask } from '../core/schema.js';
import { rankBetween } from '../core/rank.js';
import { doneColumn, lane, todoColumn } from '../app/tasks.js';

export const LEGACY_KEY = 'todoTasks';

export function readLegacy(storage = globalThis.localStorage) {
  try { return storage.getItem(LEGACY_KEY); } catch { return null; }
}

/**
 * يفحص النص الخام دون كتابة. المعرّفات المولّدة مشتقة من المحتوى والموضع،
 * لذلك تعطي إعادة المحاولة المعرّفات نفسها ولا تتكرر المهام.
 */
export function parseLegacy(raw) {
  if (raw == null || raw === '') return { ok: true, items: [], skipped: 0 };
  let list;
  try { list = JSON.parse(raw); } catch { return { ok: false, items: [], skipped: 0 }; }
  if (!Array.isArray(list)) return { ok: false, items: [], skipped: 0 };

  const seen = new Set();
  const items = [];
  let skipped = 0;
  list.forEach((rec, index) => {
    if (!rec || typeof rec !== 'object' || typeof rec.text !== 'string' || !rec.text.trim()) { skipped++; return; }
    const given = (typeof rec.id === 'string' && rec.id.trim()) || typeof rec.id === 'number' ? String(rec.id) : null;
    let id = given;
    if (!id || seen.has(id)) id = `legacy-${hash(`${index}|${given ?? ''}|${rec.text}|${rec.createdAt ?? ''}`)}`;
    seen.add(id);
    const time = typeof rec.createdAt === 'number' || typeof rec.createdAt === 'string' ? new Date(rec.createdAt) : null;
    const created = time && !Number.isNaN(time.getTime()) && time.getTime() > 0 ? time.toISOString() : null;
    items.push({ id, text: rec.text, done: rec.done === true, createdAt: created });
  });
  return { ok: true, items, skipped };
}

/** يستورد ما لم يُستورد من قبل ويكتب علامة النجاح في المعاملة نفسها. */
export function importLegacy(t, raw, items, date) {
  const marker = t.get('meta', 'legacy');
  const known = new Set(marker?.importedIds ?? []);
  const fresh = items.filter((x) => !known.has(x.id) && !t.get('tasks', x.id));
  const targets = { open: todoColumn(t), done: doneColumn(t) };
  const last = {
    open: lane(t, date, targets.open.id).at(-1)?.rank ?? null,
    done: lane(t, date, targets.done.id).at(-1)?.rank ?? null,
  };
  for (const item of fresh) {
    const kind = item.done ? 'done' : 'open';
    last[kind] = rankBetween(last[kind], null);
    const task = t.put('tasks', {
      ...emptyTask(), id: item.id, title: item.text, date,
      columnId: targets[kind].id, rank: last[kind],
      prevColumnId: item.done ? targets.open.id : null,
      createdAt: item.createdAt ?? t.iso,
      completionUnknown: item.done, // وقت الإنجاز غير معروف، فلا يُحسب ضمن إنجاز اليوم
    });
    t.event('import', task, { to: { date, columnId: task.columnId, rank: task.rank } });
  }
  t.put('meta', {
    id: 'legacy', status: 'done', at: t.iso, raw,
    importedIds: [...known, ...fresh.map((x) => x.id)],
  });
  return fresh;
}

export const deferLegacy = (t) => t.put('meta', { ...(t.get('meta', 'legacy') ?? {}), id: 'legacy', status: 'deferred', at: t.iso });

/** عناصر في المصدر لم تُستورد بعد (مثلاً أُضيفت بعد الرجوع للنسخة القديمة). */
export function pendingLegacy(state, raw) {
  const parsed = parseLegacy(raw);
  const known = new Set(state.meta.get('legacy')?.importedIds ?? []);
  return { ...parsed, items: parsed.items.filter((x) => !known.has(x.id) && !state.tasks.has(x.id)) };
}

/** تحقّق بعد الكتابة: العدد والمعرّف والنص وحالة الإنجاز. */
export function verifyLegacy(state, items) {
  return items.every((x) => {
    const task = state.tasks.get(x.id);
    return task && task.title === x.text && (state.columns.get(task.columnId)?.role === 'done') === x.done;
  });
}
