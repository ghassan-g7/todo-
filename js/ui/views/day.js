// شاشة اليوم: الترويسة والأسبوع واللوحة والقائمة وسجل المهام المرحّلة.
import { addDays, parseKey, toKey, weekOf } from '../../core/dates.js';
import { tr, tx } from '../../core/i18n.js';
import { count, dayName, listText, longDate, num, ratio, shortDate } from '../../core/text.js';
import { board, daySummary, dayTasks, filterCount, isDone, matcher, movedAway, pinsOn } from '../../core/query.js';
import { styleColumn } from '../../app/columns.js';
import { setPrefs } from '../../app/organize.js';
import { rollover } from '../../app/tasks.js';
import { columnName, columnThen } from '../exports.js';
import { app } from '../ctx.js';
import { fit, h, icon } from '../dom.js';
import { openMenu, toast } from '../overlay.js';
import { pickDate } from '../datepicker.js';
import * as cmd from '../commands.js';
import { newTask, openDetails } from '../details.js';
import { filterDialog } from './search.js';
import { card } from './card.js';

function dateHeader() {
  const { ui, state, prefs } = app;
  const { total, done } = daySummary(state, ui.date);
  const list = prefs.dayView === 'list';
  const other = tr(list ? 'day.asBoard' : 'day.asList');
  const n = filterCount(ui.filters);
  const jump = async () => { const k = await pickDate({ title: tx('day.jump'), value: ui.date }); if (k) app.selectDate(k); };
  return h('div.date-head',
    h('div.date-title',
      h('button.cal-btn', { type: 'button', 'aria-label': tr('day.pick'), title: tr('day.pick'), 'data-focus': 'cal', onClick: jump }, icon('calendar')),
      h('h1', { tabindex: -1, 'data-focus': 'home' }, longDate(ui.date)),
      h('span.day-progress', total ? tr('day.progress', { done: num(done), total: num(total) }) : tr('day.noTasks'))),
    h('div.date-tools',
      h('div.tools',
        h('button.icon-btn', { type: 'button', 'data-focus': 'view-switch', 'aria-label': other, title: other, onClick: () => app.run((t) => setPrefs(t, { dayView: list ? 'board' : 'list' })) }, icon(list ? 'board' : 'list')),
        h('button.icon-btn', { type: 'button', class: n && 'on', 'data-focus': 'filter', 'aria-label': n ? tr('filter.buttonOn', { n: num(n) }) : tr('filter.button'), title: tr('filter.button'), onClick: () => filterDialog() }, icon('filter'), n > 0 && h('span.badge', num(n))),
        h('button.icon-btn', { type: 'button', 'data-focus': 'day-menu', 'aria-haspopup': 'menu', 'aria-label': tr('day.menu'), title: tr('day.menu'), onClick: (e) => cmd.dayMenu(e.currentTarget) }, icon('more'))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': tr('day.prev'), title: tr('day.prev'), 'data-focus': 'prev', onClick: () => app.selectDate(addDays(ui.date, -1)) }, icon('prev')),
        h('button.step-btn.today', { type: 'button', 'data-focus': 'today', onClick: () => app.selectDate(toKey()) }, tr('common.today')),
        h('button.step-btn', { type: 'button', 'aria-label': tr('day.next'), title: tr('day.next'), 'data-focus': 'next', onClick: () => app.selectDate(addDays(ui.date, 1)) }, icon('next')))));
}

function weekStrip() {
  const { ui, state } = app;
  const today = toKey();
  return h('div.week', { role: 'group', 'aria-label': tr('day.week') }, weekOf(ui.date).map((key) => {
    const { total, done, dots } = daySummary(state, key);
    const label = listText([longDate(key), key === today && tr('common.today'), total ? tr('day.weekCell', { tasks: count(total, 'task'), done: num(done) }) : tr('day.noTasks')]);
    return h('button.day', {
      type: 'button', 'data-key': `wd-${parseKey(key).d}-${key}`, 'data-drop-day': key, 'data-focus': `day-${key}`,
      class: [key === ui.date && 'on', key === today && 'is-today'],
      'aria-label': label, 'aria-pressed': String(key === ui.date), 'aria-current': key === today ? 'date' : null,
      onClick: () => app.selectDate(key),
    },
    h('span.day-name', fit(dayName(key), dayName(key, 'short'))), h('span.day-num', num(parseKey(key).d)),
    h('span.dots', { 'aria-hidden': 'true' }, dots.map((c) => h('span.dot', { 'data-color': c }))));
  }));
}

function pins() {
  const items = pinsOn(app.state, app.ui.date);
  if (!items.length) return null;
  return h('section.pins', { 'data-key': 'pins', 'aria-label': tr('day.topLabel') }, h('span.pins-title', icon('star'), tr('day.top')),
    items.map((x) => h('button.pin-chip', { type: 'button', 'data-key': `pin-${x.id}`, 'data-color': app.state.columns.get(x.columnId)?.color, onClick: () => openDetails(x.id) }, h('span.dot', { 'data-color': app.state.columns.get(x.columnId)?.color }), h('span', { dir: 'auto' }, x.title))));
}

function moved() {
  const { ui, state } = app;
  const items = movedAway(state, ui.date);
  if (!items.length) return null;
  return h('section.moved', { 'data-key': 'moved' },
    h('button.moved-head', { type: 'button', 'aria-expanded': String(ui.movedOpen), 'data-focus': 'moved', onClick: () => { ui.movedOpen = !ui.movedOpen; app.render(); } },
      icon('forward'), h('span', tr('day.moved')), h('span.count', num(items.length)), icon(ui.movedOpen ? 'up' : 'down', 'caret')),
    ui.movedOpen && h('ul.moved-list', items.map((ev) => {
      const task = state.tasks.get(ev.taskId);
      return h('li', { 'data-key': ev.id },
        h('span.moved-badge', tr('day.movedBadge')),
        h('span.moved-title', { dir: 'auto' }, ev.snapshot.title),
        h('span.moved-state', h('span.dot', { 'data-color': ev.snapshot.color ?? 'gray' }), h('bdi', columnThen(ev)),
          ev.snapshot.steps && ` · ${ratio(...ev.snapshot.steps)}`),
        h('span.moved-to', tr('day.movedTo', { date: ev.to.date ? longDate(ev.to.date) : columnName(state.columns.get('later')) })),
        task && h('button.link-btn', { type: 'button', onClick: () => cmd.showTask(ev.taskId) }, tr('day.movedShow')));
    })));
}

function quickForm(columnId) {
  const { ui } = app;
  const quick = ui.quick;
  const templates = [...app.state.templates.values()];
  const selected = app.state.templates.get(quick.templateId);
  const submit = (e) => {
    e.preventDefault();
    cmd.addFrom(e.currentTarget.querySelector('input'), { date: ui.date, columnId, templateId: selected?.id });
  };
  const close = () => { ui.quick = null; app.savePlace(); app.render(); document.querySelector(`[data-focus="add-${CSS.escape(columnId)}"]`)?.focus(); };
  return h('form.quick', { 'data-key': `quick-${columnId}`, onSubmit: submit },
    h('input.quick-input', {
      type: 'text', value: ui.quick.text, maxlength: 200, placeholder: selected?.fields.title || tr('new.title'), 'aria-label': tr('new.quickLabel', { column: columnName(app.state.columns.get(columnId)) }),
      autocomplete: 'off', enterkeyhint: 'done', dir: 'auto',
      onInput: (e) => { if (ui.quick) { ui.quick.text = e.target.value; app.savePlace(); } },
      onKeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } },
      onBlur: () => setTimeout(() => { if (ui.quick?.columnId === columnId && !ui.quick.text.trim() && !ui.quick.templateId && !document.activeElement?.closest('.quick, dialog') && document.hasFocus()) { ui.quick = null; app.render(); } }, 150),
    }),
    h('div.quick-options',
      templates.length ? h('label.quick-template', icon('template'), h('select', {
        'aria-label': tr('new.fromTemplate'), value: selected?.id ?? '',
        onChange: (e) => {
          quick.templateId = e.target.value || null;
          app.savePlace(); app.render();
          e.target.form?.querySelector('input')?.focus();
        },
      }, h('option', { value: '' }, tr('new.fromTemplate')),
      templates.map((tpl) => h('option', { value: tpl.id }, tpl.name))))
        : h('button.btn.quick-empty', { type: 'button', onClick: () => toast(tx('settings.noTemplates'), { key: 'no-templates' }) },
          icon('template'), tr('new.fromTemplate')),
      columnId !== 'later' && h('button.btn.quick-repeat', { type: 'button', onClick: () => newTask({ quick }) },
        icon('repeat'), tr('task.repeat'))),
    h('div.quick-row', h('button.btn.primary', { type: 'submit' }, tr('common.add')), h('button.btn', { type: 'button', onClick: close }, tr('common.cancel'))));
}

export function openQuick(columnId) {
  app.ui.quick = { columnId, text: '' };
  app.render();
  const input = document.querySelector('.quick-input');
  input?.focus();
  input?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const addButton = (column) => h('button.add-btn', { type: 'button', 'data-key': `add-${column.id}`, 'data-focus': `add-${column.id}`, 'aria-label': tr('new.addTo', { column: columnName(column) }), onClick: () => openQuick(column.id) }, icon('plus'), tr('new.add'));

function laneHead(column, total, shown) {
  return h('header.lane-head',
    h('span.status', { 'data-color': column.color, 'data-role': column.role }, column.role === 'done' && icon('check')),
    h('h2', h('bdi', columnName(column))),
    column.id === 'later' && h('span.global-mark', { role: 'img', title: tr('lane.global'), 'aria-label': tr('lane.global') }, '∞'),
    h('span.count', { 'aria-label': count(total, 'task') }, shown === total ? num(total) : ratio(shown, total)),
    h('button.icon-btn.lane-menu', { type: 'button', 'aria-haspopup': 'menu', 'data-focus': `lane-${column.id}`, 'aria-label': tr('lane.options', { column: columnName(column) }), onClick: (e) => cmd.columnMenu(column.id, e.currentTarget) }, icon('more')));
}

function boardView(lanes, empty) {
  const { ui } = app;
  return h('div.board', {
    'data-key': 'board', 'data-scroll': 'x',
    onScroll: (e) => {
      const box = e.currentTarget.getBoundingClientRect();
      const kids = [...e.currentTarget.children];
      const i = kids.findIndex((n) => { const r = n.getBoundingClientRect(); return r.left + r.width / 2 > box.left && r.left + r.width / 2 < box.right; });
      if (i !== -1 && i !== ui.stage) { ui.stage = i; app.renderStage(); }
    },
  }, lanes.map(({ column, tasks, total }) => {
    if (column.collapsed) {
      return h('section.lane.collapsed', { 'data-key': `lane-${column.id}`, 'data-lane': column.id, 'data-color': column.color, 'aria-label': columnName(column) },
        h('button.lane-open', { type: 'button', 'aria-label': tr('lane.expandItem', { column: columnName(column), tasks: count(total, 'task') }), onClick: () => app.run((t) => styleColumn(t, column.id, { collapsed: false })) },
          h('span.status', { 'data-color': column.color, 'data-role': column.role }, column.role === 'done' && icon('check')),
          h('span.count', num(total)), h('span.lane-vertical', h('bdi', columnName(column)))));
    }
    return h('section.lane', { 'data-key': `lane-${column.id}`, 'data-lane': column.id, 'data-color': column.color, 'data-role': column.role, 'aria-label': tr('lane.label', { column: columnName(column), tasks: count(total, 'task') }) },
      laneHead(column, total, tasks.length),
      h('div.lane-list', { 'data-list': column.id, 'data-scroll': 'y' },
        tasks.map((x) => card(x)),
        empty && column.id === empty && h('p.lane-hint', { 'data-end': true }, tr(app.state.tasks.size ? 'day.emptyHint' : 'day.firstHint'))),
      ui.quick?.columnId === column.id ? quickForm(column.id) : addButton(column));
  }));
}

const LIST_FILTERS = ['all', 'active', 'done'];

function listView(lanes, everything) {
  const { ui, state } = app;
  const shown = lanes.flatMap((l) => l.tasks);
  const select = ui.selecting;
  const picked = select ? shown.filter((x) => select.has(x.id)) : [];
  const target = select ? picked : shown.filter((x) => x.date);
  const { date } = ui;
  const act = (verb) => tx(`list.${verb}.${select ? 'picked' : ui.listFilter}`, { tasks: () => count(verb === 'move' ? target.filter((x) => x.date && !isDone(state, x)).length : target.length, 'task'), date: () => shortDate(date) });
  return h('div.list-view', { 'data-key': 'list', 'data-scroll': 'y' },
    h('div.list-bar',
      h('div.seg', { role: 'group', 'aria-label': tr('list.filter') }, LIST_FILTERS.map((k) =>
        h('button', { type: 'button', 'aria-pressed': String(ui.listFilter === k), onClick: () => { ui.listFilter = k; ui.selecting = null; app.render(); } }, tr(`list.${k}`),
          h('span.count', num(k === 'all' ? everything.length : everything.filter((x) => isDone(state, x) === (k === 'done')).length))))),
      h('div.list-actions',
        shown.length > 0 && h('button.btn.small', { type: 'button', 'aria-pressed': String(!!select), 'data-focus': 'select', onClick: () => { ui.selecting = select ? null : new Set(); app.render(); } }, tr(select ? 'list.selectEnd' : 'list.select')),
        select && h('button.btn.small', { type: 'button', onClick: () => { ui.selecting = new Set(picked.length === shown.length ? [] : shown.map((x) => x.id)); app.render(); } }, tr(picked.length === shown.length ? 'list.selectNone' : 'common.selectAll')),
        h('button.btn.small', { type: 'button', 'aria-haspopup': 'menu', 'data-focus': 'bulk', disabled: !target.length, onClick: (e) => openMenu(e.currentTarget, [
          { label: act('move'), icon: 'forward', disabled: !target.some((x) => x.date && !isDone(state, x)), run: () => bulkMove(target.filter((x) => x.date)) },
          { label: act('archive'), icon: 'archive', run: async () => { await cmd.archive(target.map((x) => x.id)); ui.selecting = null; app.render(); } },
          { label: act('trash'), icon: 'trash', danger: true, run: async () => { await cmd.trash(target.map((x) => x.id)); ui.selecting = null; app.render(); } },
        ], { title: tx('list.bulk') }) }, select ? tr('list.bulkOn', { n: num(picked.length) }) : tr('list.bulk')))),
    lanes.filter((l) => l.tasks.length || (ui.listFilter === 'all' && !select)).map(({ column, tasks, total }) =>
      h('section.group', { 'data-key': `group-${column.id}`, 'data-lane': column.id, 'data-color': column.color, 'aria-label': columnName(column) },
        laneHead(column, total, tasks.length),
        h('div.group-list', { 'data-list': column.id }, tasks.map((x) => card(x, { select }))),
        !select && ui.listFilter !== 'done' && (ui.quick?.columnId === column.id ? quickForm(column.id) : column.role !== 'done' && addButton(column)))));
}

async function bulkMove(tasks) {
  const date = await pickDate({ title: tx('rollover.to'), value: addDays(app.ui.date, 1), note: tx('rollover.note') });
  if (!date || date === app.ui.date) return;
  await app.run((t) => rollover(t, tasks.map((x) => x.id), date), { onSuccess: ({ value, op }) => op && cmd.saved(tx('rollover.done', { tasks: () => count(value, 'task'), day: () => cmd.nearDate(date) }), op) });
  app.ui.selecting = null;
  app.render();
}

export function dayView() {
  const { ui, state, prefs } = app;
  const list = prefs.dayView === 'list';
  const lanes = board(state, ui.date, cmd.visible);
  const all = [...dayTasks(state, ui.date), ...dayTasks(state, 'later')];
  const shown = lanes.reduce((n, l) => n + l.tasks.length, 0);
  const filtered = filterCount(ui.filters) > 0;
  const notes = [pins(), moved()].filter(Boolean);
  const hint = lanes.find((l) => l.column.id === 'todo' && !l.column.collapsed) ?? lanes.find((l) => l.column.role !== 'done' && !l.column.collapsed);
  return h('div.view.day-view', { class: list && 'as-list', 'data-key': 'day' },
    dateHeader(), weekStrip(), notes.length > 0 && h('div.day-notes', { 'data-key': 'notes' }, notes),
    filtered && h('div.filter-note', { role: 'status', 'data-key': 'filter-note' }, icon('filter'),
      h('span', shown ? tr('day.filtered', { shown: num(shown), tasks: count(all.length, 'task') }) : tr(all.length ? 'day.filteredNone' : 'day.filteredEmpty')),
      h('button.link-btn', { type: 'button', onClick: cmd.clearFilters }, tr('filter.clear'))),
    !list && h('div.stages', { 'data-key': 'stages', 'aria-hidden': 'true' }, lanes.map((l, i) => h('span', { class: i === ui.stage && 'on', 'data-color': l.column.color }))),
    list ? listView(lanes, all.filter(matcher(state, ui.filters))) : boardView(lanes, all.length ? null : hint?.column.id),
    list && !shown && !filtered && h('p.empty', tr({ all: 'day.emptyAll', active: 'day.emptyActive', done: 'day.emptyDone' }[ui.listFilter])));
}
