// حوار تفاصيل المهمة. كل التعديلات مسودة حتى «حفظ»، والمسودة تنجو من الإغلاق المفاجئ.
import { isKey, toKey, weekday, DAY_NAMES } from '../core/dates.js';
import { newId } from '../core/ids.js';
import { ruleText, segmentOn } from '../core/recurrence.js';
import { brief, digits, duration, latinDigits, longDate, momentText, timeText } from '../core/text.js';
import { safeUrl, UserError } from '../core/schema.js';
import { columns, focusSecondsFor, isDone } from '../core/query.js';
import { placeTask, updateTask } from '../app/tasks.js';
import { saveTag, useTemplate, templateFields } from '../app/organize.js';
import { checkRule, editSeriesFrom, startSeries, stopSeriesFrom } from '../app/series.js';
import { prepareImage } from '../data/images.js';
import { COLORS, NO_PRIORITY, PRIORITIES } from './exports.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { announce, ask, confirm, hasDialog, openDialog, openMenu, toast } from './overlay.js';
import { pickDate } from './datepicker.js';
import * as cmd from './commands.js';

const DRAFT_KEY = 'mahami.draft';
const FIELDS = ['title', 'description', 'priority', 'labels', 'projectId', 'due', 'reminder', 'estimate', 'checklist', 'links', 'cover', 'date', 'columnId'];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pickFields = (task) => structuredClone(Object.fromEntries(FIELDS.map((k) => [k, task[k] ?? null])));

const ruleOf = (task) => {
  const series = task.seriesId && app.state.series.get(task.seriesId);
  return series ? segmentOn(series, task.seriesDate)?.rule ?? null : null;
};

/* ---------- المسودات ---------- */

const keepDraft = (data) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* المسودة تبقى مفتوحة في الحوار */ } };
const dropDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* لا شيء يُحذف */ } };

/** يعرض استعادة مسودة بقيت من إغلاق مفاجئ أو من تحديث التطبيق. */
export function offerDraft() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { dropDraft(); return; }
  if (!saved?.draft) return;
  if (saved.id && !app.state.tasks.has(saved.id)) { dropDraft(); return; }
  toast(`لديك مسودة لم تُحفظ: ${brief(saved.draft.title) || 'مهمة جديدة'}`, {
    ms: 20000,
    actions: [
      { label: 'متابعة التعديل', run: () => (saved.id ? openDetails(saved.id, { restore: saved }) : newTask({ restore: saved })) },
      { label: 'تجاهل', run: dropDraft },
    ],
  });
}

/* ---------- عناصر النموذج ---------- */

const section = (name, title, ...content) => h('section.form-sec', { 'data-key': `sec-${title}` }, h('h3', icon(name), title), content);

const grow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };

function timeSelect(value, onChange) {
  const [hh, mm] = value ? value.split(':') : ['', '00'];
  const minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0')), mm])].sort();
  return h('div.time', { role: 'group', 'aria-label': 'وقت الموعد' },
    h('select', { 'aria-label': 'الساعة', value: hh, onChange: (e) => onChange(e.target.value ? `${e.target.value}:${mm}` : null) },
      h('option', { value: '' }, 'بلا وقت'),
      Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((x) => h('option', { value: x, selected: x === hh }, timeText(`${x}:00`).replace(':٠٠', '')))),
    hh && h('select', { 'aria-label': 'الدقيقة', value: mm, onChange: (e) => onChange(`${hh}:${e.target.value}`) },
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
  return section('steps', 'قائمة الخطوات',
    draft.checklist.length > 0 && h('div.steps-head', h('span', `اكتمل ${digits(done)} من ${digits(draft.checklist.length)}`),
      h('span.bar', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(done / draft.checklist.length) * 100}%` } }))),
    h('ul.steps-list', draft.checklist.map((s, i) => h('li', { 'data-key': s.id, class: s.done && 'done' },
      h('label.tick-box', h('input', { type: 'checkbox', checked: s.done, 'aria-label': `إكمال: ${s.text}`, onChange: (e) => { s.done = e.target.checked; touch(); refresh(); } })),
      h('input.step-text', { type: 'text', value: s.text, 'aria-label': `نص الخطوة ${digits(i + 1)}`, maxlength: 500, dir: 'auto', onInput: (e) => { s.text = e.target.value; touch(); } }),
      iconButton('up', 'تحريك الخطوة لأعلى', { disabled: i === 0, onClick: () => move(i, -1) }),
      iconButton('down', 'تحريك الخطوة لأسفل', { disabled: i === draft.checklist.length - 1, onClick: () => move(i, 1) }),
      iconButton('close', 'حذف الخطوة', { onClick: () => { draft.checklist.splice(i, 1); touch(); refresh(); } })))),
    h('div.inline-add', { 'data-key': 'step-add' },
      input = h('input', {
        type: 'text', placeholder: 'أضف خطوة ثم اضغط Enter', 'aria-label': 'خطوة جديدة', maxlength: 500, dir: 'auto', enterkeyhint: 'done',
        onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input = e.currentTarget; add(); } },
      }),
      h('button.btn', { type: 'button', onClick: (e) => { input = e.currentTarget.previousSibling; add(); input.focus(); } }, 'إضافة')));
}

/** اختيار تسميات أو مشروع مع إنشاء جديد في المكان نفسه. */
function tagPicker(store, selected, onToggle, refresh, noun) {
  const all = [...app.state[store].values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const create = async (e) => {
    const anchor = e.currentTarget;
    let name = '';
    let color = Object.keys(COLORS)[(all.length + 1) % Object.keys(COLORS).length];
    const d = openDialog({
      title: `${noun} جديد${store === 'labels' ? 'ة' : ''}`, className: 'ask',
      render: (api) => h('form', { onSubmit: (ev) => { ev.preventDefault(); if (name.trim()) api.close(true); } },
        h('label.field', h('span', 'الاسم'), h('input', { type: 'text', maxlength: 40, autofocus: true, dir: 'auto', autocomplete: 'off', onInput: (ev) => { name = ev.target.value; } })),
        h('div.swatches', { role: 'group', 'aria-label': 'اللون' }, Object.entries(COLORS).map(([k, label]) => h('button.swatch', {
          type: 'button', 'data-color': k, 'aria-label': label, title: label, 'aria-pressed': String(k === color), onClick: () => { color = k; api.refresh(); },
        })))),
      footer: (api) => [h('button.btn.primary', { type: 'button', onClick: () => name.trim() && api.close(true) }, 'إضافة'), h('button.btn', { type: 'button', onClick: () => api.close() }, 'إلغاء')],
    });
    if (!(await d.closed)) return;
    await app.run((t) => saveTag(t, store, { name, color }), { onSuccess: ({ value }) => { if (!selected.includes(value.id)) onToggle(value.id); refresh(); } });
    anchor?.focus?.();
  };
  return h('div.chips', { role: 'group', 'aria-label': noun },
    all.map((x) => h('button.chip.tagged', { type: 'button', 'data-key': x.id, 'data-color': x.color, 'aria-pressed': String(selected.includes(x.id)), onClick: () => { onToggle(x.id); refresh(); } }, h('span.dot', { 'data-color': x.color }), x.name)),
    h('button.chip', { type: 'button', 'data-key': 'new', onClick: create }, icon('plus'), 'جديد'));
}

function repeatFields(rule, date, setRule) {
  const base = date ?? toKey();
  const make = (freq) => ({
    freq, end: rule?.end ?? null,
    ...(freq === 'weekly' && { weekdays: rule?.weekdays ?? [weekday(base)] }),
    ...(freq === 'monthly' && { monthDay: rule?.monthDay ?? Number(base.slice(8)) }),
  });
  return [
    h('div.seg', { role: 'group', 'aria-label': 'نمط التكرار' }, [[null, 'بلا'], ['daily', 'يومي'], ['weekly', 'أسبوعي'], ['monthly', 'شهري']].map(([k, name]) =>
      h('button', { type: 'button', 'aria-pressed': String((rule?.freq ?? null) === k), onClick: () => setRule(k ? make(k) : null) }, name))),
    rule?.freq === 'weekly' && h('div.chips', { role: 'group', 'aria-label': 'أيام التكرار' }, DAY_NAMES.map((name, i) => h('button.chip', {
      type: 'button', 'aria-pressed': String(rule.weekdays.includes(i)),
      onClick: () => setRule({ ...rule, weekdays: rule.weekdays.includes(i) ? rule.weekdays.filter((d) => d !== i) : [...rule.weekdays, i].sort() }),
    }, name))),
    rule?.freq === 'monthly' && h('label.field.inline', h('span', 'يوم الشهر'),
      h('select', { value: String(rule.monthDay), onChange: (e) => setRule({ ...rule, monthDay: Number(e.target.value) }) },
        Array.from({ length: 31 }, (_, i) => h('option', { value: String(i + 1), selected: i + 1 === rule.monthDay }, digits(i + 1)))),
      rule.monthDay > 28 && h('small', 'في الأشهر الأقصر يُستخدم آخر يوم في الشهر.')),
    rule && h('div.field-row',
      h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: 'نهاية التكرار', value: rule.end, clear: 'بلا نهاية' }); if (k !== undefined) setRule({ ...rule, end: k }); } },
        icon('calendar'), h('span', 'ينتهي'), h('strong', rule.end ? longDate(rule.end) : 'بلا نهاية')),
      h('small', ruleText(rule))),
  ];
}

const EVENT_TEXT = {
  create: (e) => (e.auto ? 'أُنشئت تلقائيًا من التكرار' : 'أُنشئت المهمة'),
  import: () => 'استُوردت من القائمة السابقة',
  move: (e) => `رُحّلت من ${longDate(e.from.date)} إلى ${longDate(e.to.date)}`,
  schedule: (e) => `جُدولت في ${longDate(e.to.date)}`,
  stage: (e) => `نُقلت إلى ${e.snapshot.columnName}`,
  complete: () => 'أُنجزت',
  reopen: () => 'أُعيد فتحها',
  archive: () => 'أُرشفت', delete: () => 'نُقلت إلى السلة', restore: () => 'استُعيدت',
  pin: () => 'ثُبّتت ضمن أهم ثلاث', unpin: () => 'أُزيل تثبيتها',
};

/* ---------- الحوار ---------- */

export async function openDetails(id, { restore = null } = {}) {
  const base = app.state.tasks.get(id);
  if (!base) return;
  const original = restore?.base ?? pickFields(base);
  const draft = restore?.draft ?? pickFields(base);
  const baseRule = ruleOf(base);
  let rule = restore ? restore.rule : structuredClone(baseRule);
  let image = null;       // صورة جديدة بانتظار الحفظ
  let imageUrl = null;
  let events = null;
  let linkText = '';
  let d;

  const dirty = () => image !== null || FIELDS.some((k) => !same(draft[k], original[k])) || !same(rule, baseRule);
  const touch = () => { if (dirty()) keepDraft({ id, base: original, draft, rule }); else dropDraft(); };
  const set = (k, v) => { draft[k] = v; touch(); d.refresh(); };
  const task = () => app.state.tasks.get(id);

  const save = async () => {
    if (!draft.title.trim()) { toast('اكتب عنوان المهمة أولًا', { kind: 'error' }); d.el.querySelector('.title-input').focus(); return false; }
    if (rule) { try { checkRule(rule, draft.date ?? toKey()); } catch (e) { toast(e.message, { kind: 'error' }); return false; } }
    if (!dirty()) return true;

    draft.checklist = draft.checklist.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text);
    const ruleChanged = !same(rule, baseRule);
    const shared = FIELDS.some((k) => !['date', 'columnId'].includes(k) && !same(draft[k], original[k]));
    let scope = 'one';
    if (baseRule && ruleChanged) scope = 'rest';
    else if (baseRule && shared) {
      scope = await ask({
        title: 'مهمة متكررة', text: 'على أي النسخ تُطبّق التعديلات؟ النسخ السابقة لا تتغير.',
        options: [{ label: 'هذه المرة', value: 'one' }, { label: 'هذه وما بعدها', value: 'rest', primary: false }],
      });
      if (!scope) return false;
    }

    let ok = false;
    const write = async ({ force = false, dropImage = false } = {}) => {
      await app.run((t) => {
        const now = t.get('tasks', id);
        if (!now) throw new UserError('حُذفت هذه المهمة في نافذة أخرى');
        const changed = FIELDS.filter((k) => !same(draft[k], original[k]));
        const clash = changed.filter((k) => !same(now[k], original[k]) && !same(now[k], draft[k]));
        if (clash.length && !force) { const e = new UserError('conflict'); e.conflict = true; throw e; }
        const fields = Object.fromEntries(changed.filter((k) => !['date', 'columnId'].includes(k)).map((k) => [k, draft[k]]));
        if (image && !dropImage) { t.putRaw('images', image); fields.cover = { type: 'image', imageId: image.id }; }
        else if (image) delete fields.cover;
        updateTask(t, id, fields);
        if (draft.date && (changed.includes('date') || changed.includes('columnId'))) {
          placeTask(t, id, { date: draft.date, columnId: draft.columnId ?? undefined });
        }
        const saved = t.get('tasks', id);
        if (!baseRule && rule) startSeries(t, saved, rule);
        else if (baseRule && !rule) stopSeriesFrom(t, saved);
        else if (baseRule && scope === 'rest') editSeriesFrom(t, saved, rule);
      }, {
        onSuccess: () => { ok = true; dropDraft(); announce('حُفظت التعديلات'); if (image && !dropImage) app.images.put(image); },
        onUserError: async (e) => {
          if (!e.conflict) return false;
          const choice = await ask({
            title: 'تغيّرت هذه المهمة في نافذة أخرى', text: 'عُدّلت الحقول نفسها بعد فتحها هنا. لن يُستبدل شيء دون اختيارك.',
            options: [{ label: 'حفظ تعديلاتي', value: 'mine' }, { label: 'عرض النسخة الأحدث', value: 'latest', primary: false }],
          });
          if (choice === 'mine') await write({ force: true });
          if (choice === 'latest') { dropDraft(); Object.assign(original, pickFields(task())); d.close('reopen'); }
          return true;
        },
        // تعذّر حفظ الصورة لا يمنع حفظ النص
        onSaveError: image && !dropImage ? async () => {
          if (!(await confirm('تعذّر حفظ الصورة', 'لا توجد مساحة كافية للصورة على هذا الجهاز. هل تريد حفظ نص المهمة بدونها؟', 'حفظ بدون الصورة'))) return false;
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
    if (finished && x?.date && !isDone(app.state, x)) {
      toast('اكتملت كل الخطوات', { actions: [{ label: 'إنهاء المهمة', run: () => cmd.toggle(id) }] });
    }
  };

  /** أوامر النقل والحذف تعمل على المحفوظ، فنسأل عن المسودة أولاً. */
  const leaveThen = async (run) => {
    if (dirty()) {
      const choice = await ask({ title: 'لديك تعديلات غير محفوظة', options: [{ label: 'حفظ ومتابعة', value: 'save' }, { label: 'متابعة دون حفظ', value: 'drop', primary: false }] });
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
    } catch (err) { toast(err.message, { kind: 'error' }); }
  };

  const addLink = (input) => {
    const url = safeUrl(input.value);
    if (!url) { toast('أدخل رابط ويب صحيحًا يبدأ بـ https', { kind: 'error' }); return; }
    draft.links.push({ id: newId(), url, label: linkText.trim() });
    linkText = '';
    input.value = '';
    input.closest('.link-add').querySelector('.link-label').value = '';
    touch(); d.refresh();
  };

  d = openDialog({
    title: 'تفاصيل المهمة', className: 'details',
    guard: async () => {
      if (!dirty()) { dropDraft(); return true; }
      const choice = await ask({
        title: 'لديك تعديلات غير محفوظة', text: 'هل تريد حفظها قبل الإغلاق؟', cancel: 'متابعة التعديل',
        options: [{ label: 'حفظ', value: 'save' }, { label: 'تجاهل التعديلات', value: 'drop', danger: true }],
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
          rows: 1, value: draft.title, maxlength: Math.max(200, original.title.length), 'aria-label': 'عنوان المهمة', autofocus: true, dir: 'auto',
          onInput: (e) => { draft.title = e.target.value.replace(/\n/g, ' '); grow(e.target); touch(); },
          onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); saveAndClose(); } },
        }),
        h('div.field-row',
          now.date && h('label.field.inline', h('span', 'العمود'), h('select', { value: draft.columnId, onChange: (e) => set('columnId', e.target.value) },
            columns(app.state).map((c) => h('option', { value: c.id, selected: c.id === draft.columnId }, c.name)))),
          h('button.field-btn', {
            type: 'button', disabled: done && draft.columnId === now.columnId, title: done ? 'أعد فتح المهمة لنقلها إلى يوم آخر' : null,
            onClick: async () => { const k = await pickDate({ title: 'يوم العمل', value: draft.date }); if (k) { draft.columnId ??= 'todo'; set('date', k); } },
          }, icon('calendar'), h('span', 'يوم العمل'), h('strong', draft.date ? longDate(draft.date) : 'غير مجدولة'))),
        section('note', 'الوصف', h('textarea.desc', { rows: 3, value: draft.description, placeholder: 'تفاصيل اختيارية', 'aria-label': 'الوصف', dir: 'auto', onInput: (e) => { draft.description = e.target.value; grow(e.target); touch(); } })),
        checklist(draft, touch, () => d.refresh()),
        section('flag', 'الأولوية', h('div.seg', { role: 'group', 'aria-label': 'الأولوية' }, [...Object.entries(PRIORITIES).map(([k, v]) => [k, v.name]), [null, NO_PRIORITY]].map(([k, name]) =>
          h('button', { type: 'button', 'data-priority': k, 'aria-pressed': String(draft.priority === k), onClick: () => set('priority', k) }, name)))),
        section('filter', 'التسميات', tagPicker('labels', draft.labels, (x) => { draft.labels = draft.labels.includes(x) ? draft.labels.filter((y) => y !== x) : [...draft.labels, x]; touch(); }, () => d.refresh(), 'تسمية')),
        section('board', 'المشروع', tagPicker('projects', draft.projectId ? [draft.projectId] : [], (x) => { draft.projectId = draft.projectId === x ? null : x; touch(); }, () => d.refresh(), 'مشروع')),
        section('bell', 'الموعد النهائي',
          h('div.field-row',
            h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: 'الموعد النهائي', value: draft.due?.date ?? draft.date, clear: 'بلا موعد' }); if (k !== undefined) set('due', k ? { date: k, time: draft.due?.time ?? null } : null); } },
              icon('calendar'), h('strong', draft.due ? longDate(draft.due.date) : 'بلا موعد')),
            draft.due && timeSelect(draft.due.time, (time) => set('due', { ...draft.due, time }))),
          draft.due && h('label.switch', h('input', { type: 'checkbox', checked: draft.reminder, onChange: (e) => set('reminder', e.target.checked) }), h('span', 'تنبيه داخل التطبيق عند حلول الموعد')),
          draft.due && !draft.due.time && h('small', 'بلا وقت محدد: ينتهي الموعد بنهاية ذلك اليوم.'),
          draft.due && draft.date && draft.due.date < draft.date && h('p.warn', { role: 'alert' }, icon('alert'), 'الموعد النهائي يسبق يوم العمل.')),
        section('clock', 'المدة المقدّرة', h('div.chips', [5, 15, 30, 45, 60, 90].map((m) => h('button.chip', { type: 'button', 'aria-pressed': String(draft.estimate === m), onClick: () => set('estimate', draft.estimate === m ? null : m) }, duration(m))),
          h('label.field.inline', h('span', 'بالدقائق'), h('input.minutes', {
            type: 'text', inputmode: 'numeric', maxlength: 4, value: draft.estimate ? digits(draft.estimate) : '', 'aria-label': 'المدة بالدقائق',
            onInput: (e) => { const n = parseInt(latinDigits(e.target.value).replace(/\D/g, ''), 10); draft.estimate = n > 0 ? n : null; touch(); },
            onBlur: () => d.refresh(),
          }))), focus > 0 && h('small', `وقت التركيز المسجّل: ${duration(focus / 60)}`)),
        section('repeat', 'التكرار', draft.date || rule ? repeatFields(rule, draft.date, (r) => { rule = r; touch(); d.refresh(); }) : h('small', 'حدّد يوم العمل أولًا لتفعيل التكرار.')),
        section('link', 'الروابط',
          h('ul.links', draft.links.map((l, i) => h('li', { 'data-key': l.id }, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), h('bdi', l.label || l.url)),
            iconButton('close', 'حذف الرابط', { onClick: () => { draft.links.splice(i, 1); touch(); d.refresh(); } })))),
          h('div.link-add', { 'data-key': 'link-add' },
            h('input.link-label', { type: 'text', placeholder: 'الاسم (اختياري)', 'aria-label': 'اسم الرابط', maxlength: 100, dir: 'auto', onInput: (e) => { linkText = e.target.value; } }),
            h('input.link-url', { type: 'url', placeholder: 'https://', 'aria-label': 'عنوان الرابط', dir: 'ltr', onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(e.currentTarget); } } }),
            h('button.btn', { type: 'button', onClick: (e) => addLink(e.currentTarget.previousSibling) }, 'إضافة'))),
        section('image', 'الغلاف',
          h('div.swatches', { role: 'group', 'aria-label': 'لون الغلاف' }, Object.entries(COLORS).map(([k, name]) => h('button.swatch', {
            type: 'button', 'data-color': k, 'aria-label': name, title: name, 'aria-pressed': String(draft.cover?.color === k), onClick: () => { image = null; set('cover', { type: 'color', color: k }); },
          }))),
          h('div.field-row',
            h('label.btn.file', icon('image'), 'صورة من الجهاز', h('input.sr', { type: 'file', accept: 'image/*', onChange: onImage })),
            draft.cover && h('button.btn', { type: 'button', onClick: () => { image = null; set('cover', null); } }, 'إزالة الغلاف')),
          h('small', 'تُصغّر الصورة وتُحفظ على هذا الجهاز فقط.')),
        h('details.history', { onToggle: async (e) => { if (e.currentTarget.open && !events) { events = await app.store.eventsOf(id); d.refresh(); } } },
          h('summary', icon('history'), 'سجل المهمة'),
          events && h('ol', events.map((ev) => h('li', { 'data-key': ev.id }, h('span', EVENT_TEXT[ev.type]?.(ev) ?? ev.type), h('time', momentText(ev.at))))),
          now.completionUnknown && h('small', 'تاريخ الإنجاز الأصلي غير معروف، لذلك لا يُحسب ضمن الإحصائيات.')),
      ];
    },
    footer: () => {
      const now = task() ?? base;
      return [
        h('button.btn.primary', { type: 'button', onClick: saveAndClose }, 'حفظ'),
        h('button.btn', { type: 'button', onClick: () => d.dismiss() }, 'إلغاء'),
        h('button.btn.push', { type: 'button', 'aria-haspopup': 'menu', onClick: (e) => {
          const items = now.date
            ? cmd.cardActions(id, { anchor: () => document.querySelector('[data-focus="home"]') })
            : [{ label: 'جدولة', icon: 'calendar', run: () => cmd.schedule(id) }, { label: 'حفظ كقالب', icon: 'template', run: () => cmd.makeTemplate(id) }, { label: 'نقل إلى السلة', icon: 'trash', danger: true, run: () => cmd.trash([id]) }];
          openMenu(e.currentTarget, items.filter(Boolean).map((x) => (x.run ? { ...x, run: () => leaveThen(x.run) } : x)), { title: 'إجراءات المهمة' });
        } }, icon('more'), 'إجراءات'),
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
export function newTask({ inbox = false, restore = null } = {}) {
  if (hasDialog()) return;
  const { state, ui } = app;
  const open = columns(state);
  const draft = restore?.draft ?? { title: '', date: inbox || ui.view === 'inbox' ? null : ui.date, columnId: 'todo', templateId: null };
  if (!state.columns.has(draft.columnId)) draft.columnId = open.find((c) => c.role !== 'done').id;
  if (draft.date && !isKey(draft.date)) draft.date = ui.date;
  const touch = () => (draft.title.trim() ? keepDraft({ id: null, draft }) : dropDraft());
  const templates = [...state.templates.values()];
  let busy = false;

  const submit = async (more) => {
    if (busy) return;
    busy = true;
    const where = { date: draft.date, columnId: draft.date ? draft.columnId : null };
    const finish = (value) => {
      dropDraft();
      d.close(true);
      if (more) openDetails(value.id);
      else if (value.date && value.date !== app.ui.date) toast(`أُضيفت إلى ${cmd.nearDate(value.date)}`, { actions: [{ label: 'عرض', run: () => cmd.showTask(value.id) }] });
    };
    if (draft.templateId && !draft.title.trim()) {
      await app.run((t) => useTemplate(t, draft.templateId, where), { onSuccess: ({ value }) => finish(value) });
    } else {
      const tpl = draft.templateId && app.state.templates.get(draft.templateId);
      await cmd.quickAdd({ ...(tpl ? templateFields(tpl) : {}), title: draft.title, ...where }, { onSuccess: finish });
    }
    busy = false;
  };

  const d = openDialog({
    title: 'مهمة جديدة', className: 'new-task',
    render: (api) => [
      h('form', { onSubmit: (e) => { e.preventDefault(); submit(false); } },
        h('input.title-input', { type: 'text', value: draft.title, maxlength: 200, placeholder: draft.templateId ? 'عنوان القالب، أو اكتب عنوانًا آخر' : 'ما الذي تريد إنجازه؟', 'aria-label': 'عنوان المهمة', autofocus: true, autocomplete: 'off', enterkeyhint: 'done', dir: 'auto', onInput: (e) => { draft.title = e.target.value; touch(); } })),
      h('p.where', { role: 'status' }, draft.date ? ['ستُضاف إلى ', h('strong', longDate(draft.date)), ' في ', h('strong', app.state.columns.get(draft.columnId)?.name)] : ['ستُضاف إلى ', h('strong', 'الوارد'), ' بلا تاريخ']),
      h('div.field-row',
        h('button.field-btn', { type: 'button', onClick: async () => { const k = await pickDate({ title: 'يوم العمل', value: draft.date, clear: 'بلا تاريخ (الوارد)' }); if (k !== undefined) { draft.date = k; touch(); api.refresh(); } } }, icon('calendar'), h('strong', draft.date ? longDate(draft.date) : 'الوارد')),
        draft.date && h('label.field.inline', h('span', 'العمود'), h('select', { value: draft.columnId, onChange: (e) => { draft.columnId = e.target.value; touch(); api.refresh(); } }, open.map((c) => h('option', { value: c.id, selected: c.id === draft.columnId }, c.name))))),
      templates.length > 0 && h('div.chips', { role: 'group', 'aria-label': 'القوالب' }, h('span.chips-label', icon('template'), 'من قالب'),
        templates.map((x) => h('button.chip', { type: 'button', 'data-key': x.id, 'aria-pressed': String(draft.templateId === x.id), onClick: () => { draft.templateId = draft.templateId === x.id ? null : x.id; api.refresh(); } }, x.name))),
    ],
    footer: (api) => [
      h('button.btn.primary', { type: 'button', onClick: () => submit(false) }, 'إضافة'),
      h('button.btn', { type: 'button', onClick: () => submit(true) }, 'إضافة وفتح التفاصيل'),
      h('button.btn.wide-only', { type: 'button', onClick: () => api.dismiss() }, 'إلغاء'),
    ],
    guard: async () => {
      if (!draft.title.trim()) { dropDraft(); return true; }
      if (await confirm('تجاهل المهمة؟', 'لم تُضف هذه المهمة بعد.', 'تجاهل', true)) { dropDraft(); return true; }
      return false;
    },
  });
}
