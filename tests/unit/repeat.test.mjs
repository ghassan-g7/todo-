import test from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './harness.mjs';
import { addTask, toggleDone, placeTask } from '../../js/app/tasks.js';
import { addColumn, deleteColumn } from '../../js/app/columns.js';
import { startSeries, editSeriesFrom, generate, ruleForTask } from '../../js/app/series.js';
import { buildBackup, parseBackup } from '../../js/data/backup.js';
import { addDays } from '../../js/core/dates.js';
import { matches, occurrencesBetween } from '../../js/core/recurrence.js';

const first = '2026-11-10';
const day = n => addDays(first, n);
const tasks = m => [...m.state.tasks.values()];
const make = (m, rule, target) => m.run(t => {
  const task = addTask(t, {title:'Study',date:first,columnId:'todo'});
  return startSeries(t, task, rule, target);
});

test('Every third day, inclusive count and independent completion across reload and catch-up', () => {
  const m = memory();
  make(m, {freq:'daily', interval:3, count:4}, 'doing');
  m.run(t => toggleDone(t, tasks(m)[0].id));
  m.run(t => generate(t, [day(12),day(9),day(1),day(3)]));
  m.now = new Date(2026,11,4);
  m.run(t => generate(t, []));
  assert.equal(m.run(t => generate(t, [day(3),day(9)])),0);
  assert.deepEqual(tasks(m).map(x=>x.date).sort(),[0,3,6,9].map(day));
  assert.equal(tasks(m).filter(x=>x.columnId==='doing' && !x.completedAt).length,3);
  assert.equal(tasks(m).filter(x=>x.completedAt).length,1);
});

test('Weekly and monthly counts include the starting task, preserve calendar slots and clamp short months', () => {
  const dates=(from, rule, skipped=[])=>occurrencesBetween({segments:[{from,rule}],skipped}, from, addDays(from,140));
  assert.deepEqual(dates(first,{freq:'weekly',weekdays:[2,4],count:4},[day(2)]),[day(0),day(7),day(9)]);
  assert.deepEqual(dates(first,{freq:'weekly',weekdays:[4],count:2}),[day(2)]);
  assert.deepEqual(dates('2028-01-31',{freq:'monthly',monthDay:31,count:3}),['2028-01-31','2028-02-29','2028-03-31']);
  assert.deepEqual(dates('2028-01-10',{freq:'monthly',monthDay:31,count:2}),['2028-01-31']);
  assert.equal(matches({freq:'daily',end:day(6),interval:3},first,day(6)),true);
  assert.equal(matches({freq:'daily',end:day(6),interval:3},first,day(9)),false);
});

test('Changing future column respects manually moved tasks, history and remaining count', () => {
  const m=memory();
  const col=m.run(t=>addColumn(t,{name:'Reading'}));
  const s=make(m,{freq:'daily',interval:2,count:6},'todo');
  m.run(t=>generate(t,[2,4,6,8].map(day)));
  const get=n=>tasks(m).find(x=>x.seriesDate===day(n));
  const rule=ruleForTask(s,day(2));
  assert.equal(rule.count,5);
  m.run(t=>placeTask(t,get(4).id,{columnId:'doing'}));
  m.run(t=>toggleDone(t,get(6).id));
  m.run(t=>t.patch('tasks',get(8).id,{title:'Custom note'}));
  m.run(t=>editSeriesFrom(t,get(2),rule,col.id,{keepDetails:true}));
  assert.equal(get(8).title,'Custom note');
  m.run(t=>generate(t,[day(10),day(12)]));
  assert.deepEqual([0,2,4,6,8,10].map(n=>get(n).columnId),['todo','todo','doing','done',col.id,col.id]);
  assert.equal(get(12),undefined);
});

test('New copies fallback when a custom target no longer exists', () => {
  const m=memory();
  const col=m.run(t=>addColumn(t,{name:'Temp'}));
  make(m,{freq:'daily',count:2},col.id);
  m.run(t=>deleteColumn(t,col.id,'todo'));
  m.run(t=>generate(t,[day(1)]));
  assert.equal(tasks(m).at(-1).columnId,'todo');
});

test('Validate repeat inputs atomically and retain new fields in backups', () => {
  const m=memory();
  for(const rule of [{interval:0},{count:-1},{interval:1.5},{count:2,end:day(6)}]){
    assert.throws(()=>make(m,{freq:'daily',...rule}));
  }
  assert.equal(m.state.tasks.size,0);
  make(m,{freq:'daily',interval:3,count:30},'doing');
  const file=buildBackup(m.dump());
  const parse=()=>parseBackup(JSON.stringify(file)).data;
  const seg=parse().series[0].segments[0];
  assert.deepEqual(seg.rule,{freq:'daily',interval:3,count:30});
  assert.equal(seg.fields.columnId,'doing');
  file.data.series[0].segments[0].rule.interval=-10;
  assert.throws(parse);
});
