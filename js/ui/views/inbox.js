// الوارد: أفكار بلا تاريخ. لا تدخل في تقدّم أي يوم.
import { byRank } from '../../core/rank.js';
import { isLive } from '../../core/schema.js';
import { tr, tx } from '../../core/i18n.js';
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
    h('div.page-head', h('h1', { tabindex: -1, 'data-focus': 'home' }, tr('nav.inbox')), h('span.day-progress', count(items.length, 'item'))),
    h('form.search-box.capture', { onSubmit: submit },
      icon('plus'), h('input', { type: 'text', maxlength: 200, placeholder: tr('inbox.hint'), 'aria-label': tr('inbox.new'), 'data-focus': 'capture', dir: 'auto', autocomplete: 'off', enterkeyhint: 'done' }),
      h('button.btn.primary', { type: 'submit' }, tr('common.add'))),
    !items.length
      ? h('div.empty', h('strong', tr('inbox.empty')), h('p', tr('inbox.emptyHint')))
      : h('div.results', items.map((x) => h('article.card', { 'data-key': `card-${x.id}`, 'data-id': x.id },
        cover(x),
        h('div.card-main',
          h('div.card-body',
            h('button.card-title', { type: 'button', dir: 'auto', 'data-focus': `card-${x.id}`, onClick: () => openDetails(x.id) }, x.title),
            x.labels.length > 0 && h('div.tags', tags(x)), progress(x)),
          h('div.card-side',
            h('button.btn.small', { type: 'button', 'aria-label': tr('move.scheduleItem', { title: x.title }), onClick: () => cmd.schedule(x.id) }, icon('calendar'), tr('move.schedule')),
            iconButton('more', tr('card.options', { title: x.title }), { 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, [
              { label: tx('card.open'), icon: 'note', run: () => openDetails(x.id) },
              { label: tx('card.rename'), icon: 'edit', run: () => cmd.rename(x.id) },
              { label: tx('card.template'), icon: 'template', run: () => cmd.makeTemplate(x.id) },
              { label: tx('card.trash'), icon: 'trash', danger: true, run: () => cmd.trash([x.id]) },
            ], { title: x.title }) })))))));
}
