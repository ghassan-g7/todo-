// حوار تفاصيل المهمة. كل التعديلات مسودة حتى «حفظ»، والمسودة تنجو من الإغلاق المفاجئ.
import { isKey, toKey, weekday } from '../core/dates.js';
import { parts, tr, tx } from '../core/i18n.js';
import { newId } from '../core/ids.js';
import { ruleText, segmentOn } from '../core/recurrence.js';
import { brief, byName, dayNames, digits, duration, hourText, latinDigits, longDate, momentText, num } from '../core/text.js';
import { safeUrl, UserError } from '../core/schema.js';
import { columns, focusSecondsFor, isDone } from '../core/query.js';
import { placeTask, updateTask } from '../app/tasks.js';
import { saveTag } from '../app/organize.js';
import { checkRule, ruleForTask, editSeriesFrom, startSeries, stopSeriesFrom } from '../app/series.js';
import { prepareImage } from '../data/images.js';
import { COLORS, columnName, columnThen, PRIORITIES } from './exports.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { announce, ask, confirm, hasDialog, openDialog, openMenu, toast } from './overlay.js';
import { pickDate } from './datepicker.js';
import * as cmd from './commands.js';

const DRAFT_KEY = 'mahami.draft';
const FIELDS = ['title', 'description', 'priority', 'labels', 'projectId', 'due', 'reminder', 'estimate', 'checklist', 'links', 'cover', 'date', 'columnId'];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pickFields = (task) => structuredClone(Object.fromEntries(FIELDS.map((k) => [k, task[k] ?? null])));

const repeatColumns = () => columns(app.state).filter((c) => c.role !== 'done' && c.id !== 'later');
function repeatTarget(wanted) {
  const targets = repeatColumns();
  return targets.find((c) => c.id === wanted)?.id ?? targets.find((c) => c.id === 'todo')?.id ?? targets[0]?.id;
}

/* ---------- المسودات ---------- */

const keepDraft = (data) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* المسودة تبقى مفتوحة في الحوار */ } };
const dropDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* لا شيء يُحذف */ } };

/** يعرض استعادة مسودة بقيت من إغلاق مفاجئ أو من تحديث التطبيق. */
export function offerDraft() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { dropDraft(); return; }
  if (!saved?.draft) return;
  if (saved.id && !app.state.tasks.has(saved.id)) { dropDraft(); return; }
  toast(tx('task.draft', { title: brief(saved.draft.title) || tx('new.button') }), {
    ms: 20000,
    actions: [
      { label: tx('task.keepEditing'), run: () => (saved.id ? openDetails(saved.id, { restore: saved }) : newTask({ restore: saved })) },
      { label: tx('new.drop'), run: dropDraft },
    ],
  });
}

/* ---------- عناصر النموذج ---------- */

const section = (name, title, ...content) => h('section.form-sec', { 'data-key': `sec-${name}` }, h('h3', icon(name), title), content);

const grow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };

function timeSelect(value, onChange) {
  const [hh, mm] = value ? value.split(':') : ['', '00'];
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0')), mm])].sort();
  return h('div.time', { role: 'group', 'aria-label': tr('task.dueTime') },
    h('select', { 'aria-label': tr('task.hour'), value: hh, onChange: (e) => onChange(e.target.value ? `${e.target.value}:${mm}` : null) },
      h('option', { value: '' }, tr('task.noTime')),
      Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((x) => h('option', { value: x, selected: x === hh }, hourText(x)))),
    hh && h('select', { 'aria-label': tr('task.minute'), value: mm, onChange: (e) => onChange(`${hh}:${e.target.value}`) },
      minutes.map((x) => h('option', { value: x, selected: x === mm }, digits(x)))));
}

function checklist(draft, touch, refresh) {
  const move = (i, step) => { const [s] = draft.checklist.splice(i, 1); draft.checklist.splice(i + step, 0, s); touch(); refresh(); };
  const done = draft.checklist.filter((s) => s.done).length;
  let input;
  const add = () => {
    const text = input.value.trim();
    if (!text) return;
    draft.checklist.push({ id: newId(), text, done: false });
    input.value = '';
    touch(); refresh();
  };
  return section('steps', tr('steps.title'),
    draft.checklist.length > 0 && h('div.steps-head', h('span', tr('steps.progress', { done: num(done), total: num(draft.checklist.length) })),
      h('span.bar', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(done / draft.checklist.length) * 100}%` } }))),
    h('ul.steps-list', draft.checklist.map((s, i) => h('li', { 'data-key': s.id, class: s.done && 'done' },
      h('label.tick-box', h('input', { type: 'checkbox', checked: s.done, 'aria-label': tr('steps.complete', { text: s.text }), onChange: (e) => { s.done = e.target.checked; touch(); refresh(); } })),
      h('input.step-text', { type: 'text', value: s.text, 'aria-label': tr('steps.text', { n: num(i + 1) }), maxlength: 500, dir: 'auto', onInput: (e) => { s.text = e.target.value; touch(); } }),
      iconButton('up', tr('steps.up'), { disabled: i === 0, onClick: () => move(i, -1) }),
      iconButton('down', tr('steps.down'), { disabled: i === draft.checklist.length - 1, onClick: () => move(i, 1) }),
      iconButton('close', tr('steps.remove'), { onClick: () => { draft.checklist.splice(i, 1); touch(); refresh(); } })))),
    h('div.inline-add', { 'data-key': 'step-add' },
      input = h('input', {
        type: 'text', placeholder: tr('steps.hint'), 'aria-label': tr('steps.new'), maxlength: 500, dir: 'auto', enterkeyhint: 'done',
        onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input = e.currentTarget; add(); } },
      }),
      h('button.btn', { type: 'button', onClick: (e) => { input = e.currentTarget.previousSibling; add(); input.focus(); } }, tr('common.add'))));
}

/** اختيار تسميات أو مشروع مع إنشاء جديد في المكان نفسه. */
function tagPicker(store, selected, onToggle, refresh) {
  const all = [...app.state[store].values()].sort(byName);
  const create = async (e) => {
    const anchor = e.currentTarget;
    let name = '';
    let color = COLORS[(all.length + 1) % COLORS.length];
    const d = openDialog({
      title: tx(store === 'labels' ? 'tag.newLabel' : 'tag.newProject'), className: 'ask',
      render: (api) => h('form', { onSubmit: (ev) => { ev.preventDefault(); if (name.trim()) api.close(true); } },
        h('label.field', h('span', tr('common.name')), h('input', { type: 'text', value: name, maxlength: 40, autofocus: true, dir: 'auto', autocomplete: 'off', onInput: (ev) => { name = ev.target.value; } })),
        cmd.swatches(COLORS, color, (k) => { color = k; api.refresh(); }, { label: tr('tag.color') })),
      footer: (api) => [h('button.btn.primary', { type: 'button', onClick: () => name.trim() && api.close(true) }, tr('common.add')), h('button.btn', { type: 'button', onClick: () => api.close() }, tr('common.cancel'))],
    });
    if (!(await d.closed)) return;
    await app.run((t) => saveTag(t, store, { name, color }), { onSuccess: ({ value }) => { if (!selected.includes(value.id)) onToggle(value.id); refresh(); } });
    anchor?.focus?.();
  };
  return h('div.chips', { role: 'group', 'aria-label': tr(store === 'labels' ? 'filter.label' : 'filter.project') },
    all.map((x) => h('button.chip.tagged', { type: 'button', 'data-key': x.id, 'data-color': x.color, 'aria-pressed': String(selected.includes(x.id)), onClick: () => { onToggle(x.id); refresh(); } }, h('span.dot', { 'data-color': x.color }), h('bdi', x.name))),
    h('button.chip', { type: 'button', 'data-key': 'new', 'aria-label': tr(store === 'labels' ? 'tag.newLabel' : 'tag.newProject'), onClick: create }, icon('plus'), tr('tag.new')));
}

function repeatFields(rule, date, target, setRule) {
  if (!date) return section('repeat', tr('task.repeat'), h('small', tr('task.repeatNeedsDay')));
  const chosen = repeatTarget(target);
  const targets = repeatColumns();
  const invalidInterval = rule?.freq === 'daily' && (rule.interval ?? 1) < 1;
  const invalidCount = rule?.count != null && rule.count < 1;
  const invalidDays = rule?.freq === 'weekly' && !rule.weekdays.length;
  const invalidEnd = rule?.end && rule.end < date;
  const mode = rule?.count != null ? 'count' : rule?.end ? 'date' : 'never';
  const numberField = (key, label) => h('label.field.repeat-number', { 'data-key': key },
    h('span', tr(label)), h('input', {
      type: 'text', inputmode: 'numeric', dir: 'ltr', autocomplete: 'off',
      value: rule[key] === 0 ? '' : digits(rule[key] ?? 1),
      'aria-invalid': String(rule[key] === 0),
      onInput: (e) => {
        const value = latinDigits(e.target.value.trim());
        const n = /^\d+$/.test(value) ? Number(value) : 0;
        setRule({ ...rule, [key]: Number.isSafeInteger(n) ? n : 0 });
      },
    }));
  const pickEnd = async () => {
    const day = await pickDate({ title: tx('repeat.end'), value: rule.end ?? date, clear: tx('repeat.noEnd') });
    if (day !== undefined) setRule({ ...rule, end: day, count: null });
  };
  const make = (freq) => ({
    freq, end: rule?.end ?? null,
    ...(rule?.count != null && { count: rule.count }),
    ...(freq === 'daily' && rule?.interval != null && { interval: rule.interval }),
    ...(freq === 'weekly' && { weekdays: rule?.weekdays ?? [weekday(date)] }),
    ...(freq === 'monthly' && { monthDay: rule?.monthDay ?? Number(date.slice(8)) }),
  });
  return section('repeat', tr('task.repeat'),
    h('div.seg.repeat-tabs', { role: 'group', 'aria-label': tr('repeat.pattern') }, [null, 'daily', 'weekly', 'monthly'].map((k) =>
      h('button', { type: 'button', 'aria-pressed': String((rule?.freq ?? null) === k), onClick: () => { if (k !== (rule?.freq ?? null)) setRule(k ? make(k) : null); } }, tr(`repeat.${k ?? 'off'}`)))),
    rule?.freq === 'weekly' && h('div.chips', { role: 'group', 'aria-label': tr('repeat.days') }, dayNames().map((name, i) => h('button.chip', {
      type: 'button', 'aria-pressed': String(rule.weekdays.includes(i)),
      onClick: () => setRule({ ...rule, weekdays: rule.weekdays.includes(i) ? rule.weekdays.filter((d) => d !== i) : [...rule.weekdays, i].sort() }),
    }, name))),
    rule?.freq === 'monthly' && h('label.field.inline', h('span', tr('repeat.monthDay')),
      h('select', { value: String(rule.monthDay), onChange: (e) => setRule({ ...rule, monthDay: Number(e.target.value) }) },
        Array.from({ length: 31 }, (_, i) => h('option', { value: String(i + 1), selected: i + 1 === rule.monthDay }, num(i + 1)))),
      rule.monthDay > 28 && h('small', tr('repeat.shortMonths'))),
    rule && h('div.repeat-options',
      rule.freq === 'daily' && numberField('interval', 'repeat.interval'),
      h('label.field', h('span', tr('repeat.column')),
        h('select', { value: chosen, onChange: (e) => setRule(rule, e.target.value) },
          targets.map((c) => h('option', { value: c.id }, columnName(c))))),
      h('label.field', h('span', tr('repeat.end')),
        h('select', { value: mode, onChange: (e) => {
          const next = e.target.value;
          if (next === 'date') { e.target.value = mode; pickEnd(); }
          else setRule({ ...rule, end: null, count: next === 'count' ? 5 : null });
        } }, h('option', { value: 'never' }, tr('repeat.noEnd')),
        h('option', { value: 'count' }, tr('repeat.byCount')),
        h('option', { value: 'date' }, tr('repeat.byDate')))),
      mode === 'count' && numberField('count', 'repeat.count'),
      mode === 'date' && h('button.field-btn.repeat-date', { type: 'button', onClick: pickEnd },
        icon('calendar'), h('span', tr('repeat.ends')), h('strong', longDate(rule.end)))),
    rule && h('small.repeat-note', { 'aria-live': 'polite', role: (invalidInterval || invalidCount || invalidDays || invalidEnd) ? 'alert' : null },
      invalidInterval ? tr('error.interval') : invalidCount ? tr('error.repeatCount')
        : invalidDays ? tr('error.repeatDays') : invalidEnd ? tr('error.repeatEnd')
          : [ruleText(rule), mode === 'count' && tr('repeat.includesFirst')]));
}

const eventText = (e) => {
  if (e.type === 'create') return tr(e.auto ? 'event.createAuto' : 'event.create');
  if (e.type === 'globalize') return tr('event.globalize', { day: longDate(e.from.date) });
  if (e.type === 'move') return tr('event.move', { from: longDate(e.from.date), to: e.to.date ? longDate(e.to.date) : columnName(app.state.columns.get('later')) });
  if (e.type === 'schedule') return tr('event.schedule', { to: e.to.date ? longDate(e.to.date) : columnName(app.state.columns.get('later')) });
  if (e.type === 'stage' && e.from?.date && e.to?.columnId === 'later') return tr('event.move', { from: longDate(e.from.date), to: columnThen(e) });
  if (e.type === 'stage') return tr('event.stage', { column: columnThen(e) });
  return tr(`event.${e.type}`);
};

/* ---------- الحوار ---------- */

export async function openDetails(id, { restore = null } = {}) {
  const base = app.state.tasks.get(id);
  if (!base) return;
  const original = restore?.base ?? pickFields(base);
  const draft = restore?.draft ?? pickFields(base);
  const series = base.seriesId && app.state.series.get(base.seriesId);
  const baseRule = series ? ruleForTask(series, base.seriesDate) : null;
  const baseColumn = baseRule ? repeatTarget(segmentOn(series, base.seriesDate).fields.columnId) : null;
  let repeatColumn = restore?.repeatColumn ?? baseColumn;
  let rule = restore ? restore.rule : structuredClone(baseRule);
  let image = null;       // صورة جديدة بانتظار الحفظ
  let imageUrl = null;
  let events = null;
  let linkText = '';
  let d;

  const targetChanged = () => !!rule && !!baseRule && repeatTarget(repeatColumn) !== baseColumn;
  const dirty = () => targetChanged() || image !== null || FIELDS.some((k) => !same(draft[k], original[k])) || !same(rule, baseRule);
  const touch = () => { if (dirty()) keepDraft({ id, base: original, draft, rule, repeatColumn }); else dropDraft(); };
  const set = (k, v) => { draft[k] = v; touch(); d.refresh(); };
  const task = () => app.state.tasks.get(id);

  const save = async () => {
    if (!draft.title.trim()) { toast(tx('error.title'), { kind: 'error' }); d.el.querySelector('.title-input').focus(); return false; }
    if (rule) { try { checkRule(rule, (baseRule ? base.seriesDate : draft.date) ?? toKey()); } catch (e) { toast(() => e.message, { kind: 'error' }); return false; } }
    if (!dirty()) return true;

    draft.checklist = draft.checklist.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text);
    const ruleChanged = targetChanged() || !same(rule, baseRule);
    const shared = FIELDS.some((k) => !['date', 'columnId'].includes(k) && !same(draft[k], original[k]));
    let scope = 'one';
    if (baseRule && ruleChanged) scope = 'rest';
    else if (baseRule && shared) {
      scope = await ask({
        title: tx('task.scopeTitle'), text: tx('task.scopeText'),
        options: [{ label: tx('move.onlyThis'), value: 'one' }, { label: tx('move.thisAndLater'), value: 'rest', primary: false }],
      });
      if (!scope) return false;
    }

    let ok = false;
    const write = async ({ force = false, dropImage = false } = {}) => {
      await app.run((t) => {
        const now = t.get('tasks', id);
        if (!now) throw new UserError('error.taskDeleted');
        const changed = FIELDS.filter((k) => !same(draft[k], original[k]));
        const clash = changed.filter((k) => !same(now[k], original[k]) && !same(now[k], draft[k]));
        if (clash.length && !force) { const e = new UserError('task.clashTitle'); e.conflict = true; throw e; }
        const fields = Object.fromEntries(changed.filter((k) => !['date', 'columnId'].includes(k)).map((k) => [k, draft[k]]));
        if (image && !dropImage) { t.putRaw('images', image); fields.cover = { type: 'image', imageId: image.id }; }
        else if (image) delete fields.cover;
        updateTask(t, id, fields);
        if ((draft.date || draft.columnId === 'later') && (changed.includes('date') || changed.includes('columnId'))) {
          placeTask(t, id, { date: draft.date, columnId: draft.columnId ?? undefined });
        }
        const saved = t.get('tasks', id);
        if (!baseRule && rule) startSeries(t, saved, rule, repeatColumn ?? saved.columnId);
        else if (baseRule && !rule) stopSeriesFrom(t, saved);
        else if (baseRule && scope === 'rest') editSeriesFrom(t, saved, rule, repeatColumn, { keepDetails: !shared });
      }, {
        onSuccess: () => { ok = true; dropDraft(); announce(tr('task.saved')); if (image && !dropImage) app.images.put(image); },
        onUserError: async (e) => {
          if (!e.conflict) return false;
          const choice = await ask({
            title: tx('task.clashTitle'), text: tx('task.clashText'),
            options: [{ label: tx('task.clashMine'), value: 'mine' }, { label: tx('task.clashLatest'), value: 'latest', primary: false }],
          });
          if (choice === 'mine') await write({ force: true });
          if (choice === 'latest') { dropDraft(); Object.assign(original, pickFields(task())); d.close('reopen'); }
          return true;
        },
        // تعذّر حفظ الصورة لا يمنع حفظ النص
        onSaveError: image && !dropImage ? async () => {
          if (!(await confirm(tx('task.imageFailTitle'), tx('task.imageFailText'), tx('task.imageFailGo')))) return false;
          await write({ force, dropImage: true });
          return true;
        } : null,
      });
    };
    await write();
    return ok;
  };

  const saveAndClose = async () => {
    const finished = draft.checklist.length > 0 && draft.checklist.every((s) => s.done) && !original.checklist.every((s) => s.done);
    if (!(await save())) return;
    d.close(true);
    const x = task();
    if (finished && x?.columnId && !isDone(app.state, x)) {
      toast(tx('task.stepsDone'), { actions: [{ label: tx('task.finish'), run: () => cmd.toggle(id) }] });
    }
  };

  /** أوامر النقل والحذف تعمل على المحفوظ، فنسأل عن المسودة أولاً. */
  const leaveThen = async (run) => {
    if (dirty()) {
      const choice = await ask({ title: tx('task.unsavedTitle'), options: [{ label: tx('task.saveAndGo'), value: 'save' }, { label: tx('task.goWithout'), value: 'drop', primary: false }] });
      if (!choice || (choice === 'save' && !(await save()))) return;
      dropDraft();
    }
    d.close(true);
    await run();
  };

  const onImage = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try {
      image = await prepareImage(file);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(new Blob([image.bytes], { type: image.type }));
      draft.cover = { type: 'image', imageId: image.id };
      d.refresh();
    } catch (err) { toast(() => err.message, { kind: 'error' }); }
  };

  const addLink = (input) => {
    const url = safeUrl(input.value);
    if (!url) { toast(tx('task.linkBad'), { kind: 'error' }); return; }
    draft.links.push({ id: newId(), url, label: linkText.trim() });
    linkText = '';
    input.value = '';
    input.closest('.link-add').querySelector('.link-label').value = '';
    touch(); d.refresh();
  };

  d = openDialog({
    title: tx('task.title'), className: 'details',
    guard: async () => {
      if (!dirty()) { dropDraft(); return true; }
      const choice = await ask({
        title: tx('task.unsavedTitle'), text: tx('task.unsavedText'), cancel: tx('task.keepEditing'),
        options: [{ label: tx('common.save'), value: 'save' }, { label: tx('task.discard'), value: 'drop', danger: true }],
      });
      if (choice === 'save') { await saveAndClose(); return false; }
      if (choice === 'drop') { dropDraft(); return true; }
      return false;
    },
    render: () => {
      const now = task() ?? base;
      const done = now.date && isDone(app.state, now);
      const coverUrl = draft.cover?.type === 'image' ? (image ? imageUrl : app.images.url(draft.cover.imageId)) : null;
      const focus = focusSecondsFor(app.state, id);
      return [
        coverUrl && h('div.cover.image.big', h('img', { src: coverUrl, alt: '' })),
        draft.cover?.type === 'color' && h('div.cover', { 'data-color': draft.cover.color }),
        h('textarea.title-input', {
          rows: 1, value: draft.title, maxlength: Math.max(200, original.title.length), 'aria-label': tr('task.name'), autofocus: true, dir: 'auto',
          onInput: (e) => { draft.title = e.target.value.replace(/\n/g, ' '); grow(e.target); touch(); },
          onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); saveAndClose(); } },
        }),
        h('div.field-row',
          now.columnId && h('label.field.inline', h('span', tr('task.column')), h('select', { value: draft.columnId, onChange: (e) => {
            draft.date = e.target.value === 'later' ? null : draft.date ?? app.ui.date;
            if (!draft.date && !baseRule) rule = null;
            set('columnId', e.target.value);
          } },
            columns(app.state).map((c) => h('option', { value: c.id, selected: c.id === draft.columnId }, columnName(c))))),
          h('button.field-btn', {
            type: 'button', disabled: done && draft.columnId === now.columnId, title: done ? tr('task.dayLocked') : null,
            onClick: async () => { const k = await pickDate({ title: tx('task.day'), value: draft.date }); if (k) { if (!draft.columnId || draft.columnId === 'later') draft.columnId = 'todo'; set('date', k); } },
          }, icon('calendar'), h('span', tr('task.day')), h('strong', draft.date ? longDate(draft.date) : tr('task.unscheduled')))),
        section('note', tr('task.description'), h('textarea.desc', { rows: 3, value: draft.description, placeholder: tr('task.descriptionHint'), 'aria-label': tr('task.description'), dir: 'auto', onInput: (e) => { draft.description = e.target.value; grow(e.target); touch(); } })),
        checklist(draft, touch, () => d.refresh()),
        section('flag', tr('task.priority'), h('div.seg', { role: 'group', 'aria-label': tr('task.priority') }, [...PRIORITIES, null].map((k) =>
          h('button', { type: 'button', 'data-priority': k, 'aria-pressed': String(draft.priority === k), onClick: () => set('priority', k) }, tr(`priority.${k ?? 'none'}`))))),
        section('filter', tr('task.labels'), tagPicker('labels', draft.labels, (x) => { draft.labels = draft.labels.includes(x) ? draft.labels.filter((y) => y !== x) : [...draft.labels, x]; touch(); }, () => d.refresh())),
        section('board', tr('task.project'), tagPicker('projects', draft.projectId ? [draft.projectId] : [], (x) => { draft.projectId = draft.projectId === x ? null : x; touch(); }, () => d.refresh())),
        section('bell', tr('task.due'),
          h('div.field-row',
            h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: tx('task.due'), value: draft.due?.date ?? draft.date, clear: tx('task.noDue') }); if (k !== undefined) set('due', k ? { date: k, time: draft.due?.time ?? null } : null); } },
              icon('calendar'), h('strong', draft.due ? longDate(draft.due.date) : tr('task.noDue'))),
            draft.due && timeSelect(draft.due.time, (time) => set('due', { ...draft.due, time }))),
          draft.due && h('label.switch', h('input', { type: 'checkbox', checked: draft.reminder, onChange: (e) => set('reminder', e.target.checked) }), h('span', tr('task.remind'))),
          draft.due && !draft.due.time && h('small', tr('task.dueAllDay')),
          draft.due && draft.date && draft.due.date < draft.date && h('p.warn', { role: 'alert' }, icon('alert'), tr('task.dueEarly'))),
        section('clock', tr('task.estimate'), h('div.chips', [5, 15, 30, 45, 60, 90].map((m) => h('button.chip', { type: 'button', 'aria-pressed': String(draft.estimate === m), onClick: () => set('estimate', draft.estimate === m ? null : m) }, duration(m))),
          h('label.field.inline', h('span', tr('task.inMinutes')), h('input.minutes', {
            type: 'text', inputmode: 'numeric', maxlength: 4, value: draft.estimate ? digits(draft.estimate) : '', 'aria-label': tr('task.estimateLabel'),
            onInput: (e) => { const n = parseInt(latinDigits(e.target.value).replace(/\D/g, ''), 10); draft.estimate = n > 0 ? n : null; touch(); },
            onBlur: () => d.refresh(),
          }))), focus > 0 && h('small', tr('task.focusTotal', { time: duration(focus / 60) }))),
        repeatFields(rule, baseRule ? base.seriesDate : draft.date, repeatColumn ?? draft.columnId, (r, target) => {
          rule = r;
          if (target) repeatColumn = target;
          touch(); d.refresh();
        }),
        section('link', tr('task.links'),
          h('ul.links', draft.links.map((l, i) => h('li', { 'data-key': l.id }, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), h('bdi', l.label || l.url)),
            iconButton('close', tr('task.linkRemove'), { onClick: () => { draft.links.splice(i, 1); touch(); d.refresh(); } })))),
          h('div.link-add', { 'data-key': 'link-add' },
            h('input.link-label', { type: 'text', placeholder: tr('task.linkNameHint'), 'aria-label': tr('task.linkName'), maxlength: 100, dir: 'auto', onInput: (e) => { linkText = e.target.value; } }),
            h('input.link-url', { type: 'url', placeholder: 'https://', 'aria-label': tr('task.linkUrl'), dir: 'ltr', onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(e.currentTarget); } } }),
            h('button.btn', { type: 'button', onClick: (e) => addLink(e.currentTarget.previousSibling) }, tr('common.add')))),
        section('image', tr('task.cover'),
          cmd.swatches(COLORS, draft.cover?.color, (k) => { image = null; set('cover', { type: 'color', color: k }); }, { label: tr('task.coverColor') }),
          h('div.field-row',
            h('label.btn.file', icon('image'), tr('task.coverImage'), h('input.sr', { type: 'file', accept: 'image/*', onChange: onImage })),
            draft.cover && h('button.btn', { type: 'button', onClick: () => { image = null; set('cover', null); } }, tr('task.coverRemove'))),
          h('small', tr('task.coverNote'))),
        h('details.history', { onToggle: async (e) => { if (e.currentTarget.open && !events) { events = await app.store.eventsOf(id); d.refresh(); } } },
          h('summary', icon('history'), tr('task.history')),
          events && h('ol', events.map((ev) => h('li', { 'data-key': ev.id }, h('span', eventText(ev)), h('time', momentText(ev.at))))),
          now.completionUnknown && h('small', tr('task.completionUnknown'))),
      ];
    },
    footer: () => {
      const now = task() ?? base;
      return [
        h('button.btn.primary', { type: 'button', onClick: saveAndClose }, tr('common.save')),
        h('button.btn', { type: 'button', onClick: () => d.dismiss() }, tr('common.cancel')),
        h('button.btn.push', { type: 'button', 'aria-haspopup': 'menu', onClick: (e) => {
          const items = now.columnId
            ? cmd.cardActions(id, { anchor: () => document.querySelector('[data-focus="home"]') })
            : [{ label: tx('move.schedule'), icon: 'calendar', run: () => cmd.schedule(id) }, { label: tx('card.template'), icon: 'template', run: () => cmd.makeTemplate(id) }, { label: tx('card.trash'), icon: 'trash', danger: true, run: () => cmd.trash([id]) }];
          openMenu(e.currentTarget, items.filter(Boolean).map((x) => (x.run ? { ...x, run: () => leaveThen(x.run) } : x)), { title: tx('task.actionsTitle') });
        } }, icon('more'), tr('task.actions')),
      ];
    },
  });
  d.el.querySelectorAll('textarea').forEach(grow);
  const input = d.el.querySelector('.title-input');
  input.setSelectionRange(input.value.length, input.value.length);
  const off = app.store.subscribe(() => d.refresh());
  const outcome = await d.closed;
  off();
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  if (outcome === 'reopen') openDetails(id);
}

/* ---------- مهمة جديدة ---------- */

/** الزر العام: يوضّح اليوم والعمود بوضوح قبل الإضافة. */
export function newTask({ inbox = false, restore = null, quick = null } = {}) {
  if (hasDialog()) return;
  const { state, ui } = app;
  const open = columns(state);
  const draft = restore?.draft ?? {
    title: quick?.text ?? '', date: inbox || ui.view === 'inbox' ? null : ui.date,
    columnId: quick?.columnId ?? 'todo', templateId: quick?.templateId ?? null,
    rule: quick ? { freq: 'daily', end: null } : null,
  };
  if (!state.columns.has(draft.columnId)) draft.columnId = open.find((c) => c.role !== 'done' && c.id !== 'later').id;
  if (draft.date && !isKey(draft.date)) draft.date = ui.date;
  if (draft.templateId && !state.templates.has(draft.templateId)) draft.templateId = null;
  const touch = () => (draft.title.trim() || draft.templateId || draft.rule ? keepDraft({ id: null, draft }) : dropDraft());
  const templates = [...state.templates.values()];
  let busy = false;

  const submit = async (more) => {
    if (busy) return;
    const error = d.el.querySelector('.repeat-note[role="alert"]');
    if (error) {
      error.scrollIntoView({ block: 'nearest' });
      d.el.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    busy = true;
    const where = { date: draft.date, columnId: draft.date ? draft.columnId : null };
    const scheduled = draft.date && draft.columnId !== 'later';
    const finish = (value) => {
      dropDraft();
      if (quick && app.ui.quick === quick) { app.ui.quick = null; app.savePlace(); app.render(); }
      d.close(true);
      if (more) openDetails(value.id);
      else if (value.date && value.date !== app.ui.date) toast(tx('new.addedTo', { day: () => cmd.nearDate(value.date) }), { actions: [{ label: tx('common.view'), run: () => cmd.showTask(value.id) }] });
    };
    try {
      await cmd.quickAdd({ ...where, title: draft.title, templateId: draft.templateId }, {
        rule: scheduled ? draft.rule : null, repeatColumn: repeatTarget(draft.repeatColumn ?? draft.columnId), onSuccess: finish,
      });
    } finally { busy = false; }
  };

  const d = openDialog({
    title: tx('new.button'), className: 'new-task',
    render: (api) => [
      h('form', { onSubmit: (e) => { e.preventDefault(); submit(false); } },
        h('input.title-input', { type: 'text', value: draft.title, maxlength: 200, placeholder: tr(draft.templateId ? 'new.templatePrompt' : 'new.prompt'), 'aria-label': tr('task.name'), autofocus: true, autocomplete: 'off', enterkeyhint: 'done', dir: 'auto', onInput: (e) => { draft.title = e.target.value; touch(); } })),
      h('p.where', { role: 'status' }, draft.date && draft.columnId === 'later' ? tr('lane.global') : draft.date
        ? parts('new.where', { date: h('strong', longDate(draft.date)), column: h('strong', h('bdi', columnName(app.state.columns.get(draft.columnId)))) })
        : parts('new.whereInbox', { inbox: h('strong', tr('nav.inbox')) })),
      h('div.field-row',
        h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: tx('task.day'), value: draft.date, clear: tx('new.noDate') }); if (k !== undefined) { draft.date = k; if (!k) draft.rule = null; if (draft.columnId === 'later') draft.columnId = repeatTarget('todo'); touch(); api.refresh(); } } }, icon('calendar'), h('strong', draft.date && draft.columnId === 'later' ? tr('task.unscheduled') : draft.date ? longDate(draft.date) : tr('nav.inbox'))),
        draft.date && h('label.field.inline', h('span', tr('task.column')), h('select', { value: draft.columnId, onChange: (e) => { draft.columnId = e.target.value; if (draft.columnId === 'later') draft.rule = null; touch(); api.refresh(); } }, open.map((c) => h('option', { value: c.id, selected: c.id === draft.columnId }, columnName(c)))))),
      templates.length > 0 && h('div.chips', { role: 'group', 'aria-label': tr('settings.templates') }, h('span.chips-label', icon('template'), tr('new.fromTemplate')),
        templates.map((x) => h('button.chip', { type: 'button', 'data-key': x.id, 'aria-pressed': String(draft.templateId === x.id), onClick: () => { draft.templateId = draft.templateId === x.id ? null : x.id; touch(); api.refresh(); } }, h('bdi', x.name)))),
      repeatFields(draft.rule, draft.columnId === 'later' ? null : draft.date, draft.repeatColumn ?? draft.columnId, (rule, target) => {
        draft.rule = rule;
        if (target) draft.repeatColumn = target;
        touch(); api.refresh();
      }),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', onClick: () => submit(false) }, tr('common.add')),
      h('button.btn', { type: 'button', onClick: () => submit(true) }, tr('new.andOpen')),
      h('button.btn.wide-only', { type: 'button', onClick: () => api.dismiss() }, tr('common.cancel')),
    ],
    guard: async () => {
      if (!draft.title.trim()) { dropDraft(); return true; }
      if (await confirm(tx('new.dropTitle'), tx('new.dropText'), tx('new.drop'), true)) { dropDraft(); return true; }
      return false;
    },
  });
}
