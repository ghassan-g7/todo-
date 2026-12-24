// البحث والتصفية.
import { tr, tx } from '../../core/i18n.js';
import { byName, count, longDate, num } from '../../core/text.js';
import { columns, FILTER_KEYS, filterCount, NO_FILTERS, search } from '../../core/query.js';
import { columnName, PRIORITIES } from '../exports.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { openDialog } from '../overlay.js';
import { card } from './card.js';

const TIMING = ['overdue', 'today', 'week', 'none'];
const PAGE = 100;

function groups() {
  const { state } = app;
  const named = (store) => [...state[store].values()].sort(byName).map((x) => [x.id, x.name, x.color]);
  const labels = named('labels');
  const projects = named('projects');
  return {
    status: columns(state).map((c) => [c.id, columnName(c), c.color]),
    priority: [...PRIORITIES, 'none'].map((k) => [k, tr(`priority.${k}`)]),
    timing: TIMING.map((k) => [k, tr(`timing.${k}`)]),
    label: labels.length ? [...labels, ['none', tr('filter.noLabel')]] : [],
    project: projects.length ? [...projects, ['none', tr('filter.noProject')]] : [],
  };
}

function filterFields(filters, onChange) {
  return Object.entries(groups()).filter(([, options]) => options.length).map(([key, options]) =>
    h('fieldset.filter-group', { 'data-key': `f-${key}` }, h('legend', tr(`filter.${key}`)), h('div.chips', options.map(([value, name, color]) => h('button.chip', {
      type: 'button', 'data-key': `${key}-${value}`, 'aria-pressed': String(filters[key].includes(value)),
      onClick: () => onChange({ ...filters, [key]: filters[key].includes(value) ? filters[key].filter((x) => x !== value) : [...filters[key], value] }),
    }, color && h('span.dot', { 'data-color': color }), h('bdi', name))))));
}

/** تصفية لوحة اليوم وقائمته. */
export function filterDialog() {
  const { ui } = app;
  const d = openDialog({
    title: tx('filter.title'), className: 'filters',
    render: () => [
      h('label.field', h('span', tr('filter.text')), h('input', { type: 'search', value: ui.filters.text, placeholder: tr('filter.textHint'), dir: 'auto', onInput: (e) => { ui.filters = { ...ui.filters, text: e.target.value }; app.render(); } })),
      filterFields(ui.filters, (next) => { ui.filters = next; app.render(); d.refresh(); }),
    ],
    footer: () => [
      h('button.btn.primary', { type: 'button', onClick: () => d.close() }, tr('common.done')),
      h('button.btn', { type: 'button', disabled: !filterCount(ui.filters), onClick: () => { ui.filters = { ...NO_FILTERS }; app.render(); d.close(); } }, tr('filter.clear')),
    ],
  });
}

const whereText = (x) => (x.date ? tr('stored.place', { date: longDate(x.date), column: columnName(app.state.columns.get(x.columnId)) }) : columnName(app.state.columns.get(x.columnId)) || tr('nav.inbox'));

export function searchView() {
  const { ui, state } = app;
  const active = filterCount(ui.find);
  const day = ui.findScope === 'day' ? ui.date : null;
  const results = active ? search(state, ui.find, { date: day }) : [];
  const limit = ui.limits.search ?? PAGE;
  const set = (next) => { ui.find = next; ui.limits.search = PAGE; app.render(); };
  const clear = () => { set({ ...NO_FILTERS }); document.querySelector('.filter-panel').open = false; };
  const chips = FILTER_KEYS.reduce((n, k) => n + ui.find[k].length, 0);
  return h('div.view.page', { 'data-key': 'search', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, tr('nav.search'))),
    h('div.search-box', icon('search'), h('input', {
      type: 'search', value: ui.find.text, placeholder: tr('search.hint'), 'aria-label': tr('search.label'), 'data-focus': 'search-input', dir: 'auto', autocomplete: 'off',
      onInput: (e) => set({ ...ui.find, text: e.target.value }),
    })),
    h('div', h('div.seg', { role: 'group', 'aria-label': tr('search.scope') }, [['all', tr('search.allDates')], ['day', longDate(ui.date)]].map(([k, name]) =>
      h('button', { type: 'button', 'aria-pressed': String(ui.findScope === k), onClick: () => { ui.findScope = k; app.render(); } }, name)))),
    h('details.filter-panel', { open: chips > 0 }, h('summary', icon('filter'), tr('filter.panel'), chips > 0 && h('span.badge', num(chips))), filterFields(ui.find, set)),
    active > 0 && h('div.result-head', { role: 'status' }, h('strong', count(results.length, 'result')), h('button.link-btn', { type: 'button', onClick: clear }, tr('filter.clear'))),
    !active ? h('p.empty', tr('search.start'))
      : !results.length ? h('div.empty', h('strong', tr('common.noResults')), h('p', tr('search.noneHint')))
        : h('div.results', results.slice(0, limit).map((x) => card(x, { draggable: false, where: whereText(x) }))),
    results.length > limit && h('button.btn.more', { type: 'button', onClick: () => { ui.limits.search = limit + PAGE; app.render(); } }, tr('common.more', { n: num(results.length - limit) })));
}
