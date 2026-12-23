// شاشة اليوم: الترويسة والأسبوع واللوحة والقائمة وسجل المهام المرحّلة.
import { addDays, parseKey, toKey, weekOf } from '../../core/dates.js';
import { count, dayName, digits, longDate, shortDate } from '../../core/text.js';
import { board, daySummary, dayTasks, filterCount, isDone, matcher, movedAway, pinsOn } from '../../core/query.js';
import { styleColumn } from '../../app/columns.js';
import { setPrefs } from '../../app/organize.js';
import { rollover } from '../../app/tasks.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { openMenu } from '../overlay.js';
import { pickDate } from '../datepicker.js';
import * as cmd from '../commands.js';
import { openDetails } from '../details.js';
import { filterDialog } from './search.js';
import { card } from './card.js';

function dateHeader() {
  const { ui, state, prefs } = app;
  const { total, done } = daySummary(state, ui.date);
  const list = prefs.dayView === 'list';
  const n = filterCount(ui.filters);
  const jump = async () => { const k = await pickDate({ title: 'الانتقال إلى تاريخ', value: ui.date }); if (k) app.selectDate(k); };
  return h('div.date-head',
    h('div.date-title',
      h('button.cal-btn', { type: 'button', 'aria-label': 'اختيار تاريخ', title: 'اختيار تاريخ', 'data-focus': 'cal', onClick: jump }, icon('calendar')),
      h('h1', { tabindex: -1, 'data-focus': 'home' }, longDate(ui.date)),
      h('span.day-progress', total ? `${digits(done)} من ${digits(total)} منجزة` : 'لا توجد مهام')),
    h('div.date-tools',
      h('div.tools',
        h('button.icon-btn', { type: 'button', 'data-focus': 'view-switch', 'aria-label': list ? 'عرض اللوحة' : 'عرض القائمة', title: list ? 'عرض اللوحة' : 'عرض القائمة', onClick: () => app.run((t) => setPrefs(t, { dayView: list ? 'board' : 'list' })) }, icon(list ? 'board' : 'list')),
        h('button.icon-btn', { type: 'button', class: n && 'on', 'data-focus': 'filter', 'aria-label': n ? `تصفية، ${digits(n)} مفعّلة` : 'تصفية', title: 'تصفية', onClick: () => filterDialog() }, icon('filter'), n > 0 && h('span.badge', digits(n))),
        h('button.icon-btn', { type: 'button', 'data-focus': 'day-menu', 'aria-haspopup': 'menu', 'aria-label': 'خيارات اليوم', title: 'خيارات اليوم', onClick: (e) => cmd.dayMenu(e.currentTarget) }, icon('more'))),
      h('div.stepper-day',
        h('button.step-btn', { type: 'button', 'aria-label': 'اليوم السابق', title: 'اليوم السابق', 'data-focus': 'prev', onClick: () => app.selectDate(addDays(ui.date, -1)) }, icon('right')),
        h('button.step-btn.today', { type: 'button', 'data-focus': 'today', onClick: () => app.selectDate(toKey()) }, 'اليوم'),
        h('button.step-btn', { type: 'button', 'aria-label': 'اليوم التالي', title: 'اليوم التالي', 'data-focus': 'next', onClick: () => app.selectDate(addDays(ui.date, 1)) }, icon('left')))));
}

function weekStrip() {
  const { ui, state } = app;
  const today = toKey();
  return h('div.week', { role: 'group', 'aria-label': 'أيام الأسبوع' }, weekOf(ui.date).map((key) => {
    const { total, done, dots } = daySummary(state, key);
    const label = `${longDate(key)}${key === today ? '، اليوم' : ''}، ${total ? `${count(total, 'task')}، المنجز ${digits(done)}` : 'لا توجد مهام'}`;
    return h('button.day', {
      type: 'button', 'data-key': `wd-${parseKey(key).d}-${key}`, 'data-drop-day': key, 'data-focus': `day-${key}`,
      class: [key === ui.date && 'on', key === today && 'is-today'],
      'aria-label': label, 'aria-pressed': String(key === ui.date), 'aria-current': key === today ? 'date' : null,
      onClick: () => app.selectDate(key),
    },
    h('span.day-name', dayName(key)), h('span.day-num', digits(parseKey(key).d)),
    h('span.dots', { 'aria-hidden': 'true' }, dots.map((c) => h('span.dot', { 'data-color': c }))));
  }));
}

function pins() {
  const items = pinsOn(app.state, app.ui.date);
  if (!items.length) return null;
  return h('section.pins', { 'aria-label': 'أهم ثلاث مهام' }, h('span.pins-title', icon('star'), 'الأهم اليوم'),
    items.map((x) => h('button.pin-chip', { type: 'button', 'data-key': `pin-${x.id}`, 'data-color': app.state.columns.get(x.columnId)?.color, onClick: () => openDetails(x.id) }, h('span.dot', { 'data-color': app.state.columns.get(x.columnId)?.color }), h('span', x.title))));
}

function moved() {
  const { ui, state } = app;
  const items = movedAway(state, ui.date);
  if (!items.length) return null;
  return h('section.moved',
    h('button.moved-head', { type: 'button', 'aria-expanded': String(ui.movedOpen), 'data-focus': 'moved', onClick: () => { ui.movedOpen = !ui.movedOpen; app.render(); } },
      icon('forward'), h('span', 'المهام المرحّلة'), h('span.count', digits(items.length)), icon(ui.movedOpen ? 'up' : 'down', 'caret')),
    ui.movedOpen && h('ul.moved-list', items.map((ev) => {
      const task = state.tasks.get(ev.taskId);
      return h('li', { 'data-key': ev.id },
        h('span.moved-badge', 'رُحّلت'),
        h('span.moved-title', { dir: 'auto' }, ev.snapshot.title),
        h('span.moved-state', h('span.dot', { 'data-color': ev.snapshot.color ?? 'gray' }), ev.snapshot.columnName,
          ev.snapshot.steps && ` · ${digits(ev.snapshot.steps[0])} من ${digits(ev.snapshot.steps[1])}`),
        h('span.moved-to', `إلى ${longDate(ev.to.date)}`),
        task && h('button.link-btn', { type: 'button', onClick: () => cmd.showTask(ev.taskId) }, 'عرض المهمة الحالية'));
    })));
}

function quickForm(columnId) {
  const { ui } = app;
  const submit = () => {
    const { text } = ui.quick;
    const input = document.activeElement;
    cmd.quickAdd({ title: text, date: ui.date, columnId }, {
      onSuccess: () => {
        if (ui.quick?.columnId !== columnId) return;
        ui.quick = { columnId, text: '' };
        if (input?.matches?.('.quick-input')) input.value = '';
        app.render();
      },
    });
  };
  const close = () => { ui.quick = null; app.render(); document.querySelector(`[data-focus="add-${CSS.escape(columnId)}"]`)?.focus(); };
  return h('form.quick', { 'data-key': `quick-${columnId}`, onSubmit: (e) => { e.preventDefault(); submit(); } },
    h('input.quick-input', {
      type: 'text', value: ui.quick.text, maxlength: 200, placeholder: 'عنوان المهمة', 'aria-label': `عنوان مهمة جديدة في ${app.state.columns.get(columnId).name}`,
      autocomplete: 'off', enterkeyhint: 'done', dir: 'auto',
      onInput: (e) => { ui.quick.text = e.target.value; },
      onKeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } },
      onBlur: () => setTimeout(() => { if (ui.quick?.columnId === columnId && !ui.quick.text.trim() && !document.activeElement?.closest('.quick') && document.hasFocus()) { ui.quick = null; app.render(); } }, 150),
    }),
    h('div.quick-row', h('button.btn.primary', { type: 'submit' }, 'إضافة'), h('button.btn', { type: 'button', onClick: close }, 'إلغاء')));
}

export function openQuick(columnId) {
  app.ui.quick = { columnId, text: '' };
  app.render();
  const input = document.querySelector('.quick-input');
  input?.focus();
  input?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const addButton = (column) => h('button.add-btn', { type: 'button', 'data-key': `add-${column.id}`, 'data-focus': `add-${column.id}`, 'aria-label': `إضافة مهمة إلى ${column.name}`, onClick: () => openQuick(column.id) }, icon('plus'), 'إضافة مهمة');

function laneHead(column, total, shown) {
  return h('header.lane-head',
    h('span.status', { 'data-color': column.color, 'data-role': column.role }, column.role === 'done' && icon('check')),
    h('h2', column.name),
    h('span.count', { 'aria-label': count(total, 'task') }, shown === total ? digits(total) : `${digits(shown)} من ${digits(total)}`),
    h('button.icon-btn.lane-menu', { type: 'button', 'aria-haspopup': 'menu', 'data-focus': `lane-${column.id}`, 'aria-label': `خيارات عمود ${column.name}`, onClick: (e) => cmd.columnMenu(column.id, e.currentTarget) }, icon('more')));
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
      return h('section.lane.collapsed', { 'data-key': `lane-${column.id}`, 'data-lane': column.id, 'aria-label': column.name },
        h('button.lane-open', { type: 'button', 'aria-label': `توسيع عمود ${column.name}، ${count(total, 'task')}`, onClick: () => app.run((t) => styleColumn(t, column.id, { collapsed: false })) },
          h('span.status', { 'data-color': column.color, 'data-role': column.role }, column.role === 'done' && icon('check')),
          h('span.count', digits(total)), h('span.lane-vertical', column.name)));
    }
    return h('section.lane', { 'data-key': `lane-${column.id}`, 'data-lane': column.id, 'data-role': column.role, 'aria-label': `${column.name}، ${count(total, 'task')}` },
      laneHead(column, total, tasks.length),
      h('div.lane-list', { 'data-list': column.id, 'data-scroll': 'y' },
        tasks.map((x) => card(x)),
        empty && column.id === empty && h('p.lane-hint', { 'data-end': true }, app.state.tasks.size ? 'لا توجد مهام لهذا اليوم' : 'ابدأ يومك بإضافة أول مهمة')),
      ui.quick?.columnId === column.id ? quickForm(column.id) : addButton(column));
  }));
}

export const LIST_FILTERS = { all: 'الكل', active: 'النشطة', done: 'المنجزة' };

function listView(lanes, everything) {
  const { ui, state } = app;
  const shown = lanes.flatMap((l) => l.tasks);
  const select = ui.selecting;
  const picked = select ? shown.filter((x) => select.has(x.id)) : [];
  const day = shortDate(ui.date);
  const kind = { all: 'الظاهرة', active: 'النشطة', done: 'المنجزة' }[ui.listFilter];
  const target = select ? picked : shown;
  const n = count(target.length, 'task');
  const which = select ? 'المحددة' : kind;
  const act = (verb) => `${verb} المهام ${which}: ${n} · ${day}`;
  return h('div.list-view', { 'data-key': 'list', 'data-scroll': 'y' },
    h('div.list-bar',
      h('div.seg', { role: 'group', 'aria-label': 'تصفية القائمة' }, Object.entries(LIST_FILTERS).map(([k, name]) =>
        h('button', { type: 'button', 'aria-pressed': String(ui.listFilter === k), onClick: () => { ui.listFilter = k; ui.selecting = null; app.render(); } }, name,
          h('span.count', digits(k === 'all' ? everything.length : everything.filter((x) => isDone(state, x) === (k === 'done')).length))))),
      h('div.list-actions',
        shown.length > 0 && h('button.btn.small', { type: 'button', 'aria-pressed': String(!!select), 'data-focus': 'select', onClick: () => { ui.selecting = select ? null : new Set(); app.render(); } }, select ? 'إنهاء التحديد' : 'تحديد'),
        select && h('button.btn.small', { type: 'button', onClick: () => { ui.selecting = new Set(picked.length === shown.length ? [] : shown.map((x) => x.id)); app.render(); } }, picked.length === shown.length ? 'إلغاء تحديد الكل' : 'تحديد الكل'),
        h('button.btn.small', { type: 'button', 'aria-haspopup': 'menu', 'data-focus': 'bulk', disabled: !target.length, onClick: (e) => openMenu(e.currentTarget, [
          { label: act('ترحيل'), icon: 'forward', disabled: !target.some((x) => !isDone(state, x)), run: () => bulkMove(target) },
          { label: act('أرشفة'), icon: 'archive', run: async () => { await cmd.archive(target.map((x) => x.id)); ui.selecting = null; app.render(); } },
          { label: act('حذف'), icon: 'trash', danger: true, run: async () => { await cmd.trash(target.map((x) => x.id)); ui.selecting = null; app.render(); } },
        ], { title: 'إجراءات جماعية' }) }, select ? `إجراء على ${digits(picked.length)}` : 'إجراءات جماعية'))),
    lanes.filter((l) => l.tasks.length || (ui.listFilter === 'all' && !select)).map(({ column, tasks, total }) =>
      h('section.group', { 'data-key': `group-${column.id}`, 'data-lane': column.id, 'aria-label': column.name },
        laneHead(column, total, tasks.length),
        h('div.group-list', { 'data-list': column.id }, tasks.map((x) => card(x, { select }))),
        !select && ui.listFilter !== 'done' && (ui.quick?.columnId === column.id ? quickForm(column.id) : column.role !== 'done' && addButton(column)))));
}

async function bulkMove(tasks) {
  const date = await pickDate({ title: 'ترحيل إلى', value: addDays(app.ui.date, 1), note: 'تُرحّل المهام غير المنجزة فقط.' });
  if (!date || date === app.ui.date) return;
  await app.run((t) => rollover(t, tasks.map((x) => x.id), date), { onSuccess: ({ value, op }) => op && cmd.saved(`رُحّلت ${count(value, 'task')} إلى ${cmd.nearDate(date)}`, op) });
  app.ui.selecting = null;
  app.render();
}

export function dayView() {
  const { ui, state, prefs } = app;
  const list = prefs.dayView === 'list';
  const lanes = board(state, ui.date, cmd.visible);
  const all = dayTasks(state, ui.date);
  const shown = lanes.reduce((n, l) => n + l.tasks.length, 0);
  const filtered = filterCount(ui.filters) > 0;
  const hint = lanes.find((l) => l.column.id === 'todo' && !l.column.collapsed) ?? lanes.find((l) => l.column.role !== 'done' && !l.column.collapsed);
  return h('div.view.day-view', { class: list && 'as-list', 'data-key': 'day' },
    dateHeader(), weekStrip(), pins(), moved(),
    filtered && h('div.filter-note', { role: 'status', 'data-key': 'filter-note' }, icon('filter'),
      h('span', shown ? `يظهر ${digits(shown)} من ${count(all.length, 'task')}` : all.length ? 'لا توجد نتائج تطابق الفلاتر في هذا اليوم' : 'لا توجد مهام في هذا اليوم'),
      h('button.link-btn', { type: 'button', onClick: cmd.clearFilters }, 'مسح الفلاتر')),
    !list && h('div.stages', { 'data-key': 'stages', 'aria-hidden': 'true' }, lanes.map((l, i) => h('span', { class: i === ui.stage && 'on', 'data-color': l.column.color }))),
    list ? listView(lanes, all.filter(matcher(state, ui.filters))) : boardView(lanes, all.length ? null : hint?.column.id),
    list && !shown && !filtered && h('p.empty', ui.listFilter === 'all' ? 'لا توجد مهام لهذا اليوم' : ui.listFilter === 'done' ? 'لا توجد مهام منجزة في هذا اليوم' : 'لا توجد مهام نشطة في هذا اليوم'));
}
