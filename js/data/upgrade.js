// Shared by the versionchange transaction and validated backup imports.
// Deliberately deterministic so that merging an older export twice is a no-op.
import { hash } from '../core/ids.js';
import { DEFAULT_COLUMNS, isLater } from '../core/schema.js';
import { byRank, rankBetween } from '../core/rank.js';

export function upgradeLater(data) {
  const columns = [];
  function restore(id) {
    const column = { ...DEFAULT_COLUMNS.find((c) => c.id === id), createdAt: '' };
    columns.push(column);
    return column;
  }
  const later = data.columns.find((c) => c.id === 'later') ?? restore('later');
  if (!data.columns.some((c) => c.id !== 'later' && c.role !== 'done')) restore('todo');
  const tasks = [], events = [], days = [];
  const backlog = data.tasks.filter(isLater);
  const ids = new Set(backlog.map((x) => x.id));
  let rank = backlog.filter((x) => !x.date).sort(byRank).at(-1)?.rank ?? null;
  for (const task of backlog.filter((x) => x.date).sort((a, b) =>
    a.date === b.date ? byRank(a, b) : a.date < b.date ? -1 : 1)) {
    rank = rankBetween(rank, null);
    tasks.push({ ...task, date: null, rank });
    events.push({
      id: 'later-v2:' + (task.id.length > 165 ? task.id.slice(0, 120) + '.' + hash(task.id) : task.id) + ':' + task.date, taskId: task.id,
      type: 'globalize', at: task.updatedAt, on: task.date, seq: 0,
      from: { date: task.date, columnId: 'later', rank: task.rank },
      to: { date: null, columnId: 'later', rank },
      snapshot: { title: task.title, columnId: 'later', columnName: later.name, columnRenamed: later.renamed ?? false },
    });
  }
  for (const day of data.days) {
    const pins = day.pins.filter((id) => !ids.has(id));
    if (pins.length !== day.pins.length) days.push({ ...day, pins });
  }
  return { columns, tasks, events, days };
}

export function upgradeDatabase(tx) {
  const data = {};
  for (const name of ['columns', 'tasks', 'days']) {
    const req = tx.objectStore(name).getAll();
    req.onsuccess = () => {
      data[name] = req.result;
      if (Object.keys(data).length !== 3) return;
      for (const [store, rows] of Object.entries(upgradeLater(data))) {
        for (const row of rows) {
          const target = tx.objectStore(store);
          if (store === 'events' || store === 'columns') target.add(row);
          else target.put(row);
        }
      }
    };
  }
}
