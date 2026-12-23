// الطبقات العائمة: الحوارات والقوائم والتنبيهات وإعلانات قارئ الشاشة.
// النصوص التي تصل إليها قد تكون دوالًا (tx)، فتُقرأ عند كل رسم وتتبع تغيير اللغة.
import { isRtl, tr, tx, val } from '../core/i18n.js';
import { h, icon, iconButton, isNarrow, mount } from './dom.js';

const stack = [];
export const hasDialog = () => stack.length > 0;
let onIdle = () => {};
export const whenIdle = (fn) => { onIdle = fn; };

const live = () => document.getElementById('live');
export function announce(text) {
  const el = live();
  el.textContent = '';
  setTimeout(() => { el.textContent = text; }, 30);
}

/** يعيد التركيز إلى العنصر نفسه، أو إلى بديله بالمفتاح إن أُعيد رسمه. */
function focusBack(el, key) {
  requestAnimationFrame(() => {
    if (stack.length && !stack.at(-1).el.contains(el)) return;
    const target = el?.isConnected ? el : key && document.querySelector(`[data-focus="${CSS.escape(key)}"]`);
    if (target && target.offsetParent !== null) target.focus({ preventScroll: true });
    else if (document.activeElement === document.body) document.querySelector('[data-focus="home"]')?.focus({ preventScroll: true });
  });
}

/**
 * حوار أصلي <dialog>: حصر التركيز و Esc من المتصفح.
 * guard() تمنع الإغلاق العرضي عند وجود مسودة.
 */
export function openDialog({ title, render, footer, className = '', guard = null, label = title, modal = true, header = true }) {
  const opener = document.activeElement;
  const openerKey = opener?.getAttribute?.('data-focus');
  let settle;
  const closed = new Promise((resolve) => { settle = resolve; });
  const api = { closed, value: undefined };

  const body = h('div.dlg-body');
  const foot = footer ? h('div.dlg-foot') : null;
  const head = header ? h('div.dlg-head') : null;
  const id = `dlg-${stack.length}-${Date.now()}`;
  const el = h(`dialog.dlg${className ? `.${className}` : ''}`, header ? { 'aria-labelledby': id } : { 'aria-label': val(label) }, head, body, foot);

  api.el = el;
  const finish = () => {
    const at = stack.indexOf(api);
    if (at < 0) return;
    stack.splice(at, 1);
    moveTo(layer(), live());
    if (el.contains(host())) layer().append(host());
    el.remove();
    focusBack(opener, openerKey);
    settle(api.value);
    if (!stack.length) onIdle();
  };
  api.close = (value) => {
    if (!el.open) return;
    api.value = value;
    el.close();
    finish(); // حدث close يتأخر إلى الإطار التالي، ولا إطارات لنافذة في الخلفية، والحفظ لا ينتظر
  };
  api.dismiss = async () => {
    if (guard && !(await guard())) return;
    api.close(undefined);
  };

  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.dismiss(); }
  });
  el.addEventListener('cancel', (e) => { if (e.target === el) { e.preventDefault(); api.dismiss(); } });
  let downOnBackdrop = false;
  el.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === el; });
  el.addEventListener('click', (e) => { if (e.target === el && downOnBackdrop) api.dismiss(); });
  el.addEventListener('close', (e) => { if (e.target === el) finish(); });

  document.body.append(el);
  stack.push(api);
  const drawHead = head ? mount(head, () => [h('h2.dlg-title', { id }, val(title)), iconButton('close', tr('common.close'), { onClick: () => api.dismiss() })])
    : () => el.setAttribute('aria-label', val(label));
  const drawBody = mount(body, () => render(api));
  const drawFoot = foot ? mount(foot, () => footer(api)) : () => {};
  api.refresh = () => { drawHead(); drawBody(); drawFoot(); };
  if (modal) el.showModal(); else el.show();
  moveTo(layer(), live());
  el.querySelector('[autofocus]')?.focus();
  return api;
}

/** سؤال بخيارات. يعيد قيمة الخيار أو undefined عند الإلغاء. */
export function ask({ title, text, options, cancel = tx('common.cancel'), details = null }) {
  return openDialog({
    title, className: 'ask',
    render: () => [text && h('p.dlg-text', val(text)), details],
    footer: (d) => [
      ...options.map((o, i) => h(`button.btn${o.danger ? '.danger' : o.primary ?? i === 0 ? '.primary' : ''}`, {
        type: 'button', autofocus: i === 0 && !o.danger, onClick: () => d.close(o.value),
      }, h('bdi', val(o.label)))),
      cancel && h('button.btn', { type: 'button', autofocus: options[0]?.danger, onClick: () => d.close(undefined) }, val(cancel)),
    ],
  }).closed;
}

export const confirm = (title, text, label, danger = false) =>
  ask({ title, text, options: [{ label, value: true, danger }] }).then(Boolean);

/** حقل نص واحد. */
export function promptText({ title, label, value = '', action = tx('common.save'), max = 40 }) {
  let text = value;
  const submit = (d) => { if (text.trim()) d.close(text.trim()); };
  return openDialog({
    title, className: 'ask',
    render: (d) => h('form', { onSubmit: (e) => { e.preventDefault(); submit(d); } },
      h('label.field', h('span', val(label)),
        h('input', { type: 'text', value: text, dir: 'auto', maxlength: max, autofocus: true, autocomplete: 'off', onInput: (e) => { text = e.target.value; } }))),
    footer: (d) => [
      h('button.btn.primary', { type: 'button', onClick: () => submit(d) }, val(action)),
      h('button.btn', { type: 'button', onClick: () => d.close() }, tr('common.cancel')),
    ],
  }).closed;
}

/**
 * قائمة أوامر. items دالة أو مصفوفة من { label, icon, run, danger, disabled, checked, hint } أو 'sep' أو { heading }.
 * point: موضع الفأرة عند النقر بالزر الأيمن.
 */
export async function openMenu(anchor, items, { title = tx('common.options'), point = null } = {}) {
  const rect = anchor?.getBoundingClientRect();
  const d = openDialog({
    title, header: false, label: title, className: 'menu',
    render: (api) => h('div.menu-list', { role: 'menu', 'aria-label': val(title), onKeydown: arrows },
      isNarrow() && h('div.menu-title', h('bdi', val(title))),
      val(items).filter(Boolean).map((item) => {
        if (item === 'sep') return h('div.menu-sep', { role: 'separator' });
        if (item.heading) return h('div.menu-heading', { role: 'presentation' }, val(item.heading));
        const kind = item.checked === undefined ? 'menuitem' : 'menuitemradio';
        return h(`button.menu-item${item.danger ? '.danger' : ''}`, {
          type: 'button', role: kind, disabled: item.disabled,
          'aria-checked': item.checked === undefined ? null : String(item.checked),
          onClick: () => api.close(item),
        }, item.dot ? h('span.dot', { 'data-color': item.dot }) : icon(item.icon ?? 'check', item.icon || item.checked ? '' : 'blank'),
        h('span.menu-label', h('bdi', val(item.label))), item.hint && h('span.menu-hint', val(item.hint)));
      })),
  });
  function arrows(e) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const all = [...d.el.querySelectorAll('.menu-item:not(:disabled)')];
    const i = all.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1
      : (i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
    all[next]?.focus();
  }
  if (!isNarrow()) {
    const box = d.el.getBoundingClientRect();
    const x = isRtl() ? (point ? point.x - box.width : rect.left) : (point ? point.x : rect.right - box.width);
    const y = point ? point.y : rect.bottom + 6;
    const left = Math.max(8, Math.min(x, innerWidth - box.width - 8));
    const top = y + box.height > innerHeight - 8 ? Math.max(8, (point ? point.y : rect.top - 6) - box.height) : y;
    d.el.style.setProperty('left', `${left}px`);
    d.el.style.setProperty('top', `${top}px`);
  }
  d.el.querySelector('.menu-item:not(:disabled)')?.focus({ preventScroll: true });
  const chosen = await d.closed;
  if (chosen?.run) await chosen.run();
}

/* ---------- التنبيهات ---------- */

const host = () => document.getElementById('toasts');
/**
 * الحوار النمطي يعطّل ما خارجه، فالإعلانات والتنبيهات الجديدة تنتقل إلى داخله لتُقرأ وتُنقر.
 * ما ظهر قبل فتح الحوار يبقى خلفه فلا يغطي أزراره، والقوائم عابرة فلا تستضيف تنبيهًا.
 */
const layer = () => stack.filter((d) => !d.el.matches('.menu')).at(-1)?.el ?? document.body;
const moveTo = (parent, el) => { if (el.parentNode !== parent) parent.append(el); };

/** key: تنبيه من النوع نفسه يحل محل سابقه بدل أن يتراكم. */
export function toast(text, { actions = [], kind = 'info', key = null, onDismiss = null, ms = actions.length ? 8000 : 3500 } = {}) {
  let timer;
  let left = ms;
  let since;
  const close = () => { clearTimeout(timer); el.remove(); };
  const start = () => { since = Date.now(); timer = setTimeout(close, left); };
  const hold = () => { clearTimeout(timer); left = Math.max(1500, left - (Date.now() - since)); };
  const el = h(`div.toast.${kind}`, {
    role: kind === 'error' ? 'alert' : null, 'data-toast': key, onPointerenter: hold, onPointerleave: start, onFocusin: hold, onFocusout: start,
  });
  el.__draw = mount(el, () => [
    h('span.toast-text', val(text)),
    actions.map((a) => h('button.toast-btn', { type: 'button', onClick: () => { close(); a.run(); } }, val(a.label))),
    h('button.toast-x', { type: 'button', 'aria-label': tr('common.closeToast'), onClick: () => { close(); onDismiss?.(); } }, icon('close')),
  ]);
  moveTo(layer(), host());
  if (key) host().querySelector(`[data-toast="${key}"]`)?.remove();
  host().append(el);
  const calm = [...host().children].filter((n) => !n.matches('.error')); // تنبيه الفشل لا يزيحه غيره
  const room = isNarrow() || innerHeight < 700 ? 1 : 3; // لا تتراكم فوق البطاقات على الشاشات الصغيرة
  while (calm.length > room) calm.shift().remove();
  if (kind !== 'error') announce(val(text));
  start();
  return close;
}

/** بعد تغيير اللغة: كل ما هو مفتوح يُعاد رسمه في مكانه بلا إغلاق ولا فقد مسودة. */
export function relocalize() {
  for (const d of stack) d.refresh();
  for (const el of host().children) el.__draw();
}
