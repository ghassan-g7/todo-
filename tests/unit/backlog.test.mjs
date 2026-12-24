import test from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './harness.mjs';
import * as T from '../../js/app/tasks.js';
import * as Q from '../../js/core/query.js';
import * as S from '../../js/app/series.js';
import * as F from '../../js/app/focus.js';
import * as B from '../../js/data/backup.js';
import { renameColumn, deleteColumn } from '../../js/app/columns.js';
import { setPrefs } from '../../js/app/organize.js';
import { takeDueReminders } from '../../js/app/reminders.js';

const day = '2026-11-10', next = '2026-11-11', future = '2028-01-01';
const ids = (m, date) => Q.board(m.state, date).find(l => l.column.id === 'later').tasks.map(x => x.id);
const add = (m, title, props = {}) => m.run(t => T.addTask(t, { title, date: day, columnId: 'later', ...props })).id;
const parse = (m) => B.parseBackup(JSON.stringify(B.buildBackup(m.dump()))).data;
const merge = (m, data, policy) => m.run(t => B.mergeBackup(t, data, policy, { events:new Set(m.events.keys()), images:new Set(m.images.keys()) }));

test('Later spans years with one identity, stable order and independent Inbox', () => {
  const m = memory();
  const four = ['A','B','C','D'].map(x => add(m,x));
  const inbox = add(m,'inbox',{date:null,columnId:null});
  m.run(t => renameColumn(t,'later','Other'));
  for (const d of ['2020-02-29',day,next,'2026-12-31',future]) {
    assert.deepEqual(ids(m,d),four);
    assert.equal(Q.daySummary(m.state,d).total,0);
    assert.equal(Q.stats(m.state,d,d).remaining.length,0);
  }
  assert.deepEqual(m.state.tasksOn(null).map(x => x.id),[inbox]);
  assert.equal(Q.search(m.state,Q.NO_FILTERS).length,5);
  assert.equal(Q.search(m.state,Q.NO_FILTERS,{date:day}).length,4);
  assert.equal(m.run(t => T.rollover(t,four,next)),0);
  m.run(t => T.moveToDate(t,four[0],next));
  assert.equal(m.task(four[0]).columnId,'todo');
  assert.deepEqual(ids(m,future),four.slice(1));
  assert.equal(Q.daySummary(m.state,next).total,1);
  m.run(t => T.pinTask(t,four[0]));
  m.run(t => T.placeTask(t,four[0],{columnId:'later'}));
  assert.equal(m.task(four[0]).date,null);
  assert.deepEqual(m.state.days.get(next).pins,[]);
  assert.equal([...m.events.values()].at(-1).from.date,next);
  m.run(t => T.nudge(t,four[0],-1,ids(m,next)));
  assert.deepEqual(ids(m,day),[four[1],four[2],four[0],four[3]]);
  assert.throws(() => m.run(t => deleteColumn(t,'later','todo')));
  assert.equal(m.state.tasks.size,5);
});

test('Selected date for completion, actual completion time, undo and reopening', () => {
  const m = memory(), id = add(m,'A');
  m.run(t => T.toggleDone(t,id,next));
  assert.equal(m.task(id).date,next);
  assert.equal(Q.daySummary(m.state,next).done,1);
  assert.equal(Q.stats(m.state,day,next).completed.length,1);
  assert.deepEqual(ids(m,next),[]);
  m.undo();
  assert.deepEqual(ids(m,next),[id]);
  m.run(t => T.placeTask(t,id,{date:next,columnId:'done'}));
  m.run(t => T.toggleDone(t,id));
  assert.equal(m.task(id).date,null);
  assert.deepEqual(ids(m,day),[id]);
  assert.equal(Q.streak(m.state,day),0);
});

test('Explicit deadlines, reminders, focus, copying, archiving and trash', () => {
  const m = memory(), id = add(m,'A',{due:{date:day,time:'08:00'}});
  assert.deepEqual(m.run(t => takeDueReminders(t)).map(x => x.id),[id]);
  assert.equal(Q.isOverdue(m.state,m.task(id),m.now),true);
  m.run(t => F.startFocus(t,m.task(id),10));
  m.now = new Date(+m.now+60000);
  m.run(t => F.finishFocus(t));
  assert.equal(Q.focusSecondsFor(m.state,id),60);
  for (const op of [T.archiveTasks,T.trashTasks]) {
    m.run(t => op(t,[id])); assert.deepEqual(ids(m,day),[]);
    m.run(t => T.restoreTasks(t,[id])); assert.deepEqual(ids(m,future),[id]);
  }
  const copy=m.run(t => T.copyTask(t,id,next));
  assert.equal(copy.columnId,'todo');
  assert.deepEqual(ids(m,next),[id]);
  assert.equal(m.task(id).due.time,'08:00');
});

test('Moving one occurrence preserves series identity and never spawns a duplicate', () => {
  const m = memory(), id=add(m,'series',{columnId:'todo'});
  m.run(t => S.startSeries(t,m.task(id),{freq:'daily',end:null}));
  m.run(t => T.placeTask(t,id,{columnId:'later'}));
  m.run(t => S.generate(t,[day,next]));
  m.run(t => S.generate(t,[day,next]));
  assert.equal(m.state.tasks.size,2);
  assert.deepEqual(ids(m,next),[id]);
  assert.equal(m.task(id).seriesDate,day);
  assert.equal(Q.daySummary(m.state,next).total,1);
});

function legacy() {
  const m=memory();
  const a=add(m,'same',{columnId:'todo',date:next}), b=add(m,'same',{columnId:'todo'});
  m.run(t => T.pinTask(t,a));
  const file=B.buildBackup(m.dump());
  file.format=1; file.version='2.0.0';
  for (const x of file.data.tasks) x.columnId='later';
  delete file.data.meta[0].density;
  return {a,b,data:B.parseBackup(JSON.stringify(file)).data};
}
for (const policy of ['mine','both','theirs']) test('V2 import, duplicate titles, repeat merge and conflict '+policy,()=>{
  const {a,b,data}=legacy();
  const m=memory();
  merge(m,data,policy);
  assert.deepEqual(ids(m,future),[b,a]);
  assert.equal(m.task(a).date,null);
  assert.equal(data.days[0].pins.length,0);
  assert.equal(data.events.find(x=>x.type==='globalize'&&x.taskId===a).from.date,next);
  m.run(t => T.updateTask(t,a,{title:'edited'}));
  merge(m,data,policy);
  const snapshot=structuredClone(m.dump());
  merge(m,data,policy);
  assert.deepEqual(m.dump(),snapshot);
  assert.equal(m.state.tasks.size,policy==='both'?3:2);
  const other=memory();
  merge(other,parse(m),'mine');
  assert.deepEqual(ids(other,next),ids(m,day));
});
test('Explicit density round trips, unsupported and missing values use the device default',()=>{
  const m=memory();
  for (const density of ['compact','comfortable','spacious','invalid']) {
    m.run(t=>setPrefs(t,{density}));
    assert.equal(parse(m).meta[0].density,density==='invalid'?null:density);
  }
  assert.equal(legacy().data.meta[0].density,null);
});
