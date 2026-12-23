// التصدير والاستعادة والقائمة السابقة: كل كتابة تسبقها معاينة.
import { toKey } from '../core/dates.js';
import { tr, tx } from '../core/i18n.js';
import { count, listText, longDate, momentText, num } from '../core/text.js';
import { Mutation, State } from '../core/state.js';
import { columnName, MEMORY_STORES, STORES, UserError } from '../core/schema.js';
import { BackupError, buildBackup, keepLanguage, MAX_BACKUP_MB, mergeBackup, parseBackup, planMerge } from '../data/backup.js';
import { doneColumn, todoColumn } from '../app/tasks.js';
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
  toast(tx(partial ? 'backup.partial' : 'backup.saved'));
}

const tasksOf = (n) => () => count(n, 'task');
const facts = (rows) => h('dl.facts', rows.map(([name, value]) => [h('dt', name), h('dd', value)]));

export async function importFile(file) {
  if (file.size > MAX_BACKUP_MB * 1024 * 1024) { toast(tx('backup.tooBig', { size: () => num(MAX_BACKUP_MB) }), { kind: 'error' }); return; }
  let text;
  try { text = await file.text(); } catch { toast(tx('backup.unreadable'), { kind: 'error' }); return; }

  const old = parseLegacy(text);
  if (old.ok && text.trim().startsWith('[')) { // ملف من النسخة السابقة
    if (!old.items.length) { toast(tx('backup.noTasks'), { kind: 'error' }); return; }
    legacyDialog(text);
    return;
  }

  let parsed;
  try { parsed = parseBackup(text); } catch (error) {
    const reason = () => (error instanceof BackupError ? error.message : tr('backup.badFile'));
    await ask({ title: tx('backup.rejected'), text: tx('backup.rejectedText', { reason }), options: [{ label: tx('common.ok'), value: true }], cancel: null });
    return;
  }

  const { data } = parsed;
  const plan = planMerge(app.state, data);
  let mode = 'merge';
  let policy = 'mine';
  const radio = (group, value, current, set, title, hint) => h('label.option', { class: current === value && 'on' },
    h('input', { type: 'radio', name: group, checked: current === value, onChange: () => { set(value); d.refresh(); } }), h('span', h('strong', title), h('small', hint)));
  const d = openDialog({
    title: tx('backup.title'), className: 'import',
    render: () => [
      facts([
        [tr('backup.exportedAt'), parsed.exportedAt ? momentText(parsed.exportedAt) : tr('common.unknown')],
        [tr('backup.tasks'), num(data.tasks.length)],
        [tr('backup.stored'), num(data.tasks.filter((x) => x.archivedAt || x.deletedAt).length)],
        [tr('backup.events'), num(data.events.length)],
        [tr('backup.images'), num(data.images.length)],
        [tr('backup.templates'), num(data.templates.length + data.series.length)],
      ]),
      h('fieldset.options', h('legend', tr('backup.mode')),
        radio('mode', 'merge', mode, (v) => { mode = v; }, tr('backup.merge'), tr('backup.mergeHint', { tasks: count(plan.added, 'task'), same: num(plan.same), different: num(plan.conflicts.length) })),
        radio('mode', 'replace', mode, (v) => { mode = v; }, tr('backup.replace'), tr('backup.replaceHint', { tasks: count(app.state.tasks.size, 'task') }))),
      mode === 'merge' && plan.conflicts.length > 0 && h('fieldset.options', h('legend', tr('backup.conflicts', { n: num(plan.conflicts.length) })),
        radio('policy', 'mine', policy, (v) => { policy = v; }, tr('backup.mine'), tr('backup.mineHint')),
        radio('policy', 'both', policy, (v) => { policy = v; }, tr('backup.both'), tr('backup.bothHint')),
        radio('policy', 'theirs', policy, (v) => { policy = v; }, tr('backup.theirs'), tr('backup.theirsHint')),
        h('ul.conflicts', plan.conflicts.slice(0, 8).map((c) => h('li', { 'data-key': c.id }, h('span', { dir: 'auto' }, c.mine.title), c.mine.title !== c.theirs.title && h('small', tr('backup.inFile', { title: c.theirs.title }))))),
        plan.conflicts.length > 8 && h('small', tr('common.others', { n: num(plan.conflicts.length - 8) }))),
    ],
    footer: () => [
      h(`button.btn${mode === 'replace' ? '.danger' : '.primary'}`, { type: 'button', onClick: () => d.close(true) }, tr(mode === 'replace' ? 'backup.replaceGo' : 'backup.mergeGo')),
      h('button.btn', { type: 'button', onClick: () => d.close() }, tr('common.cancel')),
    ],
  });
  if (!(await d.closed)) return;

  if (mode === 'replace') {
    if (app.state.tasks.size) {
      const choice = await ask({
        title: tx('backup.replaceTitle'), text: tx('backup.replaceText', { tasks: tasksOf(app.state.tasks.size) }),
        options: [{ label: tx('backup.replaceSafe'), value: 'export' }, { label: tx('backup.replaceNow'), value: 'go', danger: true }],
      });
      if (!choice) return;
      if (choice === 'export') await exportBackup();
    }
    try {
      await app.store.replaceAll(keepLanguage(data, app.prefs.language));
      app.images.clear();
      app.render();
      toast(tx('backup.restored', { tasks: tasksOf(data.tasks.length) }));
    } catch { toast(tx('backup.restoreFailed'), { kind: 'error', ms: 10000 }); }
    return;
  }

  const dump = await app.store.dump();
  const known = { images: new Set(dump.images.map((x) => x.id)), events: new Set(dump.events.map((x) => x.id)) };
  await app.run((t) => mergeBackup(t, data, policy, known), {
    onSuccess: ({ value: c, op }) => {
      const line = (key, n) => n > 0 && tr(`backup.merged${key}`, { tasks: count(n, 'task') });
      const changes = () => listText([line('Added', c.added), line('Updated', c.replaced), line('Copies', c.copies), line('Kept', c.kept)]) || tr('backup.mergedAdded', { tasks: count(0, 'task') });
      if (op) saved(tx('backup.merged', { parts: changes }), op); else toast(c.kept ? tx('backup.merged', { parts: changes }) : tx('backup.identical'));
    },
  });
}

/* ---------- القائمة السابقة ---------- */

export const downloadLegacy = (raw = readLegacy()) => downloadText('mahami-old-list.json', raw ?? '');

export function legacyDialog(raw) {
  const { ok, items, skipped } = pendingLegacy(app.state, raw);
  if (!ok) {
    const d = openDialog({
      title: tx('legacy.badTitle'), className: 'ask',
      render: () => h('p.dlg-text', tr('legacy.badText')),
      footer: () => [
        h('button.btn.primary', { type: 'button', onClick: () => downloadLegacy(raw) }, icon('download'), tr('legacy.badDownload')),
        h('button.btn', { type: 'button', onClick: () => { d.close(); app.run((t) => deferLegacy(t)); } }, tr('legacy.badSkip')),
      ],
    });
    return d.closed;
  }
  if (!items.length) { toast(tx('legacy.known')); return Promise.resolve(); }
  const done = items.filter((x) => x.done).length;
  const now = new Mutation(app.state); // قراءة فقط: الأعمدة التي سيختارها الاستيراد
  let date = toKey();
  let busy = false;
  const d = openDialog({
    title: tx('legacy.title'), className: 'import',
    render: () => [
      h('p.dlg-text', tr('legacy.text')),
      facts([[tr('legacy.open'), num(items.length - done)], [tr('legacy.done'), num(done)], ...(skipped ? [[tr('legacy.skipped'), num(skipped)]] : [])]),
      h('button.field-btn', { type: 'button', 'data-key': 'date', onClick: async () => { const k = await pickDate({ title: tx('legacy.pickDay'), value: date }); if (k) { date = k; d.refresh(); } } },
        icon('calendar'), h('span', tr('legacy.to')), h('strong', longDate(date))),
      h('ul.preview', items.slice(0, 6).map((x) => h('li', { class: x.done && 'done' }, h('span.dot', { 'data-color': x.done ? 'mint' : 'purple' }), h('span', { dir: 'auto' }, x.text)))),
      items.length > 6 && h('small', tr('common.others', { n: num(items.length - 6) })),
      h('p.note', tr('legacy.note', { open: columnName(todoColumn(now)), done: columnName(doneColumn(now)) })),
    ],
    footer: () => [
      h('button.btn.primary', { type: 'button', autofocus: true, onClick: async () => {
        if (busy) return;
        busy = true;
        await app.run((t) => {
          const fresh = importLegacy(t, raw, items, date);
          const intact = fresh.every((x) => t.get('tasks', x.id)?.title === x.text);
          if (!intact) throw new UserError('legacy.mismatch');
          return fresh;
        }, {
          onSuccess: async ({ value, op }) => {
            // تحقّق من القرص بعد الكتابة: العدد والمعرّف والنص وحالة الإنجاز
            const disk = new Map((await app.store.dump()).tasks.map((x) => [x.id, x]));
            const safe = verifyLegacy(app.state, value) && value.every((x) => disk.get(x.id)?.title === x.text);
            if (!safe) { await app.store.undo(op); toast(tx('legacy.mismatch'), { kind: 'error', ms: 10000 }); return; }
            d.close(true);
            notice('legacy', null);
            app.openDay(date);
            toast(tx('legacy.imported', { tasks: tasksOf(value.length), date: () => longDate(date) }));
          },
        });
        busy = false;
      } }, tr('legacy.go', { tasks: count(items.length, 'task') })),
      h('button.btn', { type: 'button', onClick: () => d.close() }, tr('legacy.later')),
      h('button.btn.push', { type: 'button', onClick: () => downloadLegacy(raw) }, icon('download'), tr('legacy.download')),
    ],
  });
  return d.closed.then(async (imported) => {
    if (imported) return;
    await app.run((t) => deferLegacy(t));
    remindLegacy(raw);
  });
}

const remindLegacy = (raw) => notice('legacy', { text: tx('legacy.pending'), action: tx('legacy.pendingGo'), run: () => legacyDialog(raw) });

/** يُستدعى عند الإقلاع. العلامة تمنع تكرار الاستيراد عند إعادة الفتح أو فتح نافذتين. */
export async function checkLegacy(raw) {
  if (!raw) return;
  const marker = app.state.meta.get('legacy');
  const { ok, items } = pendingLegacy(app.state, raw);
  if (ok && !items.length) return;
  if (!marker) { await legacyDialog(raw); return; }
  if (marker.status === 'deferred') remindLegacy(raw);
  else if (raw !== marker.raw) {
    notice('legacy', { text: tx('legacy.fresh', { tasks: tasksOf(items.length) }), action: tx('legacy.freshGo'), run: () => legacyDialog(raw) });
  }
}

export async function confirmPersist() {
  if (!navigator.storage?.persist) { toast(tx('persist.unsupported'), { kind: 'error' }); return false; }
  const ok = await navigator.storage.persist();
  toast(tx(ok ? 'persist.ok' : 'persist.refused'), { kind: ok ? 'info' : 'error' });
  return ok;
}
