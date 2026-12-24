// الإحصائيات: أرقام الفترة، وأعمدة الإنجاز اليومي، والمهام التي تكوّن كل رقم.
import { addDays, addMonths, diffDays, monthRange, parseKey, toKey, weekOf } from '../../core/dates.js';
import { tr } from '../../core/i18n.js';
import { count, dayName, duration, longDate, monthTitle, num, shortDate } from '../../core/text.js';
import { stats, streak } from '../../core/query.js';
import { columnName } from '../exports.js';
import { app } from '../ctx.js';
import { fit, h, icon } from '../dom.js';
import { showTask, summaryDialog } from '../commands.js';

const RANGES = ['day', 'week', 'month'];

function period(range, date) {
  if (range === 'day') return [date, date];
  if (range === 'week') { const w = weekOf(date); return [w[0], w[6]]; }
  return monthRange(date);
}

const title = (range, [from, to]) => {
  if (range === 'day') return longDate(from);
  if (range === 'week') return tr('common.range', { from: shortDate(from), to: shortDate(to) });
  return monthTitle(parseKey(from).y, parseKey(from).m);
};

/** سلسلة واحدة بلون واحد؛ القيمة تظهر على العمود الأعلى وعند المرور أو التركيز. */
function chart([from, to], perDay) {
  const { ui } = app;
  const days = Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i));
  const top = Math.max(1, ...days.map((d) => perDay.get(d) ?? 0));
  const today = toKey();
  const month = days.length > 7;
  const ticks = top <= 3 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, Math.round(top / 2), top];
  let marked = false;
  return h('figure.chart', { 'data-key': 'chart', class: month && 'dense' },
    h('figcaption', tr('stats.chart')),
    h('div.plot',
      h('div.grid', { 'aria-hidden': 'true' }, ticks.map((v) => h('span.tick', { style: { bottom: `${(v / top) * 100}%` } }, num(v)))),
      h('div.bars', days.map((d) => {
        const n = perDay.get(d) ?? 0;
        const peak = !marked && n === top && n > 0;
        if (peak) marked = true;
        return h('button.bar-col', {
          type: 'button', 'data-key': d, class: [d === today && 'is-today', peak && 'peak'],
          'aria-label': tr('stats.bar', { date: longDate(d), tasks: n ? count(n, 'task') : tr('stats.barNone') }),
          onClick: () => { ui.stats = { range: 'day', date: d, metric: 'completed' }; app.render(); },
        },
        h('span.bar-tip', { 'aria-hidden': 'true' }, h('strong', num(n)), ' ', month ? shortDate(d) : dayName(d)),
        h('span.bar-fill', { style: { height: `${(n / top) * 100}%` } }),
        peak && h('span.bar-val', { style: { bottom: `${(n / top) * 100}%` } }, num(n)));
      }))),
    h('div.axis', { 'aria-hidden': 'true' }, days.map((d, i) => h('span', { class: d === today && 'is-today' }, !month ? fit(dayName(d), dayName(d, 'short')) : (i % 5 === 0 || i === days.length - 1) && !(i === days.length - 2) ? num(parseKey(d).d) : ''))),
    h('details.table-view', h('summary', tr('stats.table')), h('table', h('thead', h('tr', h('th', { scope: 'col' }, tr('stats.tableDay')), h('th', { scope: 'col' }, tr('stats.tableDone')))),
      h('tbody', days.map((d) => h('tr', h('td', longDate(d)), h('td', num(perDay.get(d) ?? 0))))))));
}

const row = (key, text, meta, id) => h('li', { 'data-key': key },
  h('button.row-btn', { type: 'button', disabled: !app.state.tasks.has(id), onClick: () => showTask(id) }, h('span', { dir: 'auto' }, text), h('small', meta)));

export function statsView() {
  const { ui, state } = app;
  const { range, date, metric } = ui.stats;
  const span = period(range, date);
  const s = stats(state, ...span);
  const run = streak(state, toKey());
  const set = (fields) => { ui.stats = { ...ui.stats, ...fields }; app.render(); };
  const step = (n) => set({ date: range === 'day' ? addDays(date, n) : range === 'week' ? addDays(date, 7 * n) : addMonths(date, n) });
  const place = (x) => tr('stored.place', { date: longDate(x.date), column: columnName(state.columns.get(x.columnId)) });
  const metrics = {
    completed: [tr('stats.completed'), num(s.completed.length), 'check', s.completed.map((x) => row(x.id, x.title, longDate(x.completedOn), x.id)), tr('stats.noneCompleted')],
    remaining: [tr('stats.remaining'), num(s.remaining.length), 'clock', s.remaining.map((x) => row(x.id, x.title, place(x), x.id)), tr('stats.noneRemaining')],
    moved: [tr('stats.moved'), num(s.moved.length), 'forward', s.moved.map((ev) => row(ev.id, ev.snapshot.title, tr('stats.movedRow', { from: shortDate(ev.from.date), to: ev.to.date ? shortDate(ev.to.date) : columnName(state.columns.get('later')) }), ev.taskId)), tr('stats.noneMoved')],
    focus: [tr('focus.time'), duration(s.focusSeconds / 60), 'timer', s.focus.map((f) => row(f.taskId, f.title, duration(f.seconds / 60), f.taskId)), tr('stats.noneFocus')],
  };
  const [name, , , rows, none] = metrics[metric];
  const limit = ui.limits.stats ?? 100;
  return h('div.view.page.stats-view', { 'data-key': 'stats', 'data-scroll': 'y' },
    h('div.page-head',
      h('h1', { tabindex: -1, 'data-focus': 'home' }, tr('nav.stats')),
      h('div.seg', { role: 'group', 'aria-label': tr('stats.range') }, RANGES.map((k) => h('button', { type: 'button', 'aria-pressed': String(range === k), onClick: () => set({ range: k }) }, tr(`stats.${k}`)))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': tr('stats.prev'), onClick: () => step(-1) }, icon('prev')),
        h('button.step-btn.today', { type: 'button', onClick: () => set({ date: toKey() }) }, title(range, span)),
        h('button.step-btn', { type: 'button', 'aria-label': tr('stats.next'), onClick: () => step(1) }, icon('next')))),
    h('div.tiles', { role: 'group', 'aria-label': tr(`stats.tiles.${range}`) },
      Object.entries(metrics).map(([k, [label, value, glyph]]) => h('button.tile', { type: 'button', 'data-key': k, 'data-focus': `tile-${k}`, 'aria-pressed': String(metric === k), onClick: () => set({ metric: k }) },
        h('span.tile-label', icon(glyph), label), h('span.tile-value', value))),
      h('div.tile.static', { 'data-key': 'streak' }, h('span.tile-label', icon('flame'), tr('stats.streak')), h('span.tile-value', run ? count(run, 'day') : num(0)))),
    range !== 'day' && chart(span, s.perDay),
    h('section.contrib', { 'aria-label': name },
      h('header', h('h2', name), range === 'day' && h('button.link-btn', { type: 'button', onClick: () => summaryDialog(date) }, tr('nav.summary'))),
      rows.length ? h('ul.rows', rows.slice(0, limit)) : h('p.empty', none),
      rows.length > limit && h('button.btn.more', { type: 'button', onClick: () => { ui.limits.stats = limit + 100; app.render(); } }, tr('common.more', { n: num(rows.length - limit) }))));
}
