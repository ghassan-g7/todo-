// البحث والتصفية.
import { count, digits, longDate } from '../../core/text.js';
import { columns, FILTER_KEYS, filterCount, NO_FILTERS, search } from '../../core/query.js';
import { NO_PRIORITY, PRIORITIES } from '../exports.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { openDialog } from '../overlay.js';
import { card } from './card.js';

const TIMING = { overdue: 'متأخرة', today: 'مستحقة اليوم', week: 'مستحقة هذا الأسبوع', none: 'بلا موعد نهائي' };
const PAGE = 100;

function groups() {
  const { state } = app;
  const named = (store) => [...state[store].values()].sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((x) => [x.id, x.name, x.color]);
  const labels = named('labels');
  const projects = named('projects');
  return {
    status: ['الحالة', columns(state).map((c) => [c.id, c.name, c.color])],
    priority: ['الأولوية', [...Object.entries(PRIORITIES).map(([k, v]) => [k, v.name]), ['none', NO_PRIORITY]]],
    timing: ['الموعد', Object.entries(TIMING)],
    label: ['التسمية', labels.length ? [...labels, ['none', 'بلا تسمية']] : []],
    project: ['المشروع', projects.length ? [...projects, ['none', 'بلا مشروع']] : []],
  };
}

function filterFields(filters, onChange) {
  return Object.entries(groups()).filter(([, [, options]]) => options.length).map(([key, [title, options]]) =>
    h('fieldset.filter-group', { 'data-key': `f-${key}` }, h('legend', title), h('div.chips', options.map(([value, name, color]) => h('button.chip', {
      type: 'button', 'data-key': `${key}-${value}`, 'aria-pressed': String(filters[key].includes(value)),
      onClick: () => onChange({ ...filters, [key]: filters[key].includes(value) ? filters[key].filter((x) => x !== value) : [...filters[key], value] }),
    }, color && h('span.dot', { 'data-color': color }), name)))));
}

/** تصفية لوحة اليوم وقائمته. */
export function filterDialog() {
  const { ui } = app;
  const d = openDialog({
    title: 'تصفية مهام اليوم', className: 'filters',
    render: () => [
      h('label.field', h('span', 'نص'), h('input', { type: 'search', value: ui.filters.text, placeholder: 'العنوان أو الوصف أو الخطوات', dir: 'auto', onInput: (e) => { ui.filters = { ...ui.filters, text: e.target.value }; app.render(); } })),
      filterFields(ui.filters, (next) => { ui.filters = next; app.render(); d.refresh(); }),
    ],
    footer: () => [
      h('button.btn.primary', { type: 'button', onClick: () => d.close() }, 'تم'),
      h('button.btn', { type: 'button', disabled: !filterCount(ui.filters), onClick: () => { ui.filters = { ...NO_FILTERS }; app.render(); d.close(); } }, 'مسح الفلاتر'),
    ],
  });
}

const whereText = (x) => (x.date ? `${longDate(x.date)} · ${app.state.columns.get(x.columnId)?.name}` : 'الوارد');

export function searchView() {
  const { ui, state } = app;
  const active = filterCount(ui.find);
  const day = ui.findScope === 'day' ? ui.date : null;
  const results = active ? search(state, ui.find, { date: day }) : [];
  const limit = ui.limits.search ?? PAGE;
  const set = (next) => { ui.find = next; ui.limits.search = PAGE; app.render(); };
  const chips = FILTER_KEYS.reduce((n, k) => n + ui.find[k].length, 0);
  return h('div.view.page', { 'data-key': 'search', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, 'البحث')),
    h('div.search-box', icon('search'), h('input', {
      type: 'search', value: ui.find.text, placeholder: 'العنوان أو الوصف أو الخطوات أو التسمية', 'aria-label': 'نص البحث', 'data-focus': 'search-input', dir: 'auto', autocomplete: 'off',
      onInput: (e) => set({ ...ui.find, text: e.target.value }),
    })),
    h('div', h('div.seg', { role: 'group', 'aria-label': 'نطاق البحث' }, [['all', 'كل التواريخ'], ['day', longDate(ui.date)]].map(([k, name]) =>
      h('button', { type: 'button', 'aria-pressed': String(ui.findScope === k), onClick: () => { ui.findScope = k; app.render(); } }, name)))),
    h('details.filter-panel', { open: chips > 0 }, h('summary', icon('filter'), 'الفلاتر', chips > 0 && h('span.badge', digits(chips))), filterFields(ui.find, set)),
    active > 0 && h('div.result-head', { role: 'status' }, h('strong', count(results.length, 'result')), h('button.link-btn', { type: 'button', onClick: () => set({ ...NO_FILTERS }) }, 'مسح الفلاتر')),
    !active ? h('p.empty', 'اكتب كلمة أو اختر فلترًا لعرض النتائج')
      : !results.length ? h('div.empty', h('strong', 'لا توجد نتائج'), h('p', 'جرّب كلمة أخرى أو امسح بعض الفلاتر.'))
        : h('div.results', results.slice(0, limit).map((x) => card(x, { draggable: false, where: whereText(x) }))),
    results.length > limit && h('button.btn.more', { type: 'button', onClick: () => { ui.limits.search = limit + PAGE; app.render(); } }, `عرض المزيد (${digits(results.length - limit)})`));
}
