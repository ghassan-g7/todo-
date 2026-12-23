import test from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './harness.mjs';
import * as T from '../../js/app/tasks.js';
import * as C from '../../js/app/columns.js';
import * as Q from '../../js/core/query.js';

const TUE = '2026-11-10', WED = '2026-11-11', THU = '2026-11-12';
const add = (m, title, date = TUE, columnId = 'todo', extra = {}) => m.run((t) => T.addTask(t, { title, date, columnId, ...extra })).id;
const names = (m, date, col) => Q.board(m.state, date).find((c) => c.column.id === col).tasks.map((x) => x.title);

test('العنوان مطلوب ويُحذف الفراغ الطرفي ويُحفظ النص كما هو', () => {
  const m = memory();
  assert.throws(() => add(m, '   '), /العنوان|عنوان/);
  assert.throws(() => add(m, 'س'.repeat(201)));
  const id = add(m, '  قال "مرحبًا" & <b>Hello</b> \'x\'  ');
  assert.equal(m.task(id).title, 'قال "مرحبًا" & <b>Hello</b> \'x\'');
});

test('السيناريو المرجعي: ترحيل ثم إنجاز ثم تراجع', () => {
  const m = memory();
  const id = add(m, 'تصميم الواجهة', TUE, 'todo', { due: { date: TUE, time: null }, checklist: [{ id: '1', text: 'أ', done: true }, { id: '2', text: 'ب', done: false }] });
  m.run((t) => T.placeTask(t, id, { columnId: 'doing' }));
  m.run((t) => T.moveToDate(t, id, WED));
  assert.equal(Q.dayTasks(m.state, TUE).length, 0);
  assert.deepEqual(names(m, WED, 'doing'), ['تصميم الواجهة']);
  assert.deepEqual(m.task(id).due, { date: TUE, time: null });
  const [entry] = Q.movedAway(m.state, TUE);
  assert.equal(entry.to.date, WED);
  assert.equal(entry.snapshot.columnName, 'قيد التنفيذ');
  assert.deepEqual(entry.snapshot.steps, [1, 2]);

  const move = m.op;
  m.now = new Date(2026, 10, 11, 10);
  m.run((t) => T.toggleDone(t, id));
  assert.equal(Q.stats(m.state, WED, WED).completed.length, 1);
  assert.equal(Q.stats(m.state, TUE, TUE).completed.length, 0);

  m.undo(); // الإنجاز
  assert.equal(m.task(id).columnId, 'doing');
  m.undo(move);
  assert.equal(m.task(id).date, TUE);
  assert.equal(Q.movedAway(m.state, TUE).length, 0);
  assert.equal(m.state.tasks.size, 1);
});

test('العودة إلى يوم سابق تعرض بطاقة واحدة وتحفظ سجل كل نقل', () => {
  const m = memory();
  const id = add(m, 'أ');
  for (const d of [WED, THU, TUE]) m.run((t) => T.moveToDate(t, id, d));
  assert.equal(Q.dayTasks(m.state, TUE).length, 1);
  assert.equal(Q.movedAway(m.state, TUE).length, 0);
  assert.equal(Q.movedAway(m.state, WED).length, 1);
  assert.equal(m.eventTypes(id).filter((x) => x === 'move').length, 3);
  m.run((t) => T.moveToDate(t, id, TUE));
  assert.equal(m.op.changes.length, 0, 'اختيار التاريخ نفسه لا يكتب شيئاً');
});

test('الإنجاز بالسحب أو بالزر يُحسب مرة واحدة ويعيد المرحلة السابقة', () => {
  const m = memory();
  const id = add(m, 'أ', TUE, 'doing');
  m.run((t) => T.placeTask(t, id, { columnId: 'done' }));
  assert.equal(m.task(id).completedOn, TUE);
  m.run((t) => T.toggleDone(t, id));
  assert.equal(m.task(id).columnId, 'doing');
  assert.equal(m.task(id).completedAt, null);
  assert.equal(Q.stats(m.state, TUE, TUE).completed.length, 0);
  m.run((t) => T.toggleDone(t, id));
  assert.equal(Q.stats(m.state, TUE, TUE).completed.length, 1);
  assert.deepEqual(m.eventTypes(id), ['create', 'complete', 'reopen', 'complete']);
});

test('المهمة المنجزة لا تُنقل إلا بعد إعادة فتحها', () => {
  const m = memory();
  const id = add(m, 'أ', TUE, 'doing');
  m.run((t) => T.toggleDone(t, id));
  assert.throws(() => m.run((t) => T.moveToDate(t, id, WED)));
  m.run((t) => T.moveToDate(t, id, WED, { reopen: true }));
  assert.equal(m.task(id).columnId, 'doing');
  assert.equal(m.task(id).completedAt, null);
  assert.ok(m.eventTypes(id).includes('complete') && m.eventTypes(id).includes('reopen'));
});

test('إعادة الترتيب مع بطاقات مخفية تحفظ ترتيبها النسبي', () => {
  const m = memory();
  const ids = Object.fromEntries(['أ', 'خ١', 'ب', 'خ٢', 'ج'].map((n) => [n, add(m, n)]));
  m.run((t) => T.placeTask(t, ids['ج'], { columnId: 'todo', beforeId: ids['ب'], afterId: ids['أ'] }));
  assert.deepEqual(names(m, TUE, 'todo'), ['أ', 'ج', 'خ١', 'ب', 'خ٢']);
  m.run((t) => T.nudge(t, ids['ج'], 1, [ids['أ'], ids['ج'], ids['ب']]));
  assert.deepEqual(names(m, TUE, 'todo'), ['أ', 'خ١', 'ب', 'ج', 'خ٢']);
  assert.equal(m.run((t) => T.nudge(t, ids['أ'], -1, [ids['أ'], ids['ب']])), false);
});

test('رتب متساوية بعد دمج: الإدراج بينها يعيد الترقيم دون تغيير الترتيب', () => {
  const m = memory();
  const [a, b, c] = ['أ', 'ب', 'ج'].map((n) => add(m, n));
  m.run((t) => { t.patch('tasks', a, { rank: 'a5', createdAt: '2026-01-01T00:00:00Z' }); t.patch('tasks', b, { rank: 'a5', createdAt: '2026-01-02T00:00:00Z' }); });
  m.run((t) => T.placeTask(t, c, { columnId: 'todo', afterId: a }));
  assert.deepEqual(names(m, TUE, 'todo'), ['أ', 'ج', 'ب']);
});

test('الترحيل يحفظ الترتيب ويترك المنجز', () => {
  const m = memory();
  const a = add(m, 'أ'), b = add(m, 'ب', TUE, 'doing'), c = add(m, 'ج'), d = add(m, 'د');
  m.run((t) => T.toggleDone(t, d));
  assert.equal(m.run((t) => T.rollover(t, [c, a, d], WED)), 2);
  assert.deepEqual(names(m, WED, 'todo'), ['أ', 'ج']);
  assert.deepEqual(Q.dayTasks(m.state, TUE).map((x) => x.id).sort(), [b, d].sort());
});

test('حذف المنجزة ثم إضافة مهمة ثم التراجع (خلل النسخة السابقة)', () => {
  const m = memory();
  const a = add(m, 'أ'), b = add(m, 'ب'), other = add(m, 'غدًا', WED);
  m.run((t) => T.toggleDone(t, b));
  m.run((t) => T.trashTasks(t, [b]));
  const deletion = m.op;
  const fresh = add(m, 'جديدة');
  m.undo(deletion);
  assert.deepEqual(Q.dayTasks(m.state, TUE).map((x) => x.id).sort(), [a, b, fresh].sort());
  assert.equal(m.task(b).columnId, 'done');
  assert.equal(m.task(other).deletedAt, null);
});

test('التراجع لا يمحو تعديلاً لاحقاً على البطاقة نفسها', () => {
  const m = memory();
  const id = add(m, 'أ');
  m.run((t) => T.moveToDate(t, id, WED));
  const move = m.op;
  m.run((t) => T.updateTask(t, id, { title: 'عنوان جديد' }));
  m.undo(move);
  assert.equal(m.task(id).date, TUE);
  assert.equal(m.task(id).title, 'عنوان جديد');
});

test('النسخ مستقل ويبدأ من الصفر', () => {
  const m = memory();
  const id = add(m, 'أ', TUE, 'todo', { checklist: [1, 2, 3, 4].map((n) => ({ id: `${n}`, text: `${n}`, done: n < 3 })) });
  m.run((t) => T.moveToDate(t, id, WED));
  assert.deepEqual(Q.steps(m.task(id)), [2, 4]);
  const copy = m.run((t) => T.copyTask(t, id, THU));
  assert.notEqual(copy.id, id);
  assert.deepEqual(Q.steps(copy), [0, 4]);
  assert.deepEqual(Q.steps(m.task(id)), [2, 4]);
  assert.ok(copy.checklist.every((s) => !m.task(id).checklist.some((x) => x.id === s.id)));
});

test('التثبيت: ثلاث كحد أقصى مع استبدال، ويزول بالإنجاز والترحيل', () => {
  const m = memory();
  const ids = ['أ', 'ب', 'ج', 'د'].map((n) => add(m, n));
  ids.slice(0, 3).forEach((id) => assert.equal(m.run((t) => T.pinTask(t, id)), true));
  assert.equal(m.run((t) => T.pinTask(t, ids[3])), false);
  assert.equal(m.run((t) => T.pinTask(t, ids[3], ids[0])), true);
  m.run((t) => T.toggleDone(t, ids[1]));
  m.run((t) => T.moveToDate(t, ids[2], WED));
  assert.deepEqual(Q.pinsOn(m.state, TUE).map((x) => x.id), [ids[3]]);
  assert.ok(m.eventTypes(ids[1]).includes('pin') && m.eventTypes(ids[1]).includes('unpin'));
});

test('الأرشيف والسلة والحذف النهائي عمليات منفصلة', () => {
  const m = memory();
  const a = add(m, 'أ'), b = add(m, 'ب');
  m.run((t) => T.toggleDone(t, a));
  m.run((t) => T.archiveTasks(t, [a]));
  assert.equal(Q.board(m.state, TUE).find((c) => c.column.id === 'done').total, 0);
  assert.equal(Q.stats(m.state, TUE, TUE).completed.length, 1, 'الأرشفة لا تمحو الإنجاز');
  assert.throws(() => m.run((t) => T.purgeTasks(t, [b])));
  m.run((t) => T.trashTasks(t, [b]));
  m.run((t) => T.restoreTasks(t, [a, b]));
  assert.equal(Q.dayTasks(m.state, TUE).length, 2);
  m.run((t) => T.trashTasks(t, [b]));
  m.run((t) => T.purgeTasks(t, [b]));
  assert.equal(m.task(b), undefined);
  assert.equal(m.eventTypes(b).length, 0);
});

test('الأعمدة: حماية عمود الإنجاز ونقل بطاقات كل الأيام عند الحذف', () => {
  const m = memory();
  const col = m.run((t) => C.addColumn(t, { name: 'مراجعة' }));
  const a = add(m, 'أ', TUE, col.id), b = add(m, 'ب', WED, col.id);
  assert.deepEqual(m.run((t) => C.columnImpact(t, col.id)), { total: 2, live: 2, days: 2 });
  assert.throws(() => m.run((t) => C.deleteColumn(t, 'done', 'todo')));
  assert.throws(() => m.run((t) => C.deleteColumn(t, col.id, null)));
  assert.throws(() => m.run((t) => C.deleteColumn(t, col.id, 'done')));
  m.run((t) => C.deleteColumn(t, col.id, 'todo'));
  assert.deepEqual([m.task(a).columnId, m.task(b).columnId], ['todo', 'todo']);
  m.run((t) => C.renameColumn(t, 'done', 'خلصت'));
  m.run((t) => T.toggleDone(t, a));
  assert.equal(m.task(a).columnId, 'done');
  m.run((t) => C.shiftColumn(t, 'done', -1));
  assert.deepEqual(Q.columns(m.state).map((c) => c.id), ['later', 'todo', 'done', 'doing']);
});

test('البحث: كل الفئات معاً، وأي قيمة داخل الفئة', () => {
  const m = memory();
  m.run((t) => { t.put('labels', { id: 'L1', name: 'دراسة', color: 'purple' }); t.put('labels', { id: 'L2', name: 'مالية', color: 'blue' }); });
  add(m, 'مراجعة المحاضرة', TUE, 'todo', { labels: ['L1'], priority: 'high', due: { date: '2026-11-09', time: null } });
  add(m, 'دفع الفاتورة', WED, 'done', { labels: ['L2'], priority: 'low' });
  add(m, 'قراءة', THU, 'todo', { labels: ['L1'], checklist: [{ id: 'x', text: 'فصل المحاضره', done: false }] });
  const find = (f, o) => Q.search(m.state, { ...Q.NO_FILTERS, ...f }, o).map((x) => x.title).sort();
  assert.deepEqual(find({ text: 'المحاضرة' }), ['قراءة', 'مراجعة المحاضرة'].sort());
  assert.deepEqual(find({ label: ['L1', 'L2'], priority: ['high', 'low'] }), ['دفع الفاتورة', 'مراجعة المحاضرة'].sort());
  assert.deepEqual(find({ label: ['L1'], priority: ['low'] }), []);
  assert.deepEqual(find({ text: 'مالية' }), ['دفع الفاتورة']);
  assert.deepEqual(find({ label: ['L1'] }, { date: TUE }), ['مراجعة المحاضرة']);
  assert.equal(Q.isOverdue(m.state, [...m.state.tasks.values()][0], new Date(2026, 10, 10, 1)), true);
});

test('السلسلة اليومية: قبل أول إنجاز اليوم تُعرض سلسلة الأمس', () => {
  const m = memory();
  const ids = ['أ', 'ب', 'ج'].map((n) => add(m, n));
  m.now = new Date(2026, 10, 8, 9); m.run((t) => T.toggleDone(t, ids[0]));
  m.now = new Date(2026, 10, 9, 9); m.run((t) => T.toggleDone(t, ids[1]));
  assert.equal(Q.streak(m.state, TUE), 2);
  m.now = new Date(2026, 10, 10, 9); m.run((t) => T.toggleDone(t, ids[2]));
  assert.equal(Q.streak(m.state, TUE), 3);
  assert.equal(Q.streak(m.state, THU), 0);
});
