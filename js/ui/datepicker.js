// منتقي تاريخ ميلادي بلغة الواجهة. لا نستخدم حقل المتصفح لأنه يظهر بلغة الجهاز.
import { addDays, addMonths, isKey, makeKey, monthGrid, parseKey, toKey, weekday } from '../core/dates.js';
import { isRtl, tr, tx, val } from '../core/i18n.js';
import { dayNames, digits, listText, longDate, monthNames, monthTitle, num } from '../core/text.js';
import { h, icon, iconButton } from './dom.js';
import { openDialog } from './overlay.js';

/** يعيد التاريخ المختار، أو null عند اختيار «بلا تاريخ»، أو undefined عند الإغلاق. */
export function pickDate({ title = tx('picker.title'), value = null, clear = null, note = null } = {}) {
  const today = toKey();
  let cursor = isKey(value) ? value : today;
  let api;

  const show = (key, focus = true) => {
    cursor = key;
    api.refresh();
    if (focus) api.el.querySelector('[data-cursor]')?.focus();
  };
  const onKey = (e) => {
    const forward = isRtl() ? 'ArrowLeft' : 'ArrowRight'; // السهم يتبع اتجاه الشبكة المعروضة
    const step = { ArrowRight: -1, ArrowLeft: -1, [forward]: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = null;
    if (e.key in step) next = addDays(cursor, step[e.key]);
    else if (e.key === 'PageUp') next = addMonths(cursor, e.shiftKey ? -12 : -1);
    else if (e.key === 'PageDown') next = addMonths(cursor, e.shiftKey ? 12 : 1);
    else if (e.key === 'Home') next = addDays(cursor, -weekday(cursor));
    else if (e.key === 'End') next = addDays(cursor, 6 - weekday(cursor));
    if (next && isKey(next)) { e.preventDefault(); show(next); }
  };

  api = openDialog({
    title, className: 'picker',
    render: (d) => {
      const { y, m, d: day } = parseKey(cursor);
      const jump = (ny, nm) => show(makeKey(ny, nm, Math.min(day, 28)), false);
      return [
        note && h('p.dlg-text', val(note)),
        h('div.pick-head',
          iconButton('prev', tr('calendar.prevMonth'), { onClick: () => show(addMonths(cursor, -1), false) }),
          h('select', { 'aria-label': tr('picker.month'), value: String(m), onChange: (e) => jump(y, Number(e.target.value)) },
            monthNames().map((name, i) => h('option', { value: String(i + 1), selected: i + 1 === m }, name))),
          h('div.year',
            iconButton('prev', tr('picker.prevYear'), { onClick: () => show(addMonths(cursor, -12), false) }),
            h('output', { 'aria-live': 'polite' }, digits(y)),
            iconButton('next', tr('picker.nextYear'), { onClick: () => show(addMonths(cursor, 12), false) })),
          iconButton('next', tr('calendar.nextMonth'), { onClick: () => show(addMonths(cursor, 1), false) })),
        h('div.pick-grid', { role: 'grid', 'aria-label': monthTitle(y, m), onKeydown: onKey },
          dayNames('short').map((name) => h('span.pick-dow', { 'aria-hidden': 'true' }, name)),
          monthGrid(y, m).map((key) => h('button.pick-day', {
            type: 'button', 'data-key': key, 'data-cursor': key === cursor, tabindex: key === cursor ? 0 : -1,
            class: [parseKey(key).m !== m && 'out', key === today && 'today', key === value && 'on'],
            'aria-label': listText([longDate(key, { year: true }), key === today && tr('common.today')]),
            'aria-pressed': String(key === value),
            onClick: () => d.close(key),
          }, num(parseKey(key).d)))),
        h('div.pick-quick',
          [[tr('common.today'), today], [tr('picker.tomorrow'), addDays(today, 1)], [tr('picker.nextWeek'), addDays(today, 7)]].map(([name, key]) =>
            h('button.chip', { type: 'button', onClick: () => d.close(key) }, name)),
          clear && h('button.chip', { type: 'button', onClick: () => d.close(null) }, icon('close'), val(clear))),
      ];
    },
  });
  api.el.querySelector('[data-cursor]')?.focus();
  return api.closed;
}
