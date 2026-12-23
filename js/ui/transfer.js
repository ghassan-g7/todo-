// التصدير والاستعادة والقائمة السابقة: كل كتابة تسبقها معاينة.
import { toKey } from '../core/dates.js';
import { count, digits, longDate, momentText } from '../core/text.js';
import { Mutation, State } from '../core/state.js';
import { MEMORY_STORES, STORES, UserError } from '../core/schema.js';
import { BackupError, buildBackup, MAX_BACKUP_BYTES, mergeBackup, parseBackup, planMerge } from '../data/backup.js';
import { deferLegacy, importLegacy, parseLegacy, pendingLegacy, readLegacy, verifyLegacy } from '../data/legacy.js';
import { app, notice } from './ctx.js';
import { downloadText, h, icon } from './dom.js';
import { ask, openDialog, toast } from './overlay.js';
import { pickDate } from './datepicker.js';
import { saved } from './commands.js';

/**
 * ينزّل نسخة كاملة. pending: عمليات لم تُحفظ، تُضاف إلى الملف حتى لا يضيع ما كتبه المستخدم.
 */
export async function exportBackup(pending = []) {
  let dump;
  let partial = false;
  try {
    dump = await app.store.dump();
  } catch {
    partial = true; // تعذّرت القراءة من القرص: نصدّر ما في الذاكرة
    dump = Object.fromEntries(STORES.map((s) => [s, MEMORY_STORES.includes(s) ? [...app.state[s].values()] : []]));
    dump.events = [...app.state.moves.values()];
    dump.tasks = dump.tasks.map((x) => (x.cover?.type === 'image' ? { ...x, cover: null } : x));
  }
  if (pending.length) {
    const scratch = new State();
    scratch.load(dump);
    const rows = Object.fromEntries(STORES.map((s) => [s, new Map(dump[s].map((r) => [r.id, r]))]));
    for (const fn of pending) {
      try {
        const t = new Mutation(scratch);
        fn(t);
        scratch.apply(t.list);
        for (const { store, id, after } of t.list) { if (after) rows[store].set(id, after); else rows[store].delete(id); }
      } catch { /* عملية لم تعد صالحة */ }
    }
    dump = Object.fromEntries(STORES.map((s) => [s, [...rows[s].values()]]));
  }
  const now = new Date();
  downloadText(`mahami-${toKey(now)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.json`, JSON.stringify(buildBackup(dump, now)));
  toast(partial ? 'نُزّلت نسخة من البيانات المتاحة. تعذّرت قراءة الصور والسجل الكامل' : 'نُزّلت النسخة الاحتياطية. احتفظ بها في مكان آمن');
}

const facts = (rows) => h('dl.facts', rows.map(([name, value]) => [h('dt', name), h('dd', value)]));

export async function importFile(file) {
  if (file.size > MAX_BACKUP_BYTES) { toast('الملف كبير جدًا. الحد الأقصى ٣٠٠ ميغابايت', { kind: 'error' }); return; }
  let text;
  try { text = await file.text(); } catch { toast('تعذّرت قراءة الملف', { kind: 'error' }); return; }

  const old = parseLegacy(text);
  if (old.ok && text.trim().startsWith('[')) { // ملف من النسخة السابقة
    if (!old.items.length) { toast('لا توجد مهام في هذا الملف', { kind: 'error' }); return; }
    legacyDialog(text);
    return;
  }

  let parsed;
  try { parsed = parseBackup(text); } catch (error) {
    const reason = error instanceof BackupError ? error.message : 'الملف تالف ولا يمكن قراءته.';
    await ask({ title: 'رُفض الملف', text: `${reason} بياناتك الحالية لم تتغير.`, options: [{ label: 'حسنًا', value: true }], cancel: null });
    return;
  }

  const { data } = parsed;
  const plan = planMerge(app.state, data);
  let mode = 'merge';
  let policy = 'mine';
  const radio = (group, value, current, set, title, hint) => h('label.option', { class: current === value && 'on' },
    h('input', { type: 'radio', name: group, checked: current === value, onChange: () => { set(value); d.refresh(); } }), h('span', h('strong', title), h('small', hint)));
  const d = openDialog({
    title: 'استعادة نسخة احتياطية', className: 'import',
    render: () => [
      facts([
        ['تاريخ التصدير', parsed.exportedAt ? momentText(parsed.exportedAt) : 'غير معروف'],
        ['المهام', digits(data.tasks.length)],
        ['منها في الأرشيف أو السلة', digits(data.tasks.filter((x) => x.archivedAt || x.deletedAt).length)],
        ['أحداث السجل', digits(data.events.length)],
        ['الصور', digits(data.images.length)],
        ['القوالب والتكرارات', digits(data.templates.length + data.series.length)],
      ]),
      h('fieldset.options', h('legend', 'طريقة الاستعادة'),
        radio('mode', 'merge', mode, (v) => { mode = v; }, 'دمج مع بياناتي الحالية', `${count(plan.added, 'task')} جديدة، ${digits(plan.same)} مطابقة، ${digits(plan.conflicts.length)} مختلفة`),
        radio('mode', 'replace', mode, (v) => { mode = v; }, 'استبدال كل بياناتي الحالية', `تُحذف ${count(app.state.tasks.size, 'task')} موجودة الآن وتحل محلها بيانات الملف`)),
      mode === 'merge' && plan.conflicts.length > 0 && h('fieldset.options', h('legend', `مهام مختلفة بين الملف والجهاز (${digits(plan.conflicts.length)})`),
        radio('policy', 'mine', policy, (v) => { policy = v; }, 'إبقاء نسختي الحالية', 'لا يتغير أي شيء موجود'),
        radio('policy', 'both', policy, (v) => { policy = v; }, 'الاحتفاظ بالنسختين', 'تُضاف نسخة الملف كمهمة منفصلة'),
        radio('policy', 'theirs', policy, (v) => { policy = v; }, 'استخدام نسخة الملف', 'تحل محل النسخة الحالية لهذه المهام'),
        h('ul.conflicts', plan.conflicts.slice(0, 8).map((c) => h('li', { 'data-key': c.id }, h('span', { dir: 'auto' }, c.mine.title), c.mine.title !== c.theirs.title && h('small', { dir: 'auto' }, `في الملف: ${c.theirs.title}`)))),
        plan.conflicts.length > 8 && h('small', `و${digits(plan.conflicts.length - 8)} غيرها`)),
    ],
    footer: () => [
      h(`button.btn${mode === 'replace' ? '.danger' : '.primary'}`, { type: 'button', onClick: () => d.close(true) }, mode === 'replace' ? 'استبدال البيانات' : 'دمج'),
      h('button.btn', { type: 'button', onClick: () => d.close() }, 'إلغاء'),
    ],
  });
  if (!(await d.closed)) return;

  if (mode === 'replace') {
    if (app.state.tasks.size) {
      const choice = await ask({
        title: 'استبدال كل البيانات', text: `ستُستبدل ${count(app.state.tasks.size, 'task')} على هذا الجهاز ولا يمكن التراجع. ننصح بتنزيل نسخة من بياناتك الحالية أولًا.`,
        options: [{ label: 'تنزيل نسخة ثم الاستبدال', value: 'export' }, { label: 'استبدال دون نسخة', value: 'go', danger: true }],
      });
      if (!choice) return;
      if (choice === 'export') await exportBackup();
    }
    try {
      await app.store.replaceAll(data);
      app.images.clear();
      app.render();
      toast(`استُعيدت ${count(data.tasks.length, 'task')}`);
    } catch { toast('تعذّر الحفظ على هذا الجهاز. بياناتك الحالية لم تتغير', { kind: 'error', ms: 10000 }); }
    return;
  }

  const dump = await app.store.dump();
  const known = { images: new Set(dump.images.map((x) => x.id)), events: new Set(dump.events.map((x) => x.id)) };
  await app.run((t) => mergeBackup(t, data, policy, known), {
    onSuccess: ({ value: c, op }) => {
      const parts = [`أُضيفت ${count(c.added, 'task')}`, c.replaced && `حُدّثت ${count(c.replaced, 'task')}`, c.copies && `أُضيفت نسخة من ${count(c.copies, 'task')}`, c.kept && `بقيت ${count(c.kept, 'task')} كما هي`].filter(Boolean);
      if (op) saved(`اكتمل الدمج: ${parts.join('، ')}`, op); else toast('الملف مطابق لبياناتك. لا يوجد ما يُضاف');
    },
  });
}

/* ---------- القائمة السابقة ---------- */

export const downloadLegacy = (raw = readLegacy()) => downloadText('mahami-old-list.json', raw ?? '');

export function legacyDialog(raw) {
  const { ok, items, skipped } = pendingLegacy(app.state, raw);
  if (!ok) {
    const d = openDialog({
      title: 'تعذّرت قراءة القائمة السابقة', className: 'ask',
      render: () => h('p.dlg-text', 'وجدنا بيانات من النسخة السابقة لكنها غير مقروءة. لم نغيّرها ولم نحذفها. نزّل محتواها الأصلي للاحتفاظ به أو لإصلاحه ثم استيراده من الإعدادات.'),
      footer: () => [
        h('button.btn.primary', { type: 'button', onClick: () => downloadLegacy(raw) }, icon('download'), 'تنزيل المحتوى الأصلي'),
        h('button.btn', { type: 'button', onClick: () => { d.close(); app.run((t) => deferLegacy(t)); } }, 'المتابعة دون استيراد'),
      ],
    });
    return d.closed;
  }
  if (!items.length) { toast('كل مهام القائمة السابقة مستوردة من قبل'); return Promise.resolve(); }
  const done = items.filter((x) => x.done).length;
  let date = toKey();
  let busy = false;
  const d = openDialog({
    title: 'استيراد قائمتك السابقة', className: 'import',
    render: () => [
      h('p.dlg-text', 'وجدنا مهامك من النسخة السابقة على هذا الجهاز. راجعها قبل نقلها إلى مهامي.'),
      facts([['المهام المفتوحة', digits(items.length - done)], ['المهام المنجزة', digits(done)], ...(skipped ? [['سجلات فارغة لن تُستورد', digits(skipped)]] : [])]),
      h('button.field-btn', { type: 'button', 'data-key': 'date', onClick: async () => { const k = await pickDate({ title: 'إلى أي يوم تُضاف؟', value: date }); if (k) { date = k; d.refresh(); } } },
        icon('calendar'), h('span', 'تُضاف إلى'), h('strong', longDate(date))),
      h('ul.preview', items.slice(0, 6).map((x) => h('li', { class: x.done && 'done' }, h('span.dot', { 'data-color': x.done ? 'mint' : 'purple' }), h('span', { dir: 'auto' }, x.text)))),
      items.length > 6 && h('small', `و${digits(items.length - 6)} غيرها`),
      h('p.note', 'المفتوحة تذهب إلى «للإنجاز» والمنجزة إلى «منجزة» بالترتيب نفسه. تاريخ الإنجاز القديم غير معروف، لذلك لا يُحسب ضمن إنجاز اليوم. تبقى القائمة الأصلية محفوظة كما هي.'),
    ],
    footer: () => [
      h('button.btn.primary', { type: 'button', autofocus: true, onClick: async () => {
        if (busy) return;
        busy = true;
        await app.run((t) => {
          const fresh = importLegacy(t, raw, items, date);
          const intact = fresh.every((x) => t.get('tasks', x.id)?.title === x.text);
          if (!intact) throw new UserError('لم تكتمل المطابقة، فأُلغي الاستيراد. قائمتك السابقة كما هي');
          return fresh;
        }, {
          onSuccess: async ({ value, op }) => {
            // تحقّق من القرص بعد الكتابة: العدد والمعرّف والنص وحالة الإنجاز
            const disk = new Map((await app.store.dump()).tasks.map((x) => [x.id, x]));
            const safe = verifyLegacy(app.state, value) && value.every((x) => disk.get(x.id)?.title === x.text);
            if (!safe) { await app.store.undo(op); toast('لم تكتمل المطابقة، فأُلغي الاستيراد. قائمتك السابقة كما هي', { kind: 'error', ms: 10000 }); return; }
            d.close(true);
            notice('legacy', null);
            app.ui.view = 'board';
            app.selectDate(date);
            toast(`استُوردت ${count(value.length, 'task')} إلى ${longDate(date)}`);
          },
        });
        busy = false;
      } }, `استيراد ${count(items.length, 'task')}`),
      h('button.btn', { type: 'button', onClick: () => d.close() }, 'لاحقًا'),
      h('button.btn.push', { type: 'button', onClick: () => downloadLegacy(raw) }, icon('download'), 'تنزيل الأصل'),
    ],
  });
  return d.closed.then(async (imported) => {
    if (imported) return;
    await app.run((t) => deferLegacy(t));
    remindLegacy(raw);
  });
}

const remindLegacy = (raw) => notice('legacy', { text: 'قائمتك السابقة محفوظة ولم تُستورد بعد', action: 'استيراد', run: () => legacyDialog(raw) });

/** يُستدعى عند الإقلاع. العلامة تمنع تكرار الاستيراد عند إعادة الفتح أو فتح نافذتين. */
export async function checkLegacy(raw) {
  if (!raw) return;
  const marker = app.state.meta.get('legacy');
  const { ok, items } = pendingLegacy(app.state, raw);
  if (ok && !items.length) return;
  if (!marker) { await legacyDialog(raw); return; }
  if (marker.status === 'deferred') remindLegacy(raw);
  else if (raw !== marker.raw) {
    notice('legacy', { text: `في القائمة السابقة ${count(items.length, 'task')} لم تُستورد`, action: 'مراجعة', run: () => legacyDialog(raw) });
  }
}

export async function confirmPersist() {
  if (!navigator.storage?.persist) { toast('هذا المتصفح لا يدعم تثبيت التخزين', { kind: 'error' }); return false; }
  const ok = await navigator.storage.persist();
  toast(ok ? 'ثُبّت التخزين: لن يحذف المتصفح بياناتك تلقائيًا' : 'لم يوافق المتصفح على تثبيت التخزين. احتفظ بنسخة احتياطية', { kind: ok ? 'info' : 'error' });
  return ok;
}
