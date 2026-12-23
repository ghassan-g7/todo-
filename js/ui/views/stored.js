// الأرشيف وسلة المحذوفات.
import { fold, count, digits, longDate, momentText } from '../../core/text.js';
import { matcher, NO_FILTERS } from '../../core/query.js';
import { purgeTasks } from '../../app/tasks.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { announce, confirm } from '../overlay.js';
import * as cmd from '../commands.js';
import { tags } from './card.js';

const PAGE = 100;
const origin = (x) => (x.date ? `${longDate(x.date)} · ${app.state.columns.get(x.columnId)?.name ?? 'عمود محذوف'}` : 'الوارد');
const more = (key, total, limit) => total > limit && h('button.btn.more', { type: 'button', onClick: () => { app.ui.limits[key] = limit + PAGE; app.render(); } }, `عرض المزيد (${digits(total - limit)})`);

export function archiveView() {
  const { ui, state } = app;
  const all = [...state.tasks.values()].filter((x) => x.archivedAt && !x.deletedAt).sort((a, b) => (a.archivedAt < b.archivedAt ? 1 : -1));
  const keep = matcher(state, { ...NO_FILTERS, text: ui.archiveText });
  const items = fold(ui.archiveText) ? all.filter(keep) : all;
  const limit = ui.limits.archive ?? PAGE;
  return h('div.view.page', { 'data-key': 'archive', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, 'الأرشيف'), h('span.day-progress', count(all.length, 'task'))),
    all.length > 0 && h('div.search-box', icon('search'), h('input', { type: 'search', value: ui.archiveText, placeholder: 'ابحث في الأرشيف', 'aria-label': 'بحث في الأرشيف', dir: 'auto', onInput: (e) => { ui.archiveText = e.target.value; app.render(); } })),
    !all.length ? h('div.empty', h('strong', 'الأرشيف فارغ'), h('p', 'الأرشفة تخفي البطاقة من اللوحة وتُبقي سجل إنجازها.'))
      : !items.length ? h('div.empty', h('strong', 'لا توجد نتائج'), h('button.link-btn', { type: 'button', onClick: () => { ui.archiveText = ''; app.render(); } }, 'مسح البحث'))
        : h('ul.stored', items.slice(0, limit).map((x) => h('li', { 'data-key': x.id },
          h('div.stored-text', h('span.stored-title', { dir: 'auto' }, x.title), h('div.tags', tags(x)), h('small', origin(x)), h('small', `أُرشفت ${momentText(x.archivedAt)}`)),
          h('div.stored-side',
            h('button.btn.small', { type: 'button', 'aria-label': `استعادة ${x.title}`, onClick: () => cmd.restore([x.id]) }, icon('undo'), 'استعادة'),
            h('button.icon-btn', { type: 'button', 'aria-label': `نقل ${x.title} إلى السلة`, title: 'نقل إلى السلة', onClick: () => cmd.trash([x.id]) }, icon('trash')))))),
    more('archive', items.length, limit));
}

export function trashView() {
  const { ui, state } = app;
  const items = [...state.tasks.values()].filter((x) => x.deletedAt).sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
  for (const id of ui.trash) if (!state.tasks.get(id)?.deletedAt) ui.trash.delete(id);
  const picked = [...ui.trash];
  const limit = ui.limits.trash ?? PAGE;
  const every = items.length > 0 && picked.length === items.length;
  const purge = async () => {
    const n = count(picked.length, 'task');
    if (!(await confirm('حذف نهائي', `سيُحذف نهائيًا: ${n} مع سجلها وصورها. لا يمكن التراجع عن هذا الإجراء.`, `حذف ${n} نهائيًا`, true))) return;
    await app.run((t) => purgeTasks(t, picked), { onSuccess: () => { ui.trash.clear(); announce(`حُذف نهائيًا: ${n}`); app.render(); } });
  };
  return h('div.view.page', { 'data-key': 'trash', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, 'سلة المحذوفات'), h('span.day-progress', count(items.length, 'task'))),
    !items.length ? h('div.empty', h('strong', 'السلة فارغة'), h('p', 'تبقى المهام المحذوفة هنا حتى تحذفها نهائيًا بنفسك.')) : [
      h('div.list-bar', h('label.check-row', h('input', { type: 'checkbox', checked: every, indeterminate: picked.length > 0 && !every, onChange: () => { ui.trash = new Set(every ? [] : items.map((x) => x.id)); app.render(); } }), h('span', picked.length ? `المحدد: ${count(picked.length, 'task')}` : 'تحديد الكل')),
        h('div.list-actions',
          h('button.btn.small', { type: 'button', disabled: !picked.length, onClick: async () => { await cmd.restore(picked); app.render(); } }, icon('undo'), 'استعادة المحدد'),
          h('button.btn.small.danger', { type: 'button', disabled: !picked.length, onClick: purge }, icon('trash'), 'حذف نهائي'))),
      h('ul.stored', items.slice(0, limit).map((x) => h('li', { 'data-key': x.id },
        h('label.tick-box', h('input', { type: 'checkbox', checked: ui.trash.has(x.id), 'aria-label': `تحديد ${x.title}`, onChange: () => { if (!ui.trash.delete(x.id)) ui.trash.add(x.id); app.render(); } })),
        h('div.stored-text', h('span.stored-title', { dir: 'auto' }, x.title), h('small', origin(x)), h('small', `حُذفت ${momentText(x.deletedAt)}`)),
        h('div.stored-side', h('button.btn.small', { type: 'button', 'aria-label': `استعادة ${x.title}`, onClick: () => cmd.restore([x.id]) }, icon('undo'), 'استعادة'))))),
      more('trash', items.length, limit)]);
}
