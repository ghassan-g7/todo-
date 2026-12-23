// بطاقة واحدة لكل الشاشات: اللوحة والقائمة والبحث.
import { count, digits, longDate, shortDate, timeText } from '../../core/text.js';
import { isDone, isOverdue, steps } from '../../core/query.js';
import { dueMoment, toKey } from '../../core/dates.js';
import { PRIORITIES } from '../exports.js';
import { app } from '../ctx.js';
import { h, icon } from '../dom.js';
import { openMenu } from '../overlay.js';
import * as cmd from '../commands.js';
import { openDetails } from '../details.js';

export const dueText = (due) => {
  const day = due.date === toKey() ? 'اليوم' : shortDate(due.date);
  return due.time ? `${day}، ${timeText(due.time)}` : day;
};

export const tags = (task) => task.labels.map((id) => app.state.labels.get(id)).filter(Boolean)
  .map((l) => h('span.tag', { 'data-color': l.color }, l.name));

export function cover(task) {
  if (!task.cover) return null;
  if (task.cover.type === 'color') return h('div.cover', { 'data-color': task.cover.color });
  const url = app.images.url(task.cover.imageId);
  return h('div.cover.image', url && h('img', { src: url, alt: '', draggable: 'false' }));
}

export function progress(task) {
  const [done, total] = steps(task);
  if (!total) return null;
  return [
    h('span.meta.steps', { 'aria-label': `اكتمل ${digits(done)} من ${count(total, 'item')}` }, icon('steps'),
      h('span', { 'aria-hidden': 'true' }, h('bdi', digits(done)), '/', h('bdi', digits(total)))),
    h('span.bar', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(done / total) * 100}%` } })),
  ];
}

export function checkButton(task, done) {
  return h('button.check', {
    type: 'button', 'aria-pressed': String(done), 'data-focus': `check-${task.id}`,
    'aria-label': done ? `إلغاء إنجاز ${task.title}` : `إنجاز ${task.title}`,
    onClick: () => cmd.toggle(task.id),
  }, h('span.ring', icon('check')));
}

export function menuFor(id, anchor, point = null) {
  return openMenu(anchor, cmd.cardActions(id, { anchor: () => document.querySelector(`[data-focus="grip-${CSS.escape(id)}"]`) ?? anchor, edit: () => openDetails(id) }),
    { title: cmd.task(id).title, point });
}

/** where: نص يوضّح اليوم والعمود في نتائج البحث. */
export function card(task, { draggable = true, where = null, select = null } = {}) {
  const { state } = app;
  const done = isDone(state, task);
  const late = isOverdue(state, task);
  const project = state.projects.get(task.projectId);
  const pinned = state.days.get(task.date)?.pins.includes(task.id);
  const column = state.columns.get(task.columnId);
  return h('article.card', {
    class: [done && 'done', late && 'late', task.cover && 'covered'],
    'data-card': draggable && !select, 'data-id': task.id, 'data-key': `card-${task.id}`,
    'data-role': column?.role, 'data-color': column?.color,
    onContextmenu: select || !draggable ? null : (e) => {
      if (e.target.closest('a')) return;
      e.preventDefault();
      menuFor(task.id, e.currentTarget, e.pointerType === 'mouse' || e.clientX ? { x: e.clientX, y: e.clientY } : null);
    },
  },
  cover(task),
  h('div.card-main',
    select
      ? h('label.check', { 'aria-label': `تحديد ${task.title}` }, h('input', { type: 'checkbox', checked: select.has(task.id), onChange: () => { if (!select.delete(task.id)) select.add(task.id); app.render(); } }))
      : task.date && checkButton(task, done),
    h('div.card-body',
      h('button.card-title', { type: 'button', 'data-focus': `card-${task.id}`, dir: 'auto', onClick: () => openDetails(task.id) }, task.title),
      (task.labels.length > 0 || project) && h('div.tags', tags(task), project && h('span.tag.project', { 'data-color': project.color }, project.name)),
      where && h('span.meta.where', icon('calendar'), where),
      task.estimate && h('span.meta', icon('clock'), count(task.estimate, 'minute')),
      task.due && h('span.meta.due', { title: `الموعد النهائي: ${longDate(task.due.date)}` }, icon(late ? 'alert' : 'bell'),
        late ? `متأخرة · ${dueText(task.due)}` : dueText(task.due)),
      progress(task),
      (task.priority || task.seriesId || pinned || task.links.length > 0) && h('div.marks',
        task.priority && h('span.prio', { 'data-priority': task.priority }, icon('flag'), PRIORITIES[task.priority].name),
        pinned && h('span.mark', { title: 'مثبّتة' }, icon('pin'), h('span.sr', 'مثبّتة')),
        task.seriesId && h('span.mark', { title: 'متكررة' }, icon('repeat'), h('span.sr', 'متكررة')),
        task.links.map((l) => h('a.mark.link', { href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.url }, icon('link'), h('bdi', l.label || new URL(l.url).hostname))))),
    !select && draggable && h('button.grip', {
      type: 'button', 'data-grip': true, 'data-focus': `grip-${task.id}`, 'aria-haspopup': 'menu',
      'aria-label': `نقل وخيارات: ${task.title}`, title: 'اسحب للنقل، أو اضغط للخيارات',
      onClick: (e) => menuFor(task.id, e.currentTarget),
    }, icon('grip'))));
}

export const dueSoon = (task) => (task.due ? dueMoment(task.due) : null);
