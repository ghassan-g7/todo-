// منتقي تاريخ عربي (Gregorian). لا نستخدم حقل المتصفح لأنه يظهر بلغة الجهاز.
import { addDays, addMonths, isKey, makeKey, monthGrid, parseKey, toKey, weekday } from '../core/dates.js';
import { DAY_NAMES, MONTH_NAMES } from '../core/dates.js';
import { digits, longDate } from '../core/text.js';
import { h, icon, iconButton } from './dom.js';
import { openDialog } from './overlay.js';

/** يعيد التاريخ المختار، أو null عند اختيار «بلا تاريخ»، أو undefined عند الإغلاق. */
export function pickDate({ title = 'اختر تاريخًا', value = null, clear = null, note = null } = {}) {
  const today = toKey();
  let cursor = isKey(value) ? value : today;
  let api;

  const show = (key, focus = true) => {
    cursor = key;
    api.refresh();
    if (focus) api.el.querySelector('[data-cursor]')?.focus();
  };
  const step = { ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7 };
  const onKey = (e) => {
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
        note && h('p.dlg-text', note),
        h('div.pick-head',
          iconButton('right', 'الشهر السابق', { onClick: () => show(addMonths(cursor, -1), false) }),
          h('select', { 'aria-label': 'الشهر', value: String(m), onChange: (e) => jump(y, Number(e.target.value)) },
            MONTH_NAMES.map((name, i) => h('option', { value: String(i + 1), selected: i + 1 === m }, name))),
          h('div.year',
            iconButton('right', 'السنة السابقة', { onClick: () => show(addMonths(cursor, -12), false) }),
            h('output', { 'aria-live': 'polite' }, digits(y)),
            iconButton('left', 'السنة التالية', { onClick: () => show(addMonths(cursor, 12), false) })),
          iconButton('left', 'الشهر التالي', { onClick: () => show(addMonths(cursor, 1), false) })),
        h('div.pick-grid', { role: 'grid', 'aria-label': `${MONTH_NAMES[m - 1]} ${digits(y)}`, onKeydown: onKey },
          DAY_NAMES.map((name) => h('span.pick-dow', { 'aria-hidden': 'true' }, name)),
          monthGrid(y, m).map((key) => h('button.pick-day', {
            type: 'button', 'data-key': key, 'data-cursor': key === cursor, tabindex: key === cursor ? 0 : -1,
            class: [parseKey(key).m !== m && 'out', key === today && 'today', key === value && 'on'],
            'aria-label': longDate(key, { year: true }) + (key === today ? '، اليوم' : ''),
            'aria-pressed': String(key === value),
            onClick: () => d.close(key),
          }, digits(parseKey(key).d)))),
        h('div.pick-quick',
          [['اليوم', today], ['غدًا', addDays(today, 1)], ['بعد أسبوع', addDays(today, 7)]].map(([name, key]) =>
            h('button.chip', { type: 'button', onClick: () => d.close(key) }, name)),
          clear && h('button.chip', { type: 'button', onClick: () => d.close(null) }, icon('close'), clear)),
      ];
    },
  });
  api.el.querySelector('[data-cursor]')?.focus();
  return api.closed;
}
