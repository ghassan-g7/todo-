// الحالة في الذاكرة + كائن التعديل الذرّي. لا يعرف شيئاً عن المتصفح أو التخزين.
import { MEMORY_STORES } from './schema.js';
import { newId } from './ids.js';
import { toKey } from './dates.js';

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** ترتيب الأحداث زمنياً، وأحداث العملية الواحدة حسب تسلسلها. */
export const byTime = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a.seq ?? 0) - (b.seq ?? 0));
const taskBucket = (x) => x.date ?? (x.columnId === 'later' ? 'later' : 'inbox');

export const occurrenceKey = (seriesId, date) => `${seriesId}@${date}`;

export class State {
  constructor() { this.reset(); }

  reset() {
    for (const name of MEMORY_STORES) this[name] = new Map();
    this.moves = new Map();       // أحداث النقل بين الأيام
    this.byDate = new Map();      // تاريخ ← معرّفات
    this.byOccurrence = new Map(); // سلسلة@تاريخ أصلي ← معرّف
    this.movesFrom = new Map();   // يوم المصدر ← معرّفات أحداث
  }

  load(data) {
    this.reset();
    for (const name of MEMORY_STORES) for (const rec of data[name] ?? []) this.set(name, rec);
    for (const ev of data.events ?? []) this.set('events', ev);
  }

  #index(map, key, id, add) {
    if (key == null) return;
    if (add) {
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(id);
    } else {
      const set = map.get(key);
      set?.delete(id);
      if (set?.size === 0) map.delete(key);
    }
  }

  #track(name, rec, add) {
    if (name === 'tasks') {
      this.#index(this.byDate, taskBucket(rec), rec.id, add);
      if (rec.seriesId) {
        const key = occurrenceKey(rec.seriesId, rec.seriesDate);
        if (add) this.byOccurrence.set(key, rec.id);
        else if (this.byOccurrence.get(key) === rec.id) this.byOccurrence.delete(key);
      }
    } else if (name === 'events') {
      this.#index(this.movesFrom, rec.from?.date, rec.id, add);
    }
  }

  set(name, rec) {
    if (name === 'images') return;
    if (name === 'events' && rec.type !== 'move') return;
    const map = name === 'events' ? this.moves : this[name];
    const old = map.get(rec.id);
    if (old) this.#track(name, old, false);
    map.set(rec.id, rec);
    this.#track(name, rec, true);
  }

  remove(name, id) {
    if (name === 'images') return;
    const map = name === 'events' ? this.moves : this[name];
    const old = map.get(id);
    if (!old) return;
    this.#track(name, old, false);
    map.delete(id);
  }

  tasksOn(date) {
    const ids = this.byDate.get(date ?? 'inbox');
    return ids ? Array.from(ids, (id) => this.tasks.get(id)) : [];
  }

  apply(changes) {
    for (const { store, id, after } of changes) {
      if (after) this.set(store, after); else this.remove(store, id);
    }
  }

  forgetMovesOf(taskIds) {
    for (const ev of [...this.moves.values()]) if (taskIds.has(ev.taskId)) this.remove('events', ev.id);
  }
}

/** مجموعة تغييرات تُكتب كلها أو لا يُكتب منها شيء. */
export class Mutation {
  constructor(state, now = new Date()) {
    this.state = state;
    this.now = now;
    this.iso = now.toISOString();
    this.today = toKey(now);
    this.opId = newId();
    this.changes = new Map();
    this.purged = new Set(); // مهام يُحذف سجلها معها نهائياً
    this.seq = 0; // ترتيب أحداث العملية الواحدة، فلها التوقيت نفسه
  }

  #key(store, id) { return `${store}\n${id}`; }

  get(store, id) {
    const change = this.changes.get(this.#key(store, id));
    if (change) return change.after;
    return (store === 'events' ? this.state.moves : this.state[store])?.get(id) ?? null;
  }

  all(store) {
    const out = [];
    for (const rec of this.state[store].values()) {
      const change = this.changes.get(this.#key(store, rec.id));
      if (!change) out.push(rec);
    }
    for (const change of this.changes.values()) {
      if (change.store === store && change.after) out.push(change.after);
    }
    return out;
  }

  tasksOn(date) {
    const out = this.state.tasksOn(date).filter((t) => !this.changes.has(this.#key('tasks', t.id)));
    for (const { store, after } of this.changes.values()) {
      if (store === 'tasks' && after && taskBucket(after) === (date ?? 'inbox')) out.push(after);
    }
    return out;
  }

  occurrence(seriesId, date) {
    const key = occurrenceKey(seriesId, date);
    const id = this.state.byOccurrence.get(key);
    const known = id && this.get('tasks', id);
    if (known) return known;
    return this.get('tasks', key);
  }

  #record(store, id, after, before) {
    const key = this.#key(store, id);
    const prior = this.changes.get(key);
    const origin = prior ? prior.before : before !== undefined ? before : this.get(store, id);
    if (!origin && !after) this.changes.delete(key);
    else this.changes.set(key, { store, id, before: origin, after });
  }

  put(store, rec) {
    const before = this.get(store, rec.id);
    const next = { ...rec };
    if (store === 'tasks') {
      next.rev = (before?.rev ?? 0) + 1;
      next.updatedAt = this.iso;
      next.createdAt ??= this.iso;
    }
    this.#record(store, next.id, next);
    return next;
  }

  patch(store, id, fields) {
    const before = this.get(store, id);
    if (!before) return null;
    if (Object.keys(fields).every((k) => same(before[k], fields[k]))) return before;
    return this.put(store, { ...before, ...fields });
  }

  delete(store, id, before) { this.#record(store, id, null, before); }

  /** كتابة سجل ليس محمّلاً في الذاكرة (صورة أو حدث) مع نسخته السابقة إن عُرفت. */
  putRaw(store, rec, before = null) { this.#record(store, rec.id, rec, before); }

  event(type, task, extra = {}) {
    const column = task.columnId ? this.get('columns', task.columnId) : null;
    const ev = {
      id: newId(), opId: this.opId, seq: this.seq++, taskId: task.id, type,
      at: this.iso, on: this.today, from: null, to: null,
      snapshot: {
        title: task.title,
        columnId: task.columnId,
        columnName: column?.name ?? null,
        ...(column?.renamed && { columnRenamed: true }),
        color: column?.color ?? null,
        done: column?.role === 'done',
        steps: task.checklist.length ? [task.checklist.filter((i) => i.done).length, task.checklist.length] : null,
      },
      ...extra,
    };
    this.#record('events', ev.id, ev, null);
    return ev;
  }

  get list() {
    return [...this.changes.values()].filter((c) => !same(c.before, c.after));
  }
}

/** نسخ سلسلة أُلغي إنشاؤها: غير المعدّلة تُزال، والمعدّلة تصبح مهام مستقلة. */
function dropOccurrences(t, seriesId) {
  for (const task of t.all('tasks')) {
    if (task.seriesId !== seriesId) continue;
    if (task.id === occurrenceKey(seriesId, task.seriesDate) && task.rev === 1) t.delete('tasks', task.id);
    else t.patch('tasks', task.id, { seriesId: null, seriesDate: null });
  }
}

const GROUPS = [
  ['date', 'columnId', 'rank', 'prevColumnId', 'completedAt', 'completedOn', 'completionUnknown'],
];

/**
 * عكس عملية واحدة فقط: كل حقل غيّرته العملية يعود إلى قيمته السابقة
 * ما لم يكن المستخدم قد غيّره بعدها. الإضافات اللاحقة لا تُمس.
 * أحداث العملية نفسها تبقى معلّمة، والأحداث التي استوردتها من ملف تُزال، فيمكن استيرادها من جديد.
 */
export function revert(t, op) {
  for (const { store, id, before, after } of op.changes) {
    if (store === 'events') {
      if (after && !before) { if (after.opId === op.id) t.putRaw('events', { ...after, undone: true }, after); else t.delete('events', id, after); }
      continue;
    }
    if (store === 'images') {
      if (before) t.putRaw('images', before, after); else t.delete('images', id, after);
      continue;
    }
    const current = t.get(store, id);
    if (!before) {
      if (!current) continue;
      if (store === 'tasks' && current.rev !== after.rev) t.patch('tasks', id, { deletedAt: t.iso });
      else t.delete(store, id);
      if (store === 'series') dropOccurrences(t, id);
      continue;
    }
    if (!after) {
      if (!current) t.put(store, before);
      continue;
    }
    if (!current) continue;

    const next = { ...current };
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    keys.delete('rev');
    keys.delete('updatedAt');
    if (store === 'tasks') {
      for (const group of GROUPS) {
        if (group.every((k) => same(current[k], after[k]))) for (const k of group) next[k] = before[k];
        group.forEach((k) => keys.delete(k));
      }
    }
    for (const k of keys) {
      if (!same(before[k], after[k]) && same(current[k], after[k])) next[k] = before[k];
    }
    if (!same(next, current)) t.put(store, next);
  }
}
