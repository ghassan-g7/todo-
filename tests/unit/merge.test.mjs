// دمج نسخة احتياطية مع مهام مختلفة: السجل وجلسات التركيز والتثبيت تتبع المهمة الصحيحة في الخيارات الثلاثة.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './harness.mjs';
import * as T from '../../js/app/tasks.js';
import * as F from '../../js/app/focus.js';
import * as S from '../../js/app/series.js';
import * as B from '../../js/data/backup.js';
import * as Q from '../../js/core/query.js';

const TUE = '2026-11-10', WED = '2026-11-11', THU = '2026-11-12';
const POLICIES = ['mine', 'both', 'theirs'];
const at = (h, min = 0) => new Date(2026, 10, 10, h, min);

const file = (m) => B.parseBackup(JSON.stringify(B.buildBackup(m.dump()))).data;
/** جهاز استعاد هذه البيانات كاملة. */
function device(data, now) {
  const m = memory(now);
  m.state.load(data);
  for (const e of data.events) m.events.set(e.id, e);
  for (const i of data.images) m.images.set(i.id, i);
  return m;
}
const merge = (m, data, policy) => m.run((t) => B.mergeBackup(t, data, policy, { images: new Set(m.images.keys()), events: new Set(m.events.keys()) }));
const byId = (rows) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
/** كل البيانات بترتيب ثابت، للمقارنة الحرفية. */
const all = (m) => Object.fromEntries(Object.entries(m.dump()).map(([k, v]) => [k, byId(v)]));
const eventsOf = (m, id) => byId([...m.events.values()].filter((e) => e.taskId === id));
const sessionsOf = (m, id) => byId([...m.state.sessions.values()].filter((s) => s.taskId === id));
const pinsOf = (m, id) => [...m.state.days.values()].filter((d) => d.pins.includes(id)).map((d) => d.id).sort();
const related = (m, id) => ({ events: eventsOf(m, id), sessions: sessionsOf(m, id), pins: pinsOf(m, id) });
const focus = (m, task, h, minutes) => { m.now = at(h); m.run((t) => F.startFocus(t, t.get('tasks', task), minutes)); m.now = at(h, minutes); return m.run((t) => F.finishFocus(t)).id; };
const copyOf = (m, id) => [...m.state.tasks.values()].find((x) => x.id.startsWith(`${id}~`));

/**
 * مهمة مشتركة لها سجل وجلسة، ثم افترق الجهازان: هنا أُعيدت تسميتها وثُبّتت الثلاثاء وركّز عليها ١٥ دقيقة،
 * وهناك نُقلت إلى الأربعاء وثُبّتت وركّز عليها ٢٠ دقيقة. وفي الملف أيضًا مهمة جديدة لها سجل وجلسة وتثبيت.
 */
function apart() {
  const base = memory(at(8));
  const id = base.run((t) => T.addTask(t, { title: 'مشتركة', date: TUE, columnId: 'todo' })).id;
  const shared = focus(base, id, 9, 10);
  const start = file(base);

  const here = device(start, at(10));
  here.run((t) => T.pinTask(t, id));
  here.run((t) => T.placeTask(t, id, { columnId: 'doing' }));
  here.run((t) => t.patch('tasks', id, { title: 'نسختي' }));
  const mine = focus(here, id, 11, 15);

  const there = device(start, at(12));
  there.run((t) => T.moveToDate(t, id, WED));
  there.run((t) => T.pinTask(t, id));
  const theirs = focus(there, id, 13, 20);
  const extra = there.run((t) => T.addTask(t, { title: 'جديدة', date: WED, columnId: 'todo' })).id;
  there.run((t) => T.pinTask(t, extra));
  const extraFocus = focus(there, extra, 14, 5);
  return { here, there, data: file(there), id, extra, shared, mine, theirs, extraFocus };
}
const total = (m) => Q.stats(m.state, TUE, WED).focusSeconds / 60;

test('إبقاء نسختي: لا يتغير في المهمة ولا سجلها ولا جلساتها ولا تثبيتها شيء', () => {
  const { here, data, id } = apart();
  const before = { task: here.task(id), ...related(here, id) };
  const counts = merge(here, data, 'mine');
  assert.deepEqual([counts.kept, counts.added, counts.copies, counts.replaced], [1, 1, 0, 0]);
  assert.deepEqual({ task: here.task(id), ...related(here, id) }, before);
  assert.equal(copyOf(here, id), undefined);
});

test('إبقاء نسختي مع ملف كل ما فيه مختلف: لا كتابة إطلاقًا', () => {
  const { here, there, id, extra } = apart();
  there.run((t) => { T.trashTasks(t, [extra]); T.purgeTasks(t, [extra]); });
  // غلاف أُضيف هناك فقط: صورته لا تبقى يتيمة هنا
  there.run((t) => { t.putRaw('images', { id: 'cover', type: 'image/webp', bytes: Uint8Array.from([1, 2, 3]).buffer }); t.patch('tasks', id, { cover: { type: 'image', imageId: 'cover' } }); });
  const data = file(there);
  data.sessions = data.sessions.filter((s) => s.taskId === id);
  const before = all(here);
  merge(here, data, 'mine');
  assert.deepEqual(here.op.changes, []);
  assert.deepEqual(all(here), before);
  merge(here, data, 'both');
  assert.equal(here.images.size, 1, 'الصورة تصل مع النسخة التي تستخدمها');
});

test('الاحتفاظ بالنسختين: سجل الملف وجلساته وتثبيته للنسخة، والأصلية كما هي', () => {
  const { here, there, data, id, mine, shared, theirs } = apart();
  const before = { task: here.task(id), ...related(here, id) };
  const counts = merge(here, data, 'both');
  assert.deepEqual([counts.copies, counts.kept], [1, 0]);
  assert.deepEqual({ task: here.task(id), ...related(here, id) }, before, 'المهمة الأصلية لم تُمس');
  assert.deepEqual(before.sessions.map((s) => s.id), [mine, shared].sort());

  const copy = copyOf(here, id);
  assert.deepEqual([copy.title, copy.date, copy.columnId], ['مشتركة', WED, 'todo']);
  // السجل كاملًا كما في الملف، بما فيه ما قبل الافتراق
  const plain = (rows) => rows.map(({ id: _, taskId: __, ...e }) => JSON.stringify(e)).sort();
  assert.deepEqual(plain(eventsOf(here, copy.id)), plain(eventsOf(there, id)));
  assert.ok(here.eventTypes(copy.id).includes('move') && here.eventTypes(copy.id).includes('create'));
  assert.deepEqual(sessionsOf(here, copy.id).map((s) => s.id), [theirs]);
  assert.deepEqual(pinsOf(here, copy.id), [WED]);
  // ١٠ مشتركة + ١٥ هنا + ٢٠ هناك + ٥ للجديدة: الوقت المشترك لا يُحسب مرتين
  assert.equal(total(here), 50);
  assert.deepEqual([Q.focusSecondsFor(here.state, id), Q.focusSecondsFor(here.state, copy.id)], [25 * 60, 20 * 60]);
});

test('الاحتفاظ بالنسختين في اليوم نفسه: التثبيت القادم للنسخة لا للأصلية', () => {
  const base = memory(at(8));
  const id = base.run((t) => T.addTask(t, { title: 'أ', date: TUE, columnId: 'todo' })).id;
  const start = file(base);
  const here = device(start, at(9));
  const there = device(start, at(9));
  here.run((t) => t.patch('tasks', id, { title: 'ب' }));
  there.run((t) => t.patch('tasks', id, { title: 'ج' }));
  there.run((t) => T.pinTask(t, id));
  merge(here, file(there), 'both');
  assert.deepEqual([pinsOf(here, id), pinsOf(here, copyOf(here, id).id)], [[], [TUE]]);
  assert.ok(!here.eventTypes(id).includes('pin'));
});

test('استخدام نسخة الملف: يُضاف سجله وجلساته إلى المهمة ويبقى ما كان هنا', () => {
  const { here, there, data, id, shared, mine, theirs } = apart();
  const before = related(here, id);
  assert.equal(merge(here, data, 'theirs').replaced, 1);
  const strip = ({ rev, updatedAt, ...x }) => x;
  assert.deepEqual(strip(here.task(id)), strip(there.task(id)));
  assert.equal(copyOf(here, id), undefined);
  const after = related(here, id);
  const union = new Map([...before.events, ...eventsOf(there, id)].map((e) => [e.id, e]));
  assert.deepEqual(after.events, byId(union.values()));
  assert.deepEqual(after.sessions.map((s) => s.id), [shared, mine, theirs].sort());
  assert.deepEqual(after.pins, [WED], 'التثبيت يتبع يوم المهمة الجديد، ولا يبقى قديم يشغل مكانًا');
  assert.equal(total(here), 50);
});

test('استخدام نسخة الملف: تثبيت مهمة أُنجزت أو أُرشفت هناك يزول', () => {
  for (const act of [(t, id) => T.toggleDone(t, id), (t, id) => T.archiveTasks(t, [id])]) {
    const base = memory(at(8));
    const id = base.run((t) => T.addTask(t, { title: 'أ', date: TUE, columnId: 'todo' })).id;
    const here = device(file(base), at(9));
    const there = device(file(base), at(9));
    const others = here.run((t) => ['ب', 'ج'].map((title) => T.addTask(t, { title, date: TUE, columnId: 'todo' }).id));
    here.run((t) => { T.pinTask(t, others[0]); T.pinTask(t, id); T.pinTask(t, others[1]); });
    there.run((t) => act(t, id));
    merge(here, file(there), 'theirs');
    assert.deepEqual(here.state.days.get(TUE).pins, others, 'تثبيتاتي الأخرى بترتيبها');
  }
});

test('المهام الجديدة تصل بسجلها وجلساتها وتثبيتها مهما كان الخيار', () => {
  for (const policy of POLICIES) {
    const { here, there, data, extra, extraFocus } = apart();
    merge(here, data, policy);
    assert.deepEqual(eventsOf(here, extra), eventsOf(there, extra), policy);
    assert.deepEqual(sessionsOf(here, extra).map((s) => s.id), [extraFocus], policy);
    assert.deepEqual(pinsOf(here, extra), [WED], policy);
  }
});

test('تكرار الاستيراد لا يغيّر شيئًا في الخيارات الثلاثة', () => {
  for (const policy of POLICIES) {
    const { here, data } = apart();
    merge(here, data, policy);
    const once = all(here);
    for (let i = 0; i < 3; i++) {
      const counts = merge(here, data, policy);
      assert.deepEqual(here.op.changes, [], `${policy}: لا كتابة`);
      assert.deepEqual([counts.added, counts.copies, counts.replaced], [0, 0, 0], policy);
    }
    assert.deepEqual(all(here), once, policy);
  }
});

test('خيارات متتالية للملف نفسه: لا تكرار ولا وقت محسوب مرتين', () => {
  for (const order of [['mine', 'both', 'theirs'], ['both', 'mine', 'both'], ['both', 'theirs', 'both'], ['theirs', 'both', 'mine']]) {
    const { here, there, data, id } = apart();
    for (const policy of order) merge(here, data, policy);
    const name = order.join(' ← ');
    assert.equal(total(here), 50, name);
    assert.equal(here.state.tasks.size, order[0] === 'theirs' ? 2 : 3, name);
    const copy = copyOf(here, id);
    if (copy) assert.equal(eventsOf(here, copy.id).length, eventsOf(there, id).length, name);
    if (order.includes('theirs')) for (const e of eventsOf(there, id)) assert.equal(here.events.get(e.id)?.taskId, id, name);
  }
});

test('التراجع عن الدمج يزيل كل ما أضافه، وإعادة الاستيراد تعيده كاملًا', () => {
  for (const policy of POLICIES) {
    const { here, data } = apart();
    const strip = (rows) => ({ ...rows, tasks: rows.tasks.map(({ rev, updatedAt, ...x }) => x), days: rows.days.filter((d) => d.pins.length) });
    const before = strip(all(here));
    merge(here, data, policy);
    const merged = strip(all(here));
    here.undo();
    assert.deepEqual(strip(all(here)), before, `${policy}: بعد التراجع`);
    merge(here, data, policy);
    assert.deepEqual(strip(all(here)), merged, `${policy}: بعد إعادة الاستيراد`);
  }
});

test('التراجع عن عمل المستخدم نفسه ما زال يُبقي أثره معلّمًا', () => {
  const m = memory(at(8));
  const id = m.run((t) => T.addTask(t, { title: 'أ', date: TUE, columnId: 'todo' })).id;
  m.run((t) => T.moveToDate(t, id, WED));
  m.undo();
  assert.deepEqual([...m.events.values()].map((e) => [e.type, e.undone ?? false]), [['create', false], ['move', true]]);
});

test('حد التثبيت: تثبيتاتي تبقى والقادم يأخذ المكان المتاح فقط', () => {
  for (const [count, want] of [[3, 0], [2, 1]]) {
    const { here, data, id } = apart();
    const ids = here.run((t) => Array.from({ length: count }, (_, i) => T.addTask(t, { title: `م${i}`, date: WED, columnId: 'todo' }).id));
    here.run((t) => ids.forEach((x) => T.pinTask(t, x)));
    merge(here, data, 'both');
    const pins = here.state.days.get(WED).pins;
    assert.deepEqual(pins.slice(0, count), ids);
    assert.equal(pins.length, count + want);
    assert.equal(pins.includes(copyOf(here, id).id), want === 1);
  }
});

test('جلسة جارية في الملف: لا تزاحم جلستي، وتتبع نسختها إن لم يكن هنا جلسة', () => {
  for (const busy of [true, false]) {
    const { here, there, id } = apart();
    there.now = at(15);
    there.run((t) => F.startFocus(t, t.get('tasks', id), 30));
    const data = file(there);
    here.now = at(15, 1);
    if (busy) here.run((t) => F.startFocus(t, t.get('tasks', id), 30));
    merge(here, data, 'both');
    const active = [...here.state.sessions.values()].filter((s) => s.status !== 'finished');
    assert.deepEqual(active.map((s) => s.taskId), [busy ? id : copyOf(here, id).id]);
  }
});

test('نسخة من مهمة متكررة: مستقلة عن السلسلة ومعها سجلها', () => {
  const base = memory(at(8));
  const id = base.run((t) => { const x = T.addTask(t, { title: 'رياضة', date: TUE, columnId: 'todo' }); S.startSeries(t, x, { freq: 'daily', end: null }); return x.id; });
  const here = device(file(base), at(9));
  const there = device(file(base), at(9));
  here.run((t) => t.patch('tasks', id, { title: 'سباحة' }));
  there.run((t) => T.moveToDate(t, id, THU));
  merge(here, file(there), 'both');
  const copy = copyOf(here, id);
  assert.deepEqual([copy.seriesId, copy.date, here.task(id).seriesDate], [null, THU, TUE]);
  assert.equal(here.state.byOccurrence.get(`${here.task(id).seriesId}@${TUE}`), id);
  assert.ok(here.eventTypes(copy.id).includes('move') && !here.eventTypes(id).includes('move'));
});

test('جلسة لمهمة حُذفت نهائيًا هناك تبقى وقتًا محسوبًا', () => {
  const { here, there, extra, extraFocus } = apart();
  there.run((t) => { T.trashTasks(t, [extra]); T.purgeTasks(t, [extra]); });
  merge(here, file(there), 'mine');
  assert.ok(here.state.sessions.has(extraFocus));
  assert.equal(here.state.tasks.has(extra), false);
});

test('نتيجة الدمج تُصدَّر وتنتقل إلى جهاز ثالث كاملة وبلا تكرار', () => {
  const { here, data, id } = apart();
  merge(here, data, 'both');
  const out = file(here);
  const third = memory(at(16));
  merge(third, out, 'mine');
  const bare = ({ tasks, events, sessions, days }) => ({ tasks: tasks.map(({ rev, updatedAt, ...x }) => x), events, sessions, days });
  assert.deepEqual(bare(all(third)), bare(all(here)));
  merge(third, out, 'both');
  assert.deepEqual(third.op.changes, []);
  merge(third, data, 'both');
  assert.deepEqual(third.op.changes, [], 'والملف الأصلي معروف له أيضًا');
  assert.equal([...third.state.tasks.keys()].filter((x) => x.startsWith(id)).length, 2);
});

test('معرّفات طويلة: النسخة وسجلها قابلان للتصدير ولا يتصادمان', () => {
  const long = 'ط'.repeat(199);
  const base = memory(at(8));
  base.run((t) => { for (const end of ['1', '2']) { const x = T.addTask(t, { title: end, date: TUE, columnId: 'todo' }); t.delete('tasks', x.id); t.put('tasks', { ...x, id: long + end, title: 'أ', rank: 'a5' }); } });
  for (const [i, e] of [...base.events.values()].entries()) { base.events.delete(e.id); base.events.set(long + i, { ...e, id: long + i, taskId: long + (i + 1) }); }
  const here = device(file(base), at(9));
  here.run((t) => { for (const end of ['1', '2']) t.patch('tasks', long + end, { title: 'ب' }); });
  merge(here, file(base), 'both');
  assert.equal(here.state.tasks.size, 4);
  assert.equal(here.events.size, 4);
  assert.equal(file(here).tasks.length, 4);
});
