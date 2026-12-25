// أوامر المستخدم: تنفّذ العملية ثم تعرض نتيجتها وخيار التراجع. لا رسالة نجاح قبل نجاح الحفظ.
import { addDays, toKey, weekOf } from '../core/dates.js';
import { parts, tr, tx } from '../core/i18n.js';
import { byRank } from '../core/rank.js';
import { count, dayName, duration, longDate, num, shortDate } from '../core/text.js';
import { DEFAULT_COLUMNS, isHexColor } from '../core/schema.js';
import { COLORS, columnName, isLive, NO_FILTERS, SORTS } from './exports.js';
import { board, columns, dayTasks, filterCount, isDone, matcher, pinsOn, stats, steps } from '../core/query.js';
import * as T from '../app/tasks.js';
import * as C from '../app/columns.js';
import * as S from '../app/series.js';
import { saveTemplate, setPrefs, useTemplate } from '../app/organize.js';
import { activeSession, MAX_MINUTES, startFocus } from '../app/focus.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { announce, ask, confirm, openDialog, openMenu, promptText, toast } from './overlay.js';
import { pickDate } from './datepicker.js';

export const task = (id) => app.state.tasks.get(id);

/** اسم اليوم وحده داخل الأسبوع الحالي، والتاريخ كاملاً خارجه حتى لا يلتبس. */
export const nearDate = (date) => {
  const today = toKey();
  if (date === today) return tr('day.near');
  return weekOf(today).includes(date) ? dayName(date) : longDate(date);
};

// قيم مؤجلة لنصوص tx، فتُكتب باللغة المعروضة وقت الرسم
const near = (date) => () => nearDate(date);
const long = (date) => () => longDate(date);
const tasksOf = (n) => () => count(n, 'task');
const nameOf = (columnId) => () => columnName(app.state.columns.get(columnId));

const undoAction = (op) => ({
  label: tx('common.undo'),
  run: async () => { if (await app.run((t) => t, { undo: op })) announce(tr('common.undone')); },
});
export const saved = (text, op, extra = [], key = null) => {
  toast(text, { key, actions: [...extra, ...(op ? [undoAction(op)] : [])] });
};

export function showTask(id) {
  const x = task(id);
  if (!x) return;
  if (x.deletedAt) app.go('trash');
  else if (x.archivedAt) app.go('archive');
  else if (!x.columnId) app.go('inbox');
  else {
    app.openDay(x.date ?? app.ui.date);
    const column = app.state.columns.get(x.columnId);
    app.ui.stage = Math.max(0, columns(app.state).findIndex((c) => c.id === column?.id));
    if (!visible(x)) clearFilters();
  }
  requestAnimationFrame(() => {
    const el = document.querySelector(`[data-key="card-${CSS.escape(id)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1600);
    el.querySelector('.card-title')?.focus({ preventScroll: true });
  });
}

export function visible(x) {
  if (app.prefs.dayView === 'list' && app.ui.listFilter !== 'all'
    && (app.ui.listFilter === 'done') !== isDone(app.state, x)) return false;
  return matcher(app.state, app.ui.filters)(x);
}
export function clearFilters() {
  app.ui.filters = { ...NO_FILTERS };
  app.ui.listFilter = 'all';
  app.render();
}

/* ---------- الإضافة ---------- */

export async function quickAdd({ templateId, ...fields }, { onSuccess, rule, repeatColumn } = {}) {
  await app.run((t) => {
    const task = templateId ? useTemplate(t, templateId, fields) : T.addTask(t, fields);
    if (rule) S.startSeries(t, task, rule, repeatColumn);
    return t.get('tasks', task.id);
  }, {
    onSuccess: ({ value }) => {
      onSuccess?.(value);
      announce(value.date ? tr('new.addedDay', { title: value.title, day: near(value.date) }) : tr(value.columnId === 'later' ? 'new.addedLater' : 'new.addedInbox', { title: value.title }));
      document.querySelector(`[data-key="card-${CSS.escape(value.id)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if ((value.date === app.ui.date || value.columnId === 'later') && app.ui.view === 'board' && !visible(value)) {
        toast(tx('new.hidden'), { actions: [{ label: tx('new.reveal'), run: () => { clearFilters(); showTask(value.id); } }] });
      }
    },
  });
}

const adding = new WeakMap();
/**
 * إضافة من حقل سريع: يُفرَّغ الحقل فوراً فلا تتكرر المهمة بضغطتي Enter ولا يضيع ما يُكتب أثناء الحفظ.
 * عند الفشل يعود النص إلى الحقل.
 */
export async function addFrom(input, where) {
  const text = input.value;
  if ((!text.trim() || where.templateId) && adding.get(input)) return;
  const quick = app.ui.quick;
  const put = (value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  let ok = false;
  put('');
  adding.set(input, (adding.get(input) ?? 0) + 1);
  await quickAdd({ title: text, ...where }, {
    onSuccess: () => {
      ok = true;
      if (where.templateId && app.ui.quick === quick && quick.templateId === where.templateId) {
        quick.templateId = null;
        app.savePlace();
        app.render();
      }
      if (input.value === text) put(''); // نجحت إعادة محاولة بعد عودة النص
      if (input.form?.contains(document.activeElement)) input.focus();
    },
  });
  adding.set(input, adding.get(input) - 1);
  if (!ok && !input.value && input.isConnected) put(text);
}

/** جدولة فكرة من الوارد: يوم ثم عمود. */
export async function schedule(id) {
  const date = await pickDate({ title: tx('move.scheduleTitle'), value: app.ui.date });
  if (!date) return;
  const columnId = await ask({
    title: tx('move.chooseColumn'), text: long(date),
    options: columns(app.state).filter((c) => c.role !== 'done' && c.id !== 'later').map((c) => ({ label: nameOf(c.id), value: c.id, primary: c.id === 'todo' })),
  });
  if (!columnId) return;
  await app.run((t) => T.placeTask(t, id, { date, columnId }), {
    onSuccess: ({ op }) => saved(tx('move.scheduled', { day: near(date) }), op, [{ label: tx('common.view'), run: () => showTask(id) }]),
  });
}

/** تعديل سريع للعنوان من القائمة، دون فتح التفاصيل. */
export async function rename(id) {
  const x = task(id);
  const title = await promptText({ title: tx('card.rename'), label: tx('task.name'), value: x.title, max: Math.max(200, x.title.length) });
  if (title && title !== x.title) await app.run((t) => T.updateTask(t, id, { title }), { onSuccess: ({ op }) => op && saved(tx('card.renamed'), op) });
}

/* ---------- النقل ---------- */

export async function moveTo(id, date) {
  const x = task(id);
  if (!x || x.date === date) return;
  let reopen = false;
  if (x.date && isDone(app.state, x)) {
    const choice = await ask({
      title: tx('move.doneTitle'),
      text: tx('move.doneText', { day: near(date) }),
      options: [{ label: tx('move.doneCopy'), value: 'copy' }, { label: tx('move.doneReopen'), value: 'reopen', primary: false }],
    });
    if (!choice) return;
    if (choice === 'copy') { await copyTo(id, date); return; }
    reopen = true;
  }
  await app.run((t) => T.moveToDate(t, id, date, { reopen }), {
    onSuccess: ({ value, op }) => {
      if (!op) return;
      const late = value.due && value.due.date < value.date;
      saved(tx(late ? 'move.dayLate' : 'move.day', { day: near(date) }), op, [{ label: tx('common.view'), run: () => showTask(id) }]);
    },
  });
}

export async function chooseDate(id) {
  const x = task(id);
  const date = await pickDate({ title: tx('card.toDate'), value: x.date ?? app.ui.date });
  if (date) await moveTo(id, date);
}

export async function moveToColumn(id, columnId, anchors = {}) {
  const before = task(id);
  await app.run((t) => T.placeTask(t, id, { date: before.date ?? app.ui.date, columnId, ...anchors }), {
    onSuccess: ({ op }) => {
      if (!op) return;
      saved(before.columnId === columnId ? tx('move.order') : tx('move.column', { column: nameOf(columnId) }), op, [], 'stage');
    },
  });
}

export async function chooseColumn(id, anchor) {
  const x = task(id);
  await openMenu(anchor, columns(app.state).map((c) => ({
    label: nameOf(c.id), dot: c.color, checked: c.id === x.columnId, run: () => c.id !== x.columnId && moveToColumn(id, c.id),
  })), { title: tx('card.toColumn') });
}

export async function toggle(id) {
  await app.run((t) => T.toggleDone(t, id, app.ui.date), {
    onSuccess: ({ value, op }) => {
      const message = tx(isDone(app.state, value) ? 'card.completed' : 'card.reopened', { title: value.title });
      if (value.prevColumnId === 'later' || value.columnId === 'later') saved(message, op);
      else announce(message());
    },
  });
}

export async function copyTo(id, target = null) {
  const x = task(id);
  const date = target ?? await pickDate({ title: tx('card.copy'), value: x.date });
  if (!date) return;
  const series = x.seriesId && app.state.series.get(x.seriesId);
  const segment = series?.segments.filter((s) => s.from <= x.seriesDate).at(-1);
  const rule = segment?.rule;
  let repeat = false;
  if (rule) {
    const choice = await ask({
      title: tx('move.copyRepeatTitle'), text: tx('move.copyRepeatText'),
      options: [{ label: tx('move.copyOne'), value: 'one' }, { label: tx('move.copyRule'), value: 'rule', primary: false }],
    });
    if (!choice) return;
    repeat = choice === 'rule';
  }
  await app.run((t) => {
    const copy = T.copyTask(t, id, date);
    if (repeat) S.startSeries(t, copy, { ...rule, end: rule.end && rule.end >= date ? rule.end : null }, segment.fields.columnId);
    return copy;
  }, { onSuccess: ({ value, op }) => saved(tx('move.copied', { day: near(date) }), op, [{ label: tx('common.view'), run: () => showTask(value.id) }]) });
}

const visibleLane = (x) => board(app.state, x.date ?? app.ui.date, visible).find((c) => c.column.id === x.columnId)?.tasks.map((y) => y.id) ?? [];

export async function nudge(id, step) {
  const x = task(id);
  await app.run((t) => T.nudge(t, id, step, visibleLane(x)), { onSuccess: () => announce(tr(step < 0 ? 'card.movedUp' : 'card.movedDown')) });
}

export const sortedMessage = (columnId) => {
  const column = app.state.columns.get(columnId);
  toast(tx(column.sort === 'due' ? 'move.sortedDue' : 'move.sortedPriority', { column: nameOf(columnId) }), {
    actions: [{ label: tx('sort.manual'), run: () => app.run((t) => C.styleColumn(t, columnId, { sort: 'manual' })) }],
  });
};

/* ---------- الأرشفة والحذف ---------- */

export async function archive(ids) {
  await app.run((t) => T.archiveTasks(t, ids), {
    onSuccess: ({ op }) => op && saved(ids.length === 1 ? tx('move.archived') : tx('move.archivedMany', { tasks: tasksOf(ids.length) }), op),
  });
}

export async function trash(ids) {
  if (ids.length === 1) {
    const x = task(ids[0]);
    const series = x?.seriesId && app.state.series.get(x.seriesId);
    if (series?.segments.at(-1).rule && x.seriesDate >= series.segments.at(-1).from) {
      const scope = await ask({
        title: tx('move.trashRepeatTitle'), text: tx('move.trashRepeatText'),
        options: [{ label: tx('move.onlyThis'), value: 'one' }, { label: tx('move.thisAndLater'), value: 'rest', danger: true }],
      });
      if (!scope) return;
      if (scope === 'rest') {
        await app.run((t) => S.stopSeriesFrom(t, t.get('tasks', x.id), { trashCurrent: true }), {
          onSuccess: ({ op }) => saved(tx('move.repeatStopped'), op),
        });
        return;
      }
    }
  }
  await app.run((t) => T.trashTasks(t, ids), {
    onSuccess: ({ op }) => op && saved(ids.length === 1 ? tx('move.trashed') : tx('move.trashedMany', { tasks: tasksOf(ids.length) }), op),
  });
}

export async function restore(ids) {
  const missing = ids.map(task).filter((x) => x.date && !app.state.columns.has(x.columnId));
  let fallback = {};
  if (missing.length) {
    const options = columns(app.state).filter((c) => c.role !== 'done');
    const columnId = await ask({
      title: tx('move.lostColumnTitle'), text: tx('move.lostColumnText'),
      options: options.map((c, i) => ({ label: nameOf(c.id), value: c.id, primary: i === 0 })),
    });
    if (!columnId) return;
    fallback = { columnId };
  }
  await app.run((t) => T.restoreTasks(t, ids, fallback), {
    onSuccess: ({ op }) => saved(ids.length === 1 ? tx('move.restored') : tx('move.restoredMany', { tasks: tasksOf(ids.length) }), op,
      ids.length === 1 ? [{ label: tx('common.view'), run: () => showTask(ids[0]) }] : []),
  });
}

/* ---------- التثبيت والتركيز والقوالب ---------- */

export async function pin(id) {
  const x = task(id);
  await app.run((t) => T.pinTask(t, id), {
    onSuccess: async ({ value, op }) => {
      if (value) { if (op) saved(tx('pin.added'), op); return; }
      const replaced = await ask({
        title: tx('pin.fullTitle'), text: tx('pin.fullText'),
        options: pinsOn(app.state, x.date).map((p) => ({ label: p.title, value: p.id, primary: false })),
      });
      if (replaced) await app.run((t) => T.pinTask(t, id, replaced), { onSuccess: ({ op: o }) => saved(tx('pin.replaced'), o) });
    },
  });
}
export const unpin = (id) => app.run((t) => T.unpinTask(t, id), { onSuccess: () => announce(tr('pin.removed')) });

export async function focusOn(id) {
  if (activeSession(app.state)) { toast(tx('error.focusRunning'), { kind: 'error' }); return; }
  const x = task(id);
  let minutes = app.prefs.focusMinutes;
  const d = openDialog({
    title: tx('focus.title'), className: 'ask',
    render: (api) => [
      h('p.dlg-text', { dir: 'auto' }, x.title),
      h('div.chips', [15, 25, 45, 60].map((m) => h('button.chip', {
        type: 'button', 'aria-pressed': String(m === minutes), onClick: () => { minutes = m; api.refresh(); },
      }, duration(m)))),
      h('div.stepper', { role: 'group', 'aria-label': tr('focus.length') },
        iconButton('plus', tr('focus.more'), { onClick: () => { minutes = Math.min(MAX_MINUTES, minutes + 5); api.refresh(); } }),
        h('output', { 'aria-live': 'polite' }, duration(minutes)),
        h('button.icon-btn', { type: 'button', 'aria-label': tr('focus.less'), title: tr('focus.less'), onClick: () => { minutes = Math.max(5, minutes - 5); api.refresh(); } }, h('span.minus', { 'aria-hidden': 'true' }))),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', autofocus: true, onClick: () => api.close(true) }, icon('play'), tr('focus.start')),
      h('button.btn', { type: 'button', onClick: () => api.close() }, tr('common.cancel')),
    ],
  });
  if (!(await d.closed)) return;
  await app.run((t) => {
    startFocus(t, t.get('tasks', id), minutes);
    if (minutes !== app.prefs.focusMinutes) setPrefs(t, { focusMinutes: minutes });
  }, { onSuccess: () => announce(tr('focus.started')) });
}

export async function makeTemplate(id) {
  const x = task(id);
  const name = await promptText({ title: tx('card.template'), label: tx('template.name'), value: x.title, max: 200 });
  if (name) await app.run((t) => saveTemplate(t, t.get('tasks', id), name), { onSuccess: ({ op }) => saved(tx('template.saved'), op) });
}

/* ---------- قائمة البطاقة ---------- */

export function cardActions(id, { anchor, edit }) {
  const x = task(id);
  const done = isDone(app.state, x);
  const lane = visibleLane(x);
  const i = lane.indexOf(id);
  const sorted = app.state.columns.get(x.columnId)?.sort !== 'manual';
  const pinned = app.state.days.get(x.date)?.pins.includes(id);
  return [
    edit && { label: tx('card.open'), icon: 'note', run: edit },
    edit && { label: tx('card.rename'), icon: 'edit', run: () => rename(id) },
    { label: tx('card.toColumn'), icon: 'columns', run: () => chooseColumn(id, anchor()) },
    { label: tx('card.toDate'), icon: 'calendar', run: () => chooseDate(id) },
    { label: tx('card.up'), icon: 'up', disabled: sorted ? false : i <= 0, run: () => (sorted ? sortedMessage(x.columnId) : nudge(id, -1)) },
    { label: tx('card.down'), icon: 'down', disabled: sorted ? false : i === lane.length - 1, run: () => (sorted ? sortedMessage(x.columnId) : nudge(id, 1)) },
    'sep',
    !done && { label: tx('card.focus'), icon: 'timer', run: () => focusOn(id) },
    x.date && !done && (pinned ? { label: tx('card.unpin'), icon: 'pin', run: () => unpin(id) } : { label: tx('card.pin'), icon: 'pin', run: () => pin(id) }),
    { label: tx('card.copy'), icon: 'copy', run: () => copyTo(id) },
    { label: tx('card.template'), icon: 'template', run: () => makeTemplate(id) },
    'sep',
    { label: tx('card.archive'), icon: 'archive', run: () => archive([id]) },
    { label: tx('card.trash'), icon: 'trash', danger: true, run: () => trash([id]) },
  ];
}

/* ---------- الأعمدة ---------- */

/** دوائر ألوان. names: مجموعة أسمائها في القاموس. */
export const swatches = (keys, chosen, onPick, { label = null, names = 'color' } = {}) =>
  h('div.swatches', { role: label && 'group', 'aria-label': label }, keys.map((k) => {
    const name = tr(`${names}.${k}`);
    return h(`button.swatch${names === 'background' ? '.bg' : ''}`, {
      type: 'button', [names === 'background' ? 'data-bg-sample' : 'data-color']: k, 'aria-label': name, title: name, 'aria-pressed': String(k === chosen), onClick: () => onPick(k),
    });
  }));

function pickColor(column) {
  const initial = DEFAULT_COLUMNS.find((c) => c.id === column.id)?.color ?? 'blue';
  let choice = column.color;
  const select = (d, color) => { choice = color; d.refresh(); };
  return openDialog({
    title: tx('lane.colorTitle'), className: 'column-color',
    render: (d) => {
      const value = isHexColor(choice) ? choice : getComputedStyle(document.documentElement).getPropertyValue('--' + choice).trim();
      return [
        h('div.color-preview', { 'data-color': choice },
          h('span.status', { 'data-color': choice, 'data-role': column.role }, column.role === 'done' && icon('check')),
          h('bdi', columnName(column))),
        swatches(COLORS, choice, (color) => select(d, color), { label: tr('lane.colorTitle') }),
        h('label.custom-color', tr('lane.customColor'), h('bdi', value.toUpperCase()),
          h('input', { type: 'color', value, 'aria-label': tr('lane.customColor'), onInput: (e) => select(d, e.target.value) })),
        h('button.btn', { type: 'button', disabled: choice === initial, onClick: () => select(d, initial) }, tr('lane.resetColor')),
      ];
    },
    footer: (d) => [
      h('button.btn', { type: 'button', onClick: () => d.dismiss() }, tr('common.cancel')),
      h('button.btn.primary.push', { type: 'button', onClick: () => d.close(choice) }, tr('common.save')),
    ],
  }).closed;
}

export function columnMenu(columnId, anchor) {
  const { state, ui, run } = app;
  const column = state.columns.get(columnId);
  const all = columns(state);
  const i = all.findIndex((c) => c.id === columnId);
  const cards = board(state, ui.date, visible).find((c) => c.column.id === columnId).tasks;
  const tasks = tasksOf(cards.length);
  const { date } = ui;
  const set = (fields) => run((t) => C.styleColumn(t, columnId, fields));
  return openMenu(anchor, [
    { label: tx('lane.rename'), icon: 'edit', run: async () => {
      const name = await promptText({ title: tx('lane.renameTitle'), label: tx('lane.name'), value: columnName(column) });
      if (name) await run((t) => C.renameColumn(t, columnId, name));
    } },
    { label: tx('lane.color'), dot: column.color, run: async () => { const color = await pickColor(column); if (color && color !== column.color) await set({ color }); } },
    { label: tx(column.collapsed ? 'lane.expand' : 'lane.collapse'), icon: 'collapse', run: () => set({ collapsed: !column.collapsed }) },
    { label: tx('lane.earlier'), icon: 'prev', disabled: i === 0, run: () => run((t) => C.shiftColumn(t, columnId, -1)) },
    { label: tx('lane.later'), icon: 'next', disabled: i === all.length - 1, run: () => run((t) => C.shiftColumn(t, columnId, 1)) },
    { heading: tx('lane.sort') },
    ...SORTS.map((k) => ({ label: tx(`sort.${k}`), checked: column.sort === k, run: () => set({ sort: k }) })),
    { heading: columnId === 'later' ? tx('lane.global') : tx('lane.cards', { day: near(date) }) },
    { label: tx('lane.moveAll', { tasks }), icon: 'forward', disabled: !cards.length, run: () => openMenu(anchor, all.filter((c) => c.id !== columnId).map((c) => ({
      label: nameOf(c.id), dot: c.color, run: async () => {
        if (!(await confirm(tx('lane.moveTitle'), tx(columnId === 'later' ? 'lane.scheduleAll' : c.id === 'later' ? 'lane.unscheduleAll' : 'lane.moveText', { tasks, from: nameOf(columnId), to: nameOf(c.id), date: long(date) }), tx('lane.moveGo', { tasks })))) return;
        await run((t) => cards.forEach((x) => T.placeTask(t, x.id, { date, columnId: c.id })), { onSuccess: ({ op }) => saved(tx('lane.movedAll', { tasks, column: nameOf(c.id) }), op) });
      },
    })), { title: tx('card.toColumn') }) },
    { label: tx('lane.archiveAll', { tasks }), icon: 'archive', disabled: !cards.length, run: async () => {
      if (await confirm(tx('lane.archiveTitle'), tx(columnId === 'later' ? 'lane.archiveGlobal' : 'lane.archiveText', { tasks, column: nameOf(columnId), date: long(date) }), tx('lane.archiveAll', { tasks }))) await archive(cards.map((x) => x.id));
    } },
    'sep',
    { label: tx('lane.addAfter'), icon: 'plus', run: async () => {
      const name = await promptText({ title: tx('lane.newTitle'), label: tx('lane.name'), action: tx('common.add') });
      if (name) await run((t) => C.addColumn(t, { name, afterId: columnId }));
    } },
    { label: tx('lane.copy'), icon: 'copy', run: () => run((t) => C.duplicateColumn(t, columnId)) },
    column.role === 'done' || columnId === 'later'
      ? { label: tx('lane.delete'), icon: 'trash', disabled: true, hint: tx(columnId === 'later' ? 'lane.global' : 'lane.protected') }
      : { label: tx('lane.delete'), icon: 'trash', danger: true, run: () => removeColumn(columnId) },
  ], { title: tx('lane.options', { column: nameOf(columnId) }) });
}

async function removeColumn(columnId) {
  const { state, run } = app;
  const tasks = [...state.tasks.values()].filter((x) => x.columnId === columnId);
  const live = tasks.filter(isLive);
  const days = new Set(live.map((x) => x.date)).size;
  if (!tasks.length) {
    if (await confirm(tx('lane.delete'), tx('lane.deleteEmpty', { column: nameOf(columnId) }), tx('lane.delete'), true)) {
      await run((t) => C.deleteColumn(t, columnId), { onSuccess: ({ op }) => saved(tx('lane.deleted'), op) });
    }
    return;
  }
  const destination = await ask({
    title: tx('lane.deleteTitle', { column: nameOf(columnId) }),
    text: tx(tasks.length > live.length ? 'lane.deleteTextStored' : 'lane.deleteText', { tasks: tasksOf(live.length), days: () => count(days, 'day'), stored: tasksOf(tasks.length - live.length) }),
    options: columns(state).filter((c) => c.id !== columnId && c.role !== 'done').map((c, i) => ({ label: nameOf(c.id), value: c.id, primary: i === 0 })),
  });
  if (destination) await run((t) => C.deleteColumn(t, columnId, destination), { onSuccess: ({ op }) => saved(tx('lane.deletedMoved', { column: nameOf(destination) }), op) });
}

export async function addColumn() {
  const name = await promptText({ title: tx('lane.newTitle'), label: tx('lane.name'), action: tx('common.add') });
  if (name) await app.run((t) => C.addColumn(t, { name }));
}

/* ---------- اليوم: الترحيل والملخص ---------- */

const checkRow = (x, set, refresh) => h('label.check-row', { 'data-key': x.id },
  h('input', { type: 'checkbox', checked: set.has(x.id), onChange: (e) => { if (e.target.checked) set.add(x.id); else set.delete(x.id); refresh(); } }),
  h('span', { dir: 'auto' }, x.title), h('small', h('bdi', columnName(app.state.columns.get(x.columnId)))));

const openOn = (date) => dayTasks(app.state, date).filter((x) => !isDone(app.state, x))
  .sort((a, b) => (columns(app.state).findIndex((c) => c.id === a.columnId) - columns(app.state).findIndex((c) => c.id === b.columnId)) || byRank(a, b));

/** ترحيل يدوي بمعاينة. لا يحدث أي ترحيل تلقائي عند منتصف الليل. */
export async function rolloverDialog(from) {
  const open = openOn(from);
  if (!open.length) { toast(tx('rollover.none', { day: near(from) })); return; }
  const chosen = new Set(open.map((x) => x.id));
  const today = toKey();
  let to = from < today ? today : addDays(from, 1);
  const d = openDialog({
    title: tx('day.rollover'),
    render: (api) => [
      h('p.dlg-text', tr('rollover.text', { tasks: tasksOf(open.length), date: long(from) })),
      h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: tx('rollover.to'), value: to }); if (k) { to = k; api.refresh(); } } },
        icon('calendar'), h('span', tr('rollover.toShort')), h('strong', longDate(to))),
      h('div.rows', open.map((x) => checkRow(x, chosen, () => api.refresh()))),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', disabled: !chosen.size || to === from, onClick: () => api.close(true) }, chosen.size ? tr('rollover.go', { tasks: tasksOf(chosen.size), day: near(to) }) : tr('rollover.pick')),
      h('button.btn', { type: 'button', onClick: () => api.close() }, tr('common.cancel')),
    ],
  });
  if (!(await d.closed)) return;
  await app.run((t) => T.rollover(t, [...chosen], to), {
    onSuccess: ({ value, op }) => op && saved(tx('rollover.done', { tasks: tasksOf(value), day: near(to) }), op, [{ label: tx('common.view'), run: () => app.openDay(to) }]),
  });
}

export function summaryDialog(date) {
  const line = (label, value, items) => h('section.sum', h('h3', label, h('span.sum-n', value)), items.length > 0 && h('ul', items.map((x) => h('li', x))));
  const name = (text) => h('bdi', text);
  openDialog({
    title: tx('summary.title', { date: long(date) }),
    render: () => {
      const s = stats(app.state, date, date);
      const open = openOn(date);
      return [
        line(tr('summary.completed'), num(s.completed.length), s.completed.map((x) => name(x.title))),
        line(tr('summary.remaining'), num(open.length), open.map((x) => (x.checklist.length ? parts('summary.remainingSteps', { title: name(x.title), done: num(steps(x)[0]), total: num(steps(x)[1]) }) : name(x.title)))),
        line(tr('summary.moved'), num(s.moved.length), s.moved.map((ev) => parts('summary.movedRow', { title: name(ev.snapshot.title), date: ev.to.date ? shortDate(ev.to.date) : columnName(app.state.columns.get('later')) }))),
        line(tr('focus.time'), duration(s.focusSeconds / 60), s.focus.map((f) => parts('summary.focusRow', { title: name(f.title), time: duration(f.seconds / 60) }))),
      ];
    },
    footer: (d) => [
      openOn(date).length > 0 && h('button.btn.primary', { type: 'button', onClick: () => { d.close(); rolloverDialog(date); } }, tr('day.rollover')),
      h('button.btn', { type: 'button', onClick: () => d.close() }, tr('common.close')),
    ],
  });
}

export function dayMenu(anchor) {
  const { ui, prefs, run } = app;
  const list = prefs.dayView === 'list';
  return openMenu(anchor, [
    { label: tx(list ? 'day.asBoard' : 'day.asList'), icon: list ? 'board' : 'list', run: () => run((t) => setPrefs(t, { dayView: list ? 'board' : 'list' })) },
    { label: tx('day.rollover'), icon: 'forward', run: () => rolloverDialog(ui.date) },
    { label: tx('nav.summary'), icon: 'note', run: () => summaryDialog(ui.date) },
    { label: tx('day.addColumn'), icon: 'columns', run: addColumn },
    filterCount(ui.filters) > 0 && { label: tx('filter.clear'), icon: 'close', run: clearFilters },
  ], { title: tx('day.menuTitle', { date: long(ui.date) }) });
}
