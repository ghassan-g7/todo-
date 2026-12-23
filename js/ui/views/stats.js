// الإحصائيات: أرقام الفترة، وأعمدة الإنجاز اليومي، والمهام التي تكوّن كل رقم.
import { addDays, addMonths, diffDays, monthRange, parseKey, toKey, weekOf } from '../../core/dates.js';
import { count, dayName, digits, duration, longDate, monthTitle, shortDate } from '../../core/text.js';
import { stats, streak } from '../../core/query.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { showTask, summaryDialog } from '../commands.js';

const RANGES = { day: 'يوم', week: 'أسبوع', month: 'شهر' };

function period(range, date) {
  if (range === 'day') return [date, date];
  if (range === 'week') { const w = weekOf(date); return [w[0], w[6]]; }
  return monthRange(date);
}

const title = (range, [from, to]) => {
  if (range === 'day') return longDate(from);
  if (range === 'week') return `${shortDate(from)} – ${shortDate(to)}`;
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
    h('figcaption', 'المهام المنجزة في كل يوم'),
    h('div.plot',
      h('div.grid', { 'aria-hidden': 'true' }, ticks.map((v) => h('span.tick', { style: { bottom: `${(v / top) * 100}%` } }, digits(v)))),
      h('div.bars', days.map((d) => {
        const n = perDay.get(d) ?? 0;
        const peak = !marked && n === top && n > 0;
        if (peak) marked = true;
        return h('button.bar-col', {
          type: 'button', 'data-key': d, class: [d === today && 'is-today', peak && 'peak'],
          'aria-label': `${longDate(d)}: ${n ? count(n, 'task') : 'لا إنجازات'}`,
          onClick: () => { ui.stats = { range: 'day', date: d, metric: 'completed' }; app.render(); },
        },
        h('span.bar-tip', { 'aria-hidden': 'true' }, h('strong', digits(n)), ' ', month ? shortDate(d) : dayName(d)),
        h('span.bar-fill', { style: { height: `${(n / top) * 100}%` } }),
        peak && h('span.bar-val', { style: { bottom: `${(n / top) * 100}%` } }, digits(n)));
      }))),
    h('div.axis', { 'aria-hidden': 'true' }, days.map((d, i) => h('span', { class: d === today && 'is-today' }, !month ? dayName(d) : (i % 5 === 0 || i === days.length - 1) && !(i === days.length - 2) ? digits(parseKey(d).d) : ''))),
    h('details.table-view', h('summary', 'عرض كجدول'), h('table', h('thead', h('tr', h('th', { scope: 'col' }, 'اليوم'), h('th', { scope: 'col' }, 'المنجز'))),
      h('tbody', days.map((d) => h('tr', h('td', longDate(d)), h('td', digits(perDay.get(d) ?? 0))))))));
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
  const unit = { day: 'اليوم', week: 'الأسبوع', month: 'الشهر' }[range];
  const column = (x) => state.columns.get(x.columnId)?.name;
  const metrics = {
    completed: ['المنجزة', digits(s.completed.length), 'check', s.completed.map((x) => row(x.id, x.title, longDate(x.completedOn), x.id)), 'لا توجد مهام منجزة في هذه الفترة'],
    remaining: ['المتبقية', digits(s.remaining.length), 'clock', s.remaining.map((x) => row(x.id, x.title, `${longDate(x.date)} · ${column(x)}`, x.id)), 'لا توجد مهام متبقية في هذه الفترة'],
    moved: ['المرحّلة', digits(s.moved.length), 'forward', s.moved.map((ev) => row(ev.id, ev.snapshot.title, `من ${shortDate(ev.from.date)} إلى ${shortDate(ev.to.date)}`, ev.taskId)), 'لا توجد مهام مرحّلة في هذه الفترة'],
    focus: ['وقت التركيز', duration(s.focusSeconds / 60), 'timer', s.focus.map((f) => row(f.taskId, f.title, duration(f.seconds / 60), f.taskId)), 'لا توجد جلسات تركيز في هذه الفترة'],
  };
  const [name, , , rows, none] = metrics[metric];
  const limit = ui.limits.stats ?? 100;
  return h('div.view.page.stats-view', { 'data-key': 'stats', 'data-scroll': 'y' },
    h('div.page-head',
      h('h1', { tabindex: -1, 'data-focus': 'home' }, 'الإحصائيات'),
      h('div.seg', { role: 'group', 'aria-label': 'الفترة' }, Object.entries(RANGES).map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(range === k), onClick: () => set({ range: k }) }, label))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': 'الفترة السابقة', onClick: () => step(-1) }, icon('right')),
        h('button.step-btn.today', { type: 'button', onClick: () => set({ date: toKey() }) }, title(range, span)),
        h('button.step-btn', { type: 'button', 'aria-label': 'الفترة التالية', onClick: () => step(1) }, icon('left')))),
    h('div.tiles', { role: 'group', 'aria-label': `أرقام ${unit}` },
      Object.entries(metrics).map(([k, [label, value, glyph]]) => h('button.tile', { type: 'button', 'data-key': k, 'data-focus': `tile-${k}`, 'aria-pressed': String(metric === k), onClick: () => set({ metric: k }) },
        h('span.tile-label', icon(glyph), label), h('span.tile-value', value))),
      h('div.tile.static', { 'data-key': 'streak' }, h('span.tile-label', icon('flame'), 'أيام متتالية من الإنجاز'), h('span.tile-value', run ? count(run, 'day') : digits(0)))),
    range !== 'day' && chart(span, s.perDay),
    h('section.contrib', { 'aria-label': name },
      h('header', h('h2', name), range === 'day' && h('button.link-btn', { type: 'button', onClick: () => summaryDialog(date) }, 'ملخص اليوم')),
      rows.length ? h('ul.rows', rows.slice(0, limit)) : h('p.empty', none),
      rows.length > limit && h('button.btn.more', { type: 'button', onClick: () => { ui.limits.stats = limit + 100; app.render(); } }, `عرض المزيد (${digits(rows.length - limit)})`)));
}
