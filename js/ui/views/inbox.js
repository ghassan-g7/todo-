// الوارد: أفكار بلا تاريخ. لا تدخل في تقدّم أي يوم.
import { byRank } from '../../core/rank.js';
import { isLive } from '../../core/schema.js';
import { count } from '../../core/text.js';
import { app } from '../ctx.js';
import { h, icon, iconButton } from '../dom.js';
import { openMenu } from '../overlay.js';
import * as cmd from '../commands.js';
import { openDetails } from '../details.js';
import { cover, progress, tags } from './card.js';

export function inboxView() {
  const { state } = app;
  const items = state.tasksOn(null).filter(isLive).sort(byRank);
  const submit = (e) => {
    e.preventDefault();
    const input = e.currentTarget.querySelector('input');
    cmd.addFrom(input, {});
  };
  return h('div.view.page', { 'data-key': 'inbox', 'data-scroll': 'y' },
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, 'الوارد'), h('span.day-progress', count(items.length, 'item'))),
    h('form.search-box.capture', { onSubmit: submit },
      icon('plus'), h('input', { type: 'text', maxlength: 200, placeholder: 'اكتب فكرة سريعة ثم اضغط Enter', 'aria-label': 'فكرة جديدة', 'data-focus': 'capture', dir: 'auto', autocomplete: 'off', enterkeyhint: 'done' }),
      h('button.btn.primary', { type: 'submit' }, 'إضافة')),
    !items.length
      ? h('div.empty', h('strong', 'الوارد فارغ'), h('p', 'اكتب هنا ما يخطر ببالك، ثم حدّد له يومًا عندما تكون مستعدًا.'))
      : h('div.results', items.map((x) => h('article.card', { 'data-key': `card-${x.id}`, 'data-id': x.id },
        cover(x),
        h('div.card-main',
          h('div.card-body',
            h('button.card-title', { type: 'button', dir: 'auto', 'data-focus': `card-${x.id}`, onClick: () => openDetails(x.id) }, x.title),
            x.labels.length > 0 && h('div.tags', tags(x)), progress(x)),
          h('div.card-side',
            h('button.btn.small', { type: 'button', 'aria-label': `جدولة ${x.title}`, onClick: () => cmd.schedule(x.id) }, icon('calendar'), 'جدولة'),
            iconButton('more', `خيارات ${x.title}`, { 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, [
              { label: 'فتح التفاصيل', icon: 'note', run: () => openDetails(x.id) },
              { label: 'تعديل العنوان', icon: 'edit', run: () => cmd.rename(x.id) },
              { label: 'حفظ كقالب', icon: 'template', run: () => cmd.makeTemplate(x.id) },
              { label: 'نقل إلى السلة', icon: 'trash', danger: true, run: () => cmd.trash([x.id]) },
            ], { title: x.title }) })))))));
}
