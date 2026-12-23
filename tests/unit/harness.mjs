import { DEFAULT_COLUMNS, DEFAULT_PREFS } from '../../js/core/schema.js';
import { Mutation, revert, State } from '../../js/core/state.js';

/** مخزن في الذاكرة بدلالات Store نفسها، مع حفظ كل السجلات بما فيها الأحداث. */
export function memory(now = new Date(2026, 10, 10, 12)) {
  const state = new State();
  state.load({ columns: DEFAULT_COLUMNS, meta: [DEFAULT_PREFS] });
  const events = new Map();
  const images = new Map();
  const api = {
    state, events, images, now,
    run(fn) {
      const t = new Mutation(state, api.now);
      const value = fn(t);
      const changes = t.list;
      state.apply(changes);
      for (const c of changes) {
        const map = c.store === 'events' ? events : c.store === 'images' ? images : null;
        if (map) { if (c.after) map.set(c.id, c.after); else map.delete(c.id); }
      }
      if (t.purged.size) {
        state.forgetMovesOf(t.purged);
        for (const e of [...events.values()]) if (t.purged.has(e.taskId)) events.delete(e.id);
      }
      api.op = { id: t.opId, changes };
      return value;
    },
    undo(op = api.op) { api.run((t) => revert(t, op)); },
    task: (id) => state.tasks.get(id),
    eventTypes: (id) => [...events.values()].filter((e) => e.taskId === id && !e.undone).map((e) => e.type),
    dump: () => ({
      ...Object.fromEntries(['tasks', 'columns', 'labels', 'projects', 'series', 'templates', 'days', 'sessions', 'meta'].map((s) => [s, [...state[s].values()]])),
      events: [...events.values()], images: [...images.values()],
    }),
  };
  return api;
}
