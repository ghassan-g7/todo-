// أوامر المستخدم: تنفّذ العملية ثم تعرض نتيجتها وخيار التراجع. لا رسالة نجاح قبل نجاح الحفظ.
import { addDays, toKey, weekOf } from '../core/dates.js';
import { byRank } from '../core/rank.js';
import { count, dayName, digits, duration, longDate, shortDate } from '../core/text.js';
import { COLORS, isLive, NO_FILTERS, SORTS } from './exports.js';
import { board, columns, dayTasks, filterCount, isDone, matcher, pinsOn, stats, steps } from '../core/query.js';
import * as T from '../app/tasks.js';
import * as C from '../app/columns.js';
import * as S from '../app/series.js';
import { saveTemplate, setPrefs } from '../app/organize.js';
import { activeSession, startFocus } from '../app/focus.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { announce, ask, confirm, openDialog, openMenu, promptText, toast } from './overlay.js';
import { pickDate } from './datepicker.js';

export const task = (id) => app.state.tasks.get(id);

/** اسم اليوم وحده داخل الأسبوع الحالي، والتاريخ كاملاً خارجه حتى لا يلتبس. */
export const nearDate = (date) => {
  const today = toKey();
  if (date === today) return 'اليوم';
  return weekOf(today).includes(date) ? dayName(date) : longDate(date);
};

const undoAction = (op) => ({
  label: 'تراجع',
  run: async () => { if (await app.run((t) => t, { undo: op })) announce('تم التراجع'); },
});
export const saved = (text, op, extra = [], key = null) => {
  toast(text, { key, actions: [...extra, ...(op ? [undoAction(op)] : [])] });
};

export function showTask(id) {
  const x = task(id);
  if (!x) return;
  if (x.deletedAt) app.go('trash');
  else if (x.archivedAt) app.go('archive');
  else if (!x.date) app.go('inbox');
  else {
    app.openDay(x.date);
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

export async function quickAdd(fields, { onSuccess } = {}) {
  await app.run((t) => T.addTask(t, fields), {
    onSuccess: ({ value }) => {
      onSuccess?.(value);
      announce(value.date ? `أُضيفت ${value.title} إلى ${nearDate(value.date)}` : `أُضيفت ${value.title} إلى الوارد`);
      document.querySelector(`[data-key="card-${CSS.escape(value.id)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (value.date === app.ui.date && app.ui.view === 'board' && !visible(value)) {
        toast('أُضيفت المهمة لكن الفلتر الحالي يخفيها', { actions: [{ label: 'إظهارها', run: () => { clearFilters(); showTask(value.id); } }] });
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
  if (!text.trim() && adding.get(input)) return;
  const put = (value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  let ok = false;
  put('');
  adding.set(input, (adding.get(input) ?? 0) + 1);
  await quickAdd({ title: text, ...where }, {
    onSuccess: () => {
      ok = true;
      if (input.value === text) put(''); // نجحت إعادة محاولة بعد عودة النص
      if (input.form?.contains(document.activeElement)) input.focus();
    },
  });
  adding.set(input, adding.get(input) - 1);
  if (!ok && !input.value && input.isConnected) put(text);
}

/** جدولة فكرة من الوارد: يوم ثم عمود. */
export async function schedule(id) {
  const date = await pickDate({ title: 'جدولة: اختر اليوم', value: app.ui.date });
  if (!date) return;
  const columnId = await ask({
    title: 'اختر العمود', text: longDate(date),
    options: columns(app.state).filter((c) => c.role !== 'done').map((c) => ({ label: c.name, value: c.id, primary: c.id === 'todo' })),
  });
  if (!columnId) return;
  await app.run((t) => T.placeTask(t, id, { date, columnId }), {
    onSuccess: ({ op }) => saved(`جُدولت في ${nearDate(date)}`, op, [{ label: 'عرض', run: () => showTask(id) }]),
  });
}

/** تعديل سريع للعنوان من القائمة، دون فتح التفاصيل. */
export async function rename(id) {
  const x = task(id);
  const title = await promptText({ title: 'تعديل العنوان', label: 'عنوان المهمة', value: x.title, max: Math.max(200, x.title.length) });
  if (title && title !== x.title) await app.run((t) => T.updateTask(t, id, { title }), { onSuccess: ({ op }) => op && saved('عُدّل العنوان', op) });
}

/* ---------- النقل ---------- */

const lateWarning = (x) => (x.due && x.date && x.due.date < x.date ? ' تنبيه: موعدها النهائي يسبق يوم العمل الجديد.' : '');

export async function moveTo(id, date) {
  const x = task(id);
  if (!x || x.date === date) return;
  let reopen = false;
  if (x.date && isDone(app.state, x)) {
    const choice = await ask({
      title: 'هذه المهمة منجزة',
      text: `إنجازها محفوظ في سجلها. كيف تريد نقلها إلى ${nearDate(date)}؟`,
      options: [{ label: 'نسخها كمهمة جديدة', value: 'copy' }, { label: 'إعادة فتحها ثم نقلها', value: 'reopen', primary: false }],
    });
    if (!choice) return;
    if (choice === 'copy') { await copyTo(id, date); return; }
    reopen = true;
  }
  await app.run((t) => T.moveToDate(t, id, date, { reopen }), {
    onSuccess: ({ value, op }) => {
      if (!op) return;
      saved(`نُقلت إلى ${nearDate(date)}.${lateWarning(value)}`, op, [{ label: 'عرض', run: () => showTask(id) }]);
    },
  });
}

export async function chooseDate(id) {
  const x = task(id);
  const date = await pickDate({ title: 'نقل إلى تاريخ', value: x.date });
  if (date) await moveTo(id, date);
}

export async function moveToColumn(id, columnId, anchors = {}) {
  const before = task(id);
  await app.run((t) => T.placeTask(t, id, { columnId, ...anchors }), {
    onSuccess: ({ op }) => {
      if (!op) return;
      const text = before.columnId === columnId ? 'تغيّر ترتيب المهمة' : `نُقلت إلى ${app.state.columns.get(columnId).name}`;
      saved(text, op, [], 'stage');
    },
  });
}

export async function chooseColumn(id, anchor) {
  const x = task(id);
  await openMenu(anchor, columns(app.state).map((c) => ({
    label: c.name, dot: c.color, checked: c.id === x.columnId, run: () => c.id !== x.columnId && moveToColumn(id, c.id),
  })), { title: 'نقل إلى عمود' });
}

export async function toggle(id) {
  await app.run((t) => T.toggleDone(t, id), {
    onSuccess: ({ value }) => announce(isDone(app.state, value) ? `أُنجزت ${value.title}` : `أُعيد فتح ${value.title}`),
  });
}

export async function copyTo(id, target = null) {
  const x = task(id);
  const date = target ?? await pickDate({ title: 'نسخ إلى تاريخ', value: x.date });
  if (!date) return;
  const series = x.seriesId && app.state.series.get(x.seriesId);
  const rule = series?.segments.filter((s) => s.from <= x.seriesDate).at(-1)?.rule;
  let repeat = false;
  if (rule) {
    const choice = await ask({
      title: 'نسخ مهمة متكررة', text: 'هل تريد نسخ قاعدة التكرار أيضًا؟',
      options: [{ label: 'المهمة فقط', value: 'one' }, { label: 'المهمة مع التكرار', value: 'rule', primary: false }],
    });
    if (!choice) return;
    repeat = choice === 'rule';
  }
  await app.run((t) => {
    const copy = T.copyTask(t, id, date);
    if (repeat) S.startSeries(t, copy, { ...rule, end: rule.end && rule.end >= date ? rule.end : null });
    return copy;
  }, { onSuccess: ({ value, op }) => saved(`نُسخت إلى ${nearDate(date)}`, op, [{ label: 'عرض', run: () => showTask(value.id) }]) });
}

const visibleLane = (x) => board(app.state, x.date, visible).find((c) => c.column.id === x.columnId)?.tasks.map((y) => y.id) ?? [];

export async function nudge(id, step) {
  const x = task(id);
  await app.run((t) => T.nudge(t, id, step, visibleLane(x)), { onSuccess: () => announce(step < 0 ? 'تحركت المهمة لأعلى' : 'تحركت المهمة لأسفل') });
}

export const sortedMessage = (columnId) => {
  const column = app.state.columns.get(columnId);
  toast(`عمود «${column.name}» مرتّب ${SORTS[column.sort]}. عُد إلى الترتيب اليدوي لتغيير ترتيب البطاقات.`, {
    actions: [{ label: 'ترتيب يدوي', run: () => app.run((t) => C.styleColumn(t, columnId, { sort: 'manual' })) }],
  });
};

/* ---------- الأرشفة والحذف ---------- */

export async function archive(ids) {
  await app.run((t) => T.archiveTasks(t, ids), {
    onSuccess: ({ op }) => op && saved(ids.length === 1 ? 'أُرشفت المهمة' : `أُرشفت ${count(ids.length, 'task')}`, op),
  });
}

export async function trash(ids) {
  if (ids.length === 1) {
    const x = task(ids[0]);
    const series = x?.seriesId && app.state.series.get(x.seriesId);
    if (series?.segments.at(-1).rule && x.seriesDate >= series.segments.at(-1).from) {
      const scope = await ask({
        title: 'حذف مهمة متكررة', text: 'النسخ السابقة لا تتأثر في الحالتين.',
        options: [{ label: 'هذه المرة', value: 'one' }, { label: 'هذه وما بعدها', value: 'rest', danger: true }],
      });
      if (!scope) return;
      if (scope === 'rest') {
        await app.run((t) => S.stopSeriesFrom(t, t.get('tasks', x.id), { trashCurrent: true }), {
          onSuccess: ({ op }) => saved('أُوقف التكرار ونُقلت المهمة إلى السلة', op),
        });
        return;
      }
    }
  }
  await app.run((t) => T.trashTasks(t, ids), {
    onSuccess: ({ op }) => op && saved(ids.length === 1 ? 'نُقلت المهمة إلى سلة المحذوفات' : `نُقلت ${count(ids.length, 'task')} إلى سلة المحذوفات`, op),
  });
}

export async function restore(ids) {
  const missing = ids.map(task).filter((x) => x.date && !app.state.columns.has(x.columnId));
  let fallback = {};
  if (missing.length) {
    const options = columns(app.state).filter((c) => c.role !== 'done');
    const columnId = await ask({
      title: 'العمود الأصلي لم يعد موجودًا', text: 'اختر عمودًا بديلًا للاستعادة.',
      options: options.map((c, i) => ({ label: c.name, value: c.id, primary: i === 0 })),
    });
    if (!columnId) return;
    fallback = { columnId };
  }
  await app.run((t) => T.restoreTasks(t, ids, fallback), {
    onSuccess: ({ op }) => saved(ids.length === 1 ? 'استُعيدت المهمة' : `استُعيدت ${count(ids.length, 'task')}`, op,
      ids.length === 1 ? [{ label: 'عرض', run: () => showTask(ids[0]) }] : []),
  });
}

/* ---------- التثبيت والتركيز والقوالب ---------- */

export async function pin(id) {
  const x = task(id);
  await app.run((t) => T.pinTask(t, id), {
    onSuccess: async ({ value, op }) => {
      if (value) { if (op) saved('ثُبّتت ضمن أهم ثلاث مهام', op); return; }
      const replaced = await ask({
        title: 'ثبّتّ ثلاث مهام بالفعل', text: 'اختر المهمة التي تحل هذه محلها.',
        options: pinsOn(app.state, x.date).map((p) => ({ label: p.title, value: p.id, primary: false })),
      });
      if (replaced) await app.run((t) => T.pinTask(t, id, replaced), { onSuccess: ({ op: o }) => saved('استُبدلت المهمة المثبّتة', o) });
    },
  });
}
export const unpin = (id) => app.run((t) => T.unpinTask(t, id), { onSuccess: () => announce('أُلغي التثبيت') });

export async function focusOn(id) {
  if (activeSession(app.state)) { toast('هناك جلسة تركيز جارية. أنهها قبل بدء جلسة جديدة', { kind: 'error' }); return; }
  const x = task(id);
  let minutes = app.prefs.focusMinutes;
  const d = openDialog({
    title: 'جلسة تركيز', className: 'ask',
    render: (api) => [
      h('p.dlg-text', x.title),
      h('div.chips', [15, 25, 45, 60].map((m) => h('button.chip', {
        type: 'button', 'aria-pressed': String(m === minutes), onClick: () => { minutes = m; api.refresh(); },
      }, duration(m)))),
      h('div.stepper', { role: 'group', 'aria-label': 'مدة الجلسة' },
        iconButton('plus', 'زيادة خمس دقائق', { onClick: () => { minutes = Math.min(600, minutes + 5); api.refresh(); } }),
        h('output', { 'aria-live': 'polite' }, duration(minutes)),
        h('button.icon-btn', { type: 'button', 'aria-label': 'إنقاص خمس دقائق', onClick: () => { minutes = Math.max(5, minutes - 5); api.refresh(); } }, h('span.minus', { 'aria-hidden': 'true' }))),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', autofocus: true, onClick: () => api.close(true) }, icon('play'), 'ابدأ'),
      h('button.btn', { type: 'button', onClick: () => api.close() }, 'إلغاء'),
    ],
  });
  if (!(await d.closed)) return;
  await app.run((t) => {
    startFocus(t, t.get('tasks', id), minutes);
    if (minutes !== app.prefs.focusMinutes) setPrefs(t, { focusMinutes: minutes });
  }, { onSuccess: () => announce('بدأت جلسة التركيز') });
}

export async function makeTemplate(id) {
  const x = task(id);
  const name = await promptText({ title: 'حفظ كقالب', label: 'اسم القالب', value: x.title, max: 200 });
  if (name) await app.run((t) => saveTemplate(t, t.get('tasks', id), name), { onSuccess: ({ op }) => saved('حُفظ القالب. تجده عند إنشاء مهمة جديدة', op) });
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
    edit && { label: 'فتح التفاصيل', icon: 'note', run: edit },
    edit && { label: 'تعديل العنوان', icon: 'edit', run: () => rename(id) },
    { label: 'نقل إلى عمود', icon: 'columns', run: () => chooseColumn(id, anchor()) },
    { label: 'نقل إلى تاريخ', icon: 'calendar', run: () => chooseDate(id) },
    { label: 'تحريك لأعلى', icon: 'up', disabled: sorted ? false : i <= 0, run: () => (sorted ? sortedMessage(x.columnId) : nudge(id, -1)) },
    { label: 'تحريك لأسفل', icon: 'down', disabled: sorted ? false : i === lane.length - 1, run: () => (sorted ? sortedMessage(x.columnId) : nudge(id, 1)) },
    'sep',
    !done && { label: 'بدء جلسة تركيز', icon: 'timer', run: () => focusOn(id) },
    !done && (pinned ? { label: 'إلغاء التثبيت', icon: 'pin', run: () => unpin(id) } : { label: 'تثبيت ضمن أهم ثلاث', icon: 'pin', run: () => pin(id) }),
    { label: 'نسخ إلى تاريخ', icon: 'copy', run: () => copyTo(id) },
    { label: 'حفظ كقالب', icon: 'template', run: () => makeTemplate(id) },
    'sep',
    { label: 'أرشفة', icon: 'archive', run: () => archive([id]) },
    { label: 'نقل إلى السلة', icon: 'trash', danger: true, run: () => trash([id]) },
  ];
}

/* ---------- الأعمدة ---------- */

const pickColor = (title, value) => {
  let color = value;
  return openDialog({
    title, className: 'ask',
    render: (d) => h('div.swatches', Object.entries(COLORS).map(([k, name]) => h('button.swatch', {
      type: 'button', 'data-color': k, 'aria-label': name, title: name, 'aria-pressed': String(k === color), onClick: () => d.close(k),
    }))),
  }).closed;
};

export function columnMenu(columnId, anchor) {
  const { state, ui, run } = app;
  const column = state.columns.get(columnId);
  const all = columns(state);
  const i = all.findIndex((c) => c.id === columnId);
  const cards = board(state, ui.date, visible).find((c) => c.column.id === columnId).tasks;
  const n = count(cards.length, 'task');
  const day = nearDate(ui.date);
  const set = (fields) => run((t) => C.styleColumn(t, columnId, fields));
  return openMenu(anchor, [
    { label: 'إعادة تسمية', icon: 'edit', run: async () => {
      const name = await promptText({ title: 'إعادة تسمية العمود', label: 'اسم العمود', value: column.name });
      if (name) await run((t) => C.renameColumn(t, columnId, name));
    } },
    { label: 'تغيير اللون', dot: column.color, run: async () => { const color = await pickColor('لون العمود', column.color); if (color) await set({ color }); } },
    { label: column.collapsed ? 'توسيع العمود' : 'طي العمود', icon: 'collapse', run: () => set({ collapsed: !column.collapsed }) },
    { label: 'تقديم العمود', icon: 'right', disabled: i === 0, run: () => run((t) => C.shiftColumn(t, columnId, -1)) },
    { label: 'تأخير العمود', icon: 'left', disabled: i === all.length - 1, run: () => run((t) => C.shiftColumn(t, columnId, 1)) },
    { heading: 'ترتيب البطاقات' },
    ...Object.entries(SORTS).map(([k, label]) => ({ label, checked: column.sort === k, run: () => set({ sort: k }) })),
    { heading: `بطاقات ${day} الظاهرة` },
    { label: `نقل ${n} إلى عمود آخر`, icon: 'forward', disabled: !cards.length, run: () => openMenu(anchor, all.filter((c) => c.id !== columnId).map((c) => ({
      label: c.name, dot: c.color, run: async () => {
        if (!(await confirm('نقل البطاقات', `ستُنقل ${n} من «${column.name}» إلى «${c.name}» في ${longDate(ui.date)} فقط.`, `نقل ${n}`))) return;
        await run((t) => cards.forEach((x) => T.placeTask(t, x.id, { columnId: c.id })), { onSuccess: ({ op }) => saved(`نُقلت ${n} إلى ${c.name}`, op) });
      },
    })), { title: 'نقل إلى عمود' }) },
    { label: `أرشفة ${n}`, icon: 'archive', disabled: !cards.length, run: async () => {
      if (await confirm('أرشفة البطاقات', `ستُؤرشف ${n} من «${column.name}» في ${longDate(ui.date)} فقط. يبقى سجل إنجازها محفوظًا.`, `أرشفة ${n}`)) await archive(cards.map((x) => x.id));
    } },
    'sep',
    { label: 'إضافة عمود بعده', icon: 'plus', run: async () => {
      const name = await promptText({ title: 'عمود جديد', label: 'اسم العمود', action: 'إضافة' });
      if (name) await run((t) => C.addColumn(t, { name, afterId: columnId }));
    } },
    { label: 'نسخ بنية العمود فارغة', icon: 'copy', run: () => run((t) => C.duplicateColumn(t, columnId)) },
    column.role === 'done'
      ? { label: 'حذف العمود', icon: 'trash', disabled: true, hint: 'عمود الإنجاز محمي' }
      : { label: 'حذف العمود', icon: 'trash', danger: true, run: () => removeColumn(columnId) },
  ], { title: `خيارات عمود ${column.name}` });
}

async function removeColumn(columnId) {
  const { state, run } = app;
  const column = state.columns.get(columnId);
  const tasks = [...state.tasks.values()].filter((x) => x.columnId === columnId);
  const live = tasks.filter(isLive);
  const days = new Set(live.map((x) => x.date)).size;
  if (!tasks.length) {
    if (await confirm('حذف العمود', `سيُحذف عمود «${column.name}» من كل الأيام. لا توجد فيه مهام.`, 'حذف العمود', true)) {
      await run((t) => C.deleteColumn(t, columnId), { onSuccess: ({ op }) => saved('حُذف العمود', op) });
    }
    return;
  }
  const destination = await ask({
    title: `حذف عمود «${column.name}»`,
    text: `يحتوي على ${count(live.length, 'task')} في ${count(days, 'day')}${tasks.length > live.length ? `، و${count(tasks.length - live.length, 'task')} في الأرشيف أو السلة` : ''}. إلى أي عمود تنتقل في كل الأيام؟`,
    options: columns(state).filter((c) => c.id !== columnId && c.role !== 'done').map((c, i) => ({ label: c.name, value: c.id, primary: i === 0 })),
  });
  if (destination) await run((t) => C.deleteColumn(t, columnId, destination), { onSuccess: ({ op }) => saved(`حُذف العمود ونُقلت مهامه إلى ${app.state.columns.get(destination).name}`, op) });
}

export async function addColumn() {
  const name = await promptText({ title: 'عمود جديد', label: 'اسم العمود', action: 'إضافة' });
  if (name) await app.run((t) => C.addColumn(t, { name }));
}

/* ---------- اليوم: الترحيل والملخص ---------- */

const checkRow = (x, set, refresh) => h('label.check-row', { 'data-key': x.id },
  h('input', { type: 'checkbox', checked: set.has(x.id), onChange: (e) => { if (e.target.checked) set.add(x.id); else set.delete(x.id); refresh(); } }),
  h('span', x.title), h('small', app.state.columns.get(x.columnId)?.name));

const openOn = (date) => dayTasks(app.state, date).filter((x) => !isDone(app.state, x))
  .sort((a, b) => (columns(app.state).findIndex((c) => c.id === a.columnId) - columns(app.state).findIndex((c) => c.id === b.columnId)) || byRank(a, b));

/** ترحيل يدوي بمعاينة. لا يحدث أي ترحيل تلقائي عند منتصف الليل. */
export async function rolloverDialog(from) {
  const open = openOn(from);
  if (!open.length) { toast(`لا توجد مهام غير منجزة في ${nearDate(from)}`); return; }
  const chosen = new Set(open.map((x) => x.id));
  const today = toKey();
  let to = from < today ? today : addDays(from, 1);
  const d = openDialog({
    title: 'ترحيل غير المنجز',
    render: (api) => [
      h('p.dlg-text', `${count(open.length, 'task')} غير منجزة في ${longDate(from)}. تبقى المهام المنجزة في يومها.`),
      h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: 'ترحيل إلى', value: to }); if (k) { to = k; api.refresh(); } } },
        icon('calendar'), h('span', 'إلى'), h('strong', longDate(to))),
      h('div.rows', open.map((x) => checkRow(x, chosen, () => api.refresh()))),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', disabled: !chosen.size || to === from, onClick: () => api.close(true) }, chosen.size ? `ترحيل ${count(chosen.size, 'task')} إلى ${nearDate(to)}` : 'اختر مهمة واحدة على الأقل'),
      h('button.btn', { type: 'button', onClick: () => api.close() }, 'إلغاء'),
    ],
  });
  if (!(await d.closed)) return;
  await app.run((t) => T.rollover(t, [...chosen], to), {
    onSuccess: ({ value, op }) => op && saved(`رُحّلت ${count(value, 'task')} إلى ${nearDate(to)}`, op, [{ label: 'عرض', run: () => app.openDay(to) }]),
  });
}

export function summaryDialog(date) {
  const line = (label, value, items) => h('section.sum', h('h3', label, h('span.sum-n', value)), items.length > 0 && h('ul', items.map((x) => h('li', x))));
  openDialog({
    title: `ملخص ${longDate(date)}`,
    render: () => {
      const s = stats(app.state, date, date);
      const open = openOn(date);
      return [
        line('أُنجز في هذا اليوم', digits(s.completed.length), s.completed.map((x) => x.title)),
        line('متبقٍ', digits(open.length), open.map((x) => (x.checklist.length ? `${x.title} (${digits(steps(x)[0])} من ${digits(steps(x)[1])})` : x.title))),
        line('مرحّل', digits(s.moved.length), s.moved.map((ev) => `${ev.snapshot.title} ← ${shortDate(ev.to.date)}`)),
        line('وقت التركيز', duration(s.focusSeconds / 60), s.focus.map((f) => `${f.title}: ${duration(f.seconds / 60)}`)),
      ];
    },
    footer: (d) => [
      openOn(date).length > 0 && h('button.btn.primary', { type: 'button', onClick: () => { d.close(); rolloverDialog(date); } }, 'ترحيل غير المنجز'),
      h('button.btn', { type: 'button', onClick: () => d.close() }, 'إغلاق'),
    ],
  });
}

export function dayMenu(anchor) {
  const { ui, prefs, run } = app;
  const list = prefs.dayView === 'list';
  return openMenu(anchor, [
    { label: list ? 'عرض اللوحة' : 'عرض القائمة', icon: list ? 'board' : 'list', run: () => run((t) => setPrefs(t, { dayView: list ? 'board' : 'list' })) },
    { label: 'ترحيل غير المنجز', icon: 'forward', run: () => rolloverDialog(ui.date) },
    { label: 'ملخص اليوم', icon: 'note', run: () => summaryDialog(ui.date) },
    { label: 'إضافة عمود', icon: 'columns', run: addColumn },
    filterCount(ui.filters) > 0 && { label: 'مسح الفلاتر', icon: 'close', run: clearFilters },
  ], { title: `خيارات ${longDate(ui.date)}` });
}
