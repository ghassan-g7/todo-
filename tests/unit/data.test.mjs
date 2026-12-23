import test from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './harness.mjs';
import * as T from '../../js/app/tasks.js';
import * as S from '../../js/app/series.js';
import * as F from '../../js/app/focus.js';
import * as L from '../../js/data/legacy.js';
import * as B from '../../js/data/backup.js';
import * as Q from '../../js/core/query.js';
import { occurrencesBetween } from '../../js/core/recurrence.js';

const TUE = '2026-11-10', WED = '2026-11-11';

test('التكرار الشهري يوم ٣١ عبر فبراير ثم العودة إلى ٣١', () => {
  const s = { skipped: [], segments: [{ from: '2027-01-31', rule: { freq: 'monthly', monthDay: 31, end: null }, fields: {} }] };
  assert.deepEqual(occurrencesBetween(s, '2027-01-01', '2027-06-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
});

function monthly() {
  const m = memory(new Date(2027, 0, 31, 9));
  const id = m.run((t) => { const x = T.addTask(t, { title: 'إيجار', date: '2027-01-31', columnId: 'todo', checklist: [{ id: 'a', text: 'حوّل', done: true }] }); S.startSeries(t, x, { freq: 'monthly', monthDay: 31, end: null }); return x.id; });
  const gen = (...dates) => m.run((t) => S.generate(t, dates));
  const all = () => [...m.state.tasks.values()].filter((x) => x.title.startsWith('إيجار'));
  return { m, id, gen, all };
}

test('لا تتولد نسخة منقولة أو محذوفة من جديد', () => {
  const { m, gen, all } = monthly();
  assert.equal(gen('2027-02-28', '2027-03-31'), 2);
  assert.equal(gen('2027-02-28', '2027-03-31', '2027-01-31'), 0);
  const feb = all().find((x) => x.seriesDate === '2027-02-28');
  assert.equal(feb.checklist[0].done, false);
  m.run((t) => T.moveToDate(t, feb.id, '2027-03-02'));
  assert.equal(gen('2027-02-28'), 0);
  const mar = all().find((x) => x.seriesDate === '2027-03-31');
  m.run((t) => T.trashTasks(t, [mar.id]));
  assert.equal(gen('2027-03-31'), 0);
  m.run((t) => T.purgeTasks(t, [mar.id]));
  assert.equal(gen('2027-03-31'), 0);
  assert.equal(all().filter((x) => x.seriesDate === '2027-02-28').length, 1);
});

test('هذه وما بعدها: الماضي والمنجز لا يتغيران', () => {
  const { m, id, gen, all } = monthly();
  gen('2027-02-28', '2027-03-31', '2027-04-30');
  m.run((t) => T.toggleDone(t, all().find((x) => x.seriesDate === '2027-04-30').id));
  const feb = all().find((x) => x.seriesDate === '2027-02-28');
  m.run((t) => { const x = t.patch('tasks', feb.id, { title: 'إيجار جديد' }); S.editSeriesFrom(t, x, { freq: 'monthly', monthDay: 31, end: null }); });
  const title = (d) => all().find((x) => x.seriesDate === d).title;
  assert.equal(m.task(id).title, 'إيجار');
  assert.deepEqual(['2027-02-28', '2027-03-31', '2027-04-30'].map(title), ['إيجار جديد', 'إيجار جديد', 'إيجار']);
  gen('2027-05-31');
  assert.equal(title('2027-05-31'), 'إيجار جديد');
  m.run((t) => S.stopSeriesFrom(t, t.get('tasks', all().find((x) => x.seriesDate === '2027-05-31').id), { trashCurrent: true }));
  assert.equal(gen('2027-06-30', '2027-05-31'), 0);
  assert.equal(all().filter((x) => !x.deletedAt).length, 4);
});

test('العودة بعد غياب تولّد الأيام الفائتة مرة واحدة', () => {
  const m = memory(new Date(2026, 10, 10, 9));
  m.run((t) => { const x = T.addTask(t, { title: 'رياضة', date: TUE, columnId: 'todo' }); S.startSeries(t, x, { freq: 'weekly', weekdays: [2, 4], end: null }); });
  m.now = new Date(2026, 10, 20, 9);
  m.run((t) => S.generate(t, []));
  assert.deepEqual([...m.state.tasks.values()].map((x) => x.date).sort(), ['2026-11-10', '2026-11-12', '2026-11-17', '2026-11-19']);
  m.run((t) => S.generate(t, []));
  assert.equal(m.state.tasks.size, 4);
});

const LEGACY = JSON.stringify([
  { id: 'a1', text: 'مهمة مكررة', done: false, createdAt: 1700000000000 },
  { text: 'بلا معرّف "نص"', done: false },
  { id: 'c3', text: 'مهمة مكررة', done: true, createdAt: 1700000001000 },
  { id: 'a1', text: 'معرّف مكرر', done: true },
]);

test('الترحيل القديم: حفظ العدد والنص والترتيب دون تكرار', () => {
  const m = memory();
  const { items, skipped } = L.parseLegacy(LEGACY);
  assert.equal(items.length, 4); assert.equal(skipped, 0);
  assert.deepEqual(L.parseLegacy(LEGACY).items.map((x) => x.id), items.map((x) => x.id), 'معرّفات ثابتة عند إعادة المحاولة');
  assert.equal(new Set(items.map((x) => x.id)).size, 4);
  m.run((t) => L.importLegacy(t, LEGACY, items, TUE));
  assert.ok(L.verifyLegacy(m.state, items));
  const lane = (c) => Q.board(m.state, TUE).find((x) => x.column.id === c).tasks.map((x) => x.title);
  assert.deepEqual(lane('todo'), ['مهمة مكررة', 'بلا معرّف "نص"']);
  assert.deepEqual(lane('done'), ['مهمة مكررة', 'معرّف مكرر']);
  assert.equal(Q.stats(m.state, TUE, TUE).completed.length, 0);
  assert.equal(Q.streak(m.state, TUE), 0);
  m.run((t) => L.importLegacy(t, LEGACY, items, WED));
  assert.equal(m.state.tasks.size, 4);
  assert.equal(L.pendingLegacy(m.state, LEGACY).items.length, 0);
  assert.equal(m.state.meta.get('legacy').raw, LEGACY);
});

test('بيانات قديمة غير مقروءة لا تُعامل كقائمة فارغة', () => {
  assert.equal(L.parseLegacy('{oops').ok, false);
  assert.equal(L.parseLegacy('{"a":1}').ok, false);
  const p = L.parseLegacy('[null, 5, {"text":"سليمة"}, {"text":""}]');
  assert.deepEqual([p.ok, p.items.length, p.skipped], [true, 1, 3]);
});

test('جلسة التركيز: إيقاف واستئناف وسكون وعبور منتصف الليل', () => {
  const m = memory(new Date(2026, 10, 10, 23, 50));
  const task = m.run((t) => T.addTask(t, { title: 'أ', date: TUE, columnId: 'todo' }));
  m.run((t) => F.startFocus(t, task, 25));
  assert.throws(() => m.run((t) => F.startFocus(t, task, 5)));
  m.now = new Date(2026, 10, 10, 23, 55); m.run((t) => F.pauseFocus(t));
  m.now = new Date(2026, 10, 10, 23, 57); m.run((t) => F.resumeFocus(t));
  m.now = new Date(2026, 10, 11, 0, 4);
  assert.equal(F.elapsed(F.activeSession(m.state), m.now.getTime()), 12 * 60);
  m.now = new Date(2026, 10, 11, 8); // سكون طويل: لا يتجاوز المدة المختارة
  const s = m.run((t) => F.finishFocus(t));
  assert.equal(F.elapsed(s), 25 * 60);
  assert.deepEqual([...F.focusByDay(s)], [[TUE, 8 * 60], [WED, 17 * 60]]);
  assert.equal(Q.stats(m.state, TUE, WED).focusSeconds, 25 * 60);
});

function rich() {
  const m = memory();
  m.run((t) => {
    t.put('labels', { id: 'L', name: 'دراسة', color: 'purple' });
    t.putRaw('images', { id: 'I', type: 'image/webp', bytes: Uint8Array.from([1, 2, 250]).buffer });
    const x = T.addTask(t, { title: 'أ "ب" <i>', date: TUE, columnId: 'todo', labels: ['L'], cover: { type: 'image', imageId: 'I' }, links: [{ id: 'k', label: '', url: 'https://example.com/' }] });
    S.startSeries(t, x, { freq: 'daily', end: null });
    T.moveToDate(t, x.id, WED);
  });
  return m;
}
const file = (m) => JSON.stringify(B.buildBackup(m.dump()));

test('النسخة الاحتياطية: ذهاب وعودة كاملة', () => {
  const m = rich();
  const { data } = B.parseBackup(file(m));
  assert.deepEqual([...new Uint8Array(data.images[0].bytes)], [1, 2, 250]);
  assert.deepEqual(data.tasks, m.dump().tasks);
  assert.deepEqual(data.events, m.dump().events);
  assert.deepEqual(data.series, m.dump().series);
});

test('رفض الملفات التالفة برسالة محددة', () => {
  const good = JSON.parse(file(rich()));
  const broken = (edit) => { const x = structuredClone(good); edit(x); return () => B.parseBackup(JSON.stringify(x)); };
  assert.throws(() => B.parseBackup(file(rich()).slice(0, 300)), /JSON/);
  assert.throws(() => B.parseBackup('[]'), /ليس نسخة/);
  assert.throws(broken((x) => { x.format = 99; }), /أحدث/);
  assert.throws(broken((x) => { delete x.data.events; }), /السجل/);
  assert.throws(broken((x) => { x.data.tasks[0].date = '2026-02-31'; }), /المهام/);
  assert.throws(broken((x) => { x.data.tasks[0].links[0].url = 'javascript:alert(1)'; }), /المهام/);
  assert.throws(broken((x) => { x.data.tasks[0].columnId = 'zz'; }), /عمود/);
  assert.throws(broken((x) => { x.data.images = []; }), /صورة/);
  assert.throws(broken((x) => { x.data.tasks.push(x.data.tasks[0]); }), /المهام/);
  assert.throws(broken((x) => { x.data.columns = x.data.columns.filter((c) => c.role !== 'done'); }), /عمود/);
});

test('الدمج لا يكرر ولا يستبدل بصمت', () => {
  const m = rich();
  const { data } = B.parseBackup(file(m));
  const known = () => ({ images: new Set(m.images.keys()), events: new Set(m.events.keys()) });
  assert.deepEqual(B.planMerge(m.state, data), { added: 0, same: 1, conflicts: [] });
  const id = data.tasks[0].id;
  m.run((t) => t.patch('tasks', id, { title: 'أحدث' }));
  assert.equal(B.planMerge(m.state, data).conflicts.length, 1);
  assert.equal(m.run((t) => B.mergeBackup(t, data, 'mine', known())).kept, 1);
  assert.equal(m.task(id).title, 'أحدث');
  m.run((t) => B.mergeBackup(t, data, 'both', known()));
  m.run((t) => B.mergeBackup(t, data, 'both', known()));
  assert.equal(m.state.tasks.size, 2);
  assert.equal(m.events.size, data.events.length * 2, 'للنسخة سجلها، وللأصلية سجلها');
  m.run((t) => B.mergeBackup(t, data, 'theirs', known()));
  assert.equal(m.task(id).title, 'أ "ب" <i>');
  const empty = memory();
  empty.run((t) => B.mergeBackup(t, data, 'mine', { images: new Set(), events: new Set() }));
  assert.equal(empty.state.tasks.size, 1);
  assert.equal(empty.events.size, data.events.length);
  assert.equal(empty.images.size, 1);
});
