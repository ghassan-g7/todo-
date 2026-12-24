// التقويم: شهر بأعداد المهام، وأسبوع بقوائمها دون فقد اليوم المحدد.
import { addDays, addMonths, makeKey, monthGrid, parseKey, toKey, weekOf } from '../../core/dates.js';
import { parts, tr, tx } from '../../core/i18n.js';
import { count, dayNames, listText, longDate, monthTitle, num, ratio, shortDate } from '../../core/text.js';
import { board, daySummary, isDone } from '../../core/query.js';
import { columnName } from '../exports.js';
import { app } from '../ctx.js';
import { fit, h, icon, iconButton } from '../dom.js';
import { pickDate } from '../datepicker.js';
import { openDetails } from '../details.js';

function month(anchor) {
  const { y, m } = parseKey(anchor);
  const today = toKey();
  const brief = dayNames('short');
  return h('div.month', { role: 'group', 'aria-label': monthTitle(y, m), 'data-key': 'month' },
    dayNames().map((name, i) => h('span.month-dow', { 'aria-hidden': 'true' }, fit(name, brief[i]))),
    monthGrid(y, m).map((key) => {
      const { total, done, dots } = daySummary(app.state, key);
      return h('button.month-day', {
        type: 'button', 'data-key': key, 'data-focus': `cal-${key}`,
        class: [parseKey(key).m !== m && 'out', key === today && 'is-today', key === app.ui.date && 'on'],
        'aria-label': listText([longDate(key, { year: true }), key === today && tr('common.today'), total ? tr('calendar.cell', { tasks: count(total, 'task'), done: num(done) }) : tr('day.noTasks')]),
        'aria-current': key === today ? 'date' : null,
        onClick: () => app.openDay(key),
      },
      h('span.month-num', num(parseKey(key).d)),
      total > 0 && h('span.month-count', { 'aria-hidden': 'true' }, parts('common.ratio', { done: h('bdi', num(done)), total: h('bdi', num(total)) })),
      total > 0 && h('span.bar', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(done / total) * 100}%` } })),
      h('span.dots', { 'aria-hidden': 'true' }, dots.map((c) => h('span.dot', { 'data-color': c }))));
    }));
}

function week() {
  const { ui, state } = app;
  const today = toKey();
  return h('div.agenda', { 'data-key': 'agenda' }, weekOf(ui.date).map((key) => {
    const lanes = board(state, key).filter((l) => l.column.id !== 'later' && l.tasks.length);
    const { total, done } = daySummary(state, key);
    return h('section.agenda-day', { 'data-key': key, class: [key === ui.date && 'on', key === today && 'is-today'] },
      h('header',
        h('button.agenda-title', { type: 'button', 'aria-pressed': String(key === ui.date), onClick: () => app.selectDate(key) }, longDate(key), key === today && h('span.tag', { 'data-color': 'mint' }, tr('common.today'))),
        h('span.count', total ? ratio(done, total) : tr('calendar.noTasks')),
        h('button.link-btn', { type: 'button', 'aria-label': tr('calendar.openBoardOf', { date: longDate(key) }), onClick: () => app.openDay(key) }, tr('calendar.openBoard'))),
      lanes.length > 0 && h('ul', lanes.flatMap(({ column, tasks }) => tasks.map((x) =>
        h('li', { 'data-key': x.id }, h('button.agenda-task', { type: 'button', class: isDone(state, x) && 'done', onClick: () => openDetails(x.id) },
          h('span.dot', { 'data-color': column.color }), h('span.agenda-name', { dir: 'auto' }, x.title), h('small', h('bdi', columnName(column)))))))));
  }));
}

export function calendarView() {
  const { ui } = app;
  const isWeek = ui.calendarMode === 'week';
  const anchor = ui.calendarMonth ?? makeKey(parseKey(ui.date).y, parseKey(ui.date).m, 1);
  const { y, m } = parseKey(anchor);
  const days = weekOf(ui.date);
  const go = (n) => {
    if (isWeek) app.selectDate(addDays(ui.date, n * 7));
    else { ui.calendarMonth = addMonths(anchor, n); app.render(); }
  };
  return h('div.view.page.calendar-view', { 'data-key': 'calendar', 'data-scroll': 'y' },
    h('div.page-head',
      h('h1', { tabindex: -1, 'data-focus': 'home', 'aria-live': 'polite' }, isWeek ? tr('common.range', { from: shortDate(days[0]), to: shortDate(days[6], { year: true }) }) : monthTitle(y, m)),
      h('div.seg', { role: 'group', 'aria-label': tr('calendar.view') }, ['month', 'week'].map((k) =>
        h('button', { type: 'button', 'aria-pressed': String(ui.calendarMode === k), onClick: () => { ui.calendarMode = k; ui.calendarMonth = null; app.render(); } }, tr(`calendar.${k}`)))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': tr(isWeek ? 'calendar.prevWeek' : 'calendar.prevMonth'), onClick: () => go(-1) }, icon('prev')),
        h('button.step-btn.today', { type: 'button', onClick: () => { ui.calendarMonth = null; app.selectDate(toKey()); } }, tr('common.today')),
        h('button.step-btn', { type: 'button', 'aria-label': tr(isWeek ? 'calendar.nextWeek' : 'calendar.nextMonth'), onClick: () => go(1) }, icon('next'))),
      iconButton('calendar', tr('day.jump'), { onClick: async () => {
        const k = await pickDate({ title: tx('day.jump'), value: ui.date });
        if (k) { ui.calendarMonth = null; app.selectDate(k); }
      } })),
    isWeek ? week() : month(anchor));
}
