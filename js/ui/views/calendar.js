// التقويم: شهر بأعداد المهام، وأسبوع بقوائمها دون فقد اليوم المحدد.
import { addDays, addMonths, makeKey, monthGrid, parseKey, toKey, weekOf, DAY_NAMES } from '../../core/dates.js';
import { count, digits, longDate, monthTitle, shortDate } from '../../core/text.js';
import { board, daySummary, isDone } from '../../core/query.js';
import { app } from '../ctx.js';
import { h, icon, iconButton } from '../dom.js';
import { pickDate } from '../datepicker.js';
import { openDetails } from '../details.js';

const openDay = (key) => { app.ui.view = 'board'; app.selectDate(key); };

function month(anchor) {
  const { y, m } = parseKey(anchor);
  const today = toKey();
  return h('div.month', { role: 'group', 'aria-label': monthTitle(y, m), 'data-key': 'month' },
    DAY_NAMES.map((name) => h('span.month-dow', { 'aria-hidden': 'true' }, name)),
    monthGrid(y, m).map((key) => {
      const { total, done, dots } = daySummary(app.state, key);
      return h('button.month-day', {
        type: 'button', 'data-key': key, 'data-focus': `cal-${key}`,
        class: [parseKey(key).m !== m && 'out', key === today && 'is-today', key === app.ui.date && 'on'],
        'aria-label': `${longDate(key, { year: true })}${key === today ? '، اليوم' : ''}، ${total ? `المخطط ${count(total, 'task')}، المنجز ${digits(done)}` : 'لا توجد مهام'}`,
        'aria-current': key === today ? 'date' : null,
        onClick: () => openDay(key),
      },
      h('span.month-num', digits(parseKey(key).d)),
      total > 0 && h('span.month-count', { 'aria-hidden': 'true' }, h('bdi', digits(done)), ' من ', h('bdi', digits(total))),
      total > 0 && h('span.bar', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(done / total) * 100}%` } })),
      h('span.dots', { 'aria-hidden': 'true' }, dots.map((c) => h('span.dot', { 'data-color': c }))));
    }));
}

function week() {
  const { ui, state } = app;
  const today = toKey();
  return h('div.agenda', { 'data-key': 'agenda' }, weekOf(ui.date).map((key) => {
    const lanes = board(state, key).filter((l) => l.tasks.length);
    const { total, done } = daySummary(state, key);
    return h('section.agenda-day', { 'data-key': key, class: [key === ui.date && 'on', key === today && 'is-today'] },
      h('header',
        h('button.agenda-title', { type: 'button', 'aria-pressed': String(key === ui.date), onClick: () => app.selectDate(key) }, longDate(key), key === today && h('span.tag', { 'data-color': 'mint' }, 'اليوم')),
        h('span.count', total ? `${digits(done)} من ${digits(total)}` : 'لا مهام'),
        h('button.link-btn', { type: 'button', 'aria-label': `فتح لوحة ${longDate(key)}`, onClick: () => openDay(key) }, 'فتح اللوحة')),
      lanes.length > 0 && h('ul', lanes.flatMap(({ column, tasks }) => tasks.map((x) =>
        h('li', { 'data-key': x.id }, h('button.agenda-task', { type: 'button', class: isDone(state, x) && 'done', onClick: () => openDetails(x.id) },
          h('span.dot', { 'data-color': column.color }), h('span.agenda-name', { dir: 'auto' }, x.title), h('small', column.name)))))));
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
      h('h1', { tabindex: -1, 'data-focus': 'home', 'aria-live': 'polite' }, isWeek ? `${shortDate(days[0])} – ${longDate(days[6], { weekdayName: false, year: true })}` : monthTitle(y, m)),
      h('div.seg', { role: 'group', 'aria-label': 'طريقة العرض' }, [['month', 'شهر'], ['week', 'أسبوع']].map(([k, name]) =>
        h('button', { type: 'button', 'aria-pressed': String(ui.calendarMode === k), onClick: () => { ui.calendarMode = k; ui.calendarMonth = null; app.render(); } }, name))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': isWeek ? 'الأسبوع السابق' : 'الشهر السابق', onClick: () => go(-1) }, icon('right')),
        h('button.step-btn.today', { type: 'button', onClick: () => { ui.calendarMonth = null; app.selectDate(toKey()); } }, 'اليوم'),
        h('button.step-btn', { type: 'button', 'aria-label': isWeek ? 'الأسبوع التالي' : 'الشهر التالي', onClick: () => go(1) }, icon('left'))),
      iconButton('calendar', 'الانتقال إلى تاريخ', { onClick: async () => {
        const k = await pickDate({ title: 'الانتقال إلى تاريخ', value: ui.date });
        if (k) { ui.calendarMonth = null; app.selectDate(k); }
      } })),
    isWeek ? week() : month(anchor));
}
