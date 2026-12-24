// الأرشيف وسلة المحذوفات.
import { tr, tx } from '../../core/i18n.js';
import { fold, count, longDate, momentText, num } from '../../core/text.js';
import { matcher, NO_FILTERS } from '../../core/query.js';
import { purgeTasks } from '../../app/tasks.js';
import { columnName } from '../exports.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { announce, confirm } from '../overlay.js';
import * as cmd from '../commands.js';
import { tags } from './card.js';

const PAGE = 100;
const origin = (x) => (x.date ? tr('stored.place', { date: longDate(x.date), column: columnName(app.state.columns.get(x.columnId)) || tr('stored.lostColumn') }) : columnName(app.state.columns.get(x.columnId)) || tr('nav.inbox'));
const more = (key, total, limit) => total > limit && h('button.btn.more', { type: 'button', onClick: () => { app.ui.limits[key] = limit + PAGE; app.render(); } }, tr('common.more', { n: num(total - limit) }));

export function archiveView() {
  const { ui, state } = app;
  const all = [...state.tasks.values()].filter((x) => x.archivedAt && !x.deletedAt).sort((a, b) => (a.archivedAt < b.archivedAt ? 1 : -1));
  const keep = matcher(state, { ...NO_FILTERS, text: ui.archiveText });
  const items = fold(ui.archiveText) ? all.filter(keep) : all;
  const limit = ui.limits.archive ?? PAGE;
  return h('div.view.page', { 'data-key': 'archive', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, tr('nav.archive')), h('span.day-progress', count(all.length, 'task'))),
    all.length > 0 && h('div.search-box', icon('search'), h('input', { type: 'search', value: ui.archiveText, placeholder: tr('archive.hint'), 'aria-label': tr('archive.search'), dir: 'auto', onInput: (e) => { ui.archiveText = e.target.value; app.render(); } })),
    !all.length ? h('div.empty', h('strong', tr('archive.empty')), h('p', tr('archive.emptyHint')))
      : !items.length ? h('div.empty', h('strong', tr('common.noResults')), h('button.link-btn', { type: 'button', onClick: () => { ui.archiveText = ''; app.render(); } }, tr('archive.clear')))
        : h('ul.stored', items.slice(0, limit).map((x) => h('li', { 'data-key': x.id },
          h('div.stored-text', h('span.stored-title', { dir: 'auto' }, x.title), h('div.tags', tags(x)), h('small', origin(x)), h('small', tr('archive.when', { when: momentText(x.archivedAt) }))),
          h('div.stored-side',
            h('button.btn.small', { type: 'button', 'aria-label': tr('stored.restore', { title: x.title }), onClick: () => cmd.restore([x.id]) }, icon('undo'), tr('common.restore')),
            h('button.icon-btn', { type: 'button', 'aria-label': tr('stored.trash', { title: x.title }), title: tr('card.trash'), onClick: () => cmd.trash([x.id]) }, icon('trash')))))),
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
    const tasks = () => count(picked.length, 'task');
    if (!(await confirm(tx('trash.purge'), tx('trash.purgeText', { tasks }), tx('trash.purgeGo', { tasks }), true))) return;
    await app.run((t) => purgeTasks(t, picked), { onSuccess: () => { ui.trash.clear(); announce(tr('trash.purged', { tasks })); app.render(); } });
  };
  return h('div.view.page', { 'data-key': 'trash', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, tr('nav.trash')), h('span.day-progress', count(items.length, 'task'))),
    !items.length ? h('div.empty', h('strong', tr('trash.empty')), h('p', tr('trash.emptyHint'))) : [
      h('div.list-bar', h('label.check-row', h('input', { type: 'checkbox', checked: every, indeterminate: picked.length > 0 && !every, onChange: () => { ui.trash = new Set(every ? [] : items.map((x) => x.id)); app.render(); } }), h('span', picked.length ? tr('trash.picked', { tasks: count(picked.length, 'task') }) : tr('common.selectAll'))),
        h('div.list-actions',
          h('button.btn.small', { type: 'button', disabled: !picked.length, onClick: async () => { await cmd.restore(picked); app.render(); } }, icon('undo'), tr('trash.restorePicked')),
          h('button.btn.small.danger', { type: 'button', disabled: !picked.length, onClick: purge }, icon('trash'), tr('trash.purge')))),
      h('ul.stored', items.slice(0, limit).map((x) => h('li', { 'data-key': x.id },
        h('label.tick-box', h('input', { type: 'checkbox', checked: ui.trash.has(x.id), 'aria-label': tr('common.selectItem', { title: x.title }), onChange: () => { if (!ui.trash.delete(x.id)) ui.trash.add(x.id); app.render(); } })),
        h('div.stored-text', h('span.stored-title', { dir: 'auto' }, x.title), h('small', origin(x)), h('small', tr('trash.when', { when: momentText(x.deletedAt) }))),
        h('div.stored-side', h('button.btn.small', { type: 'button', 'aria-label': tr('stored.restore', { title: x.title }), onClick: () => cmd.restore([x.id]) }, icon('undo'), tr('common.restore')))))),
      more('trash', items.length, limit)]);
}
