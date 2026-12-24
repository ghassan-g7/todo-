// أدوات DOM صغيرة. النصوص تُضاف دائماً كعقد نصية، فلا يُنفَّذ أي محتوى يكتبه المستخدم.

import { isHexColor } from '../core/schema.js';

function dispatch(e) { return this.__on?.[e.type]?.call(this, e); }

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'readOnly', 'selected', 'indeterminate']);

/** h('button.primary', { onClick }, 'نص') */
export function h(spec, props, ...children) {
  if (props === null || props === undefined || typeof props !== 'object' || props.nodeType || Array.isArray(props)) {
    children.unshift(props);
    props = {};
  }
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  append(el, children);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) {
      if (PROPS.has(key)) el[key] = key === 'value' ? '' : false;
      if (key === 'value') el.__value = true;
      continue;
    }
    if (key.startsWith('on')) {
      const type = key.slice(2).toLowerCase();
      (el.__on ??= {})[type] = value;
      el.addEventListener(type, dispatch);
    } else if (key === 'class') {
      const extra = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
      if (extra) el.className = `${el.className} ${extra}`.trim();
    } else if (key === 'style') {
      for (const [name, v] of Object.entries(value)) if (v != null) el.style.setProperty(name, v);
    } else if (PROPS.has(key)) {
      el[key] = value;
      if (key === 'value') el.__value = true;
      if (key === 'hidden') el.toggleAttribute('hidden', true);
    } else {
      el.setAttribute(key, value === true ? '' : value);
    }
  }
  const color = props['data-color'];
  if (isHexColor(color)) {
    el.style.setProperty('--c', color);
    if (el.classList.contains('status')) {
      const linear = color.slice(1).match(/../g).map((v) => {
        const c = parseInt(v, 16) / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      });
      const [r, g, b] = linear;
      el.style.color = .2126 * r + .7152 * g + .0722 * b > .179 ? '#000' : '#fff';
    }
  }
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === true) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
}

const keyOf = (node) => (node.nodeType === 1 ? node.getAttribute('data-key') : null);
const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

/** يطابق الشجرة الحالية مع الجديدة في مكانها، فيبقى التركيز والتمرير ونص الحقول. */
export function morph(from, to) {
  if (from.nodeType === 3) {
    if (from.data !== to.data) from.data = to.data;
    return;
  }
  if (from.nodeType !== 1) return;

  const tag = from.nodeName;
  const own = (name) => tag === 'DETAILS' && name === 'open'; // فتحه وطيّه بيد المستخدم، فلا يعيده الرسم
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name) && !own(name)) from.removeAttribute(name);
  for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value && !own(name)) from.setAttribute(name, value);

  for (const type of Object.keys(to.__on ?? {})) if (!from.__on?.[type]) from.addEventListener(type, dispatch);
  if (from.__on || to.__on) from.__on = to.__on;

  if (tag === 'svg') { if (from.innerHTML !== to.innerHTML) from.innerHTML = to.innerHTML; return; }
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (from.type === 'checkbox' || from.type === 'radio') {
      from.checked = to.checked;
      from.indeterminate = to.indeterminate;
    } else if (to.__value && from.value !== to.value && document.activeElement !== from) from.value = to.value; // حقل لا يتتبعه الرسم يحتفظ بما كُتب فيه
    from.disabled = to.disabled;
    if (tag === 'TEXTAREA') return;
  }
  if ('disabled' in from) from.disabled = to.disabled;

  const keyed = new Map();
  for (const node of from.childNodes) { const k = keyOf(node); if (k) keyed.set(k, node); }

  let cursor = from.firstChild;
  for (const next of [...to.childNodes]) {
    const key = keyOf(next);
    let match = null;
    if (key) match = keyed.get(key) ?? null;
    else if (cursor && !keyOf(cursor) && alike(cursor, next)) match = cursor;

    if (match && alike(match, next)) {
      if (match === cursor) cursor = cursor.nextSibling;
      else from.insertBefore(match, cursor);
      keyed.delete(key);
      morph(match, next);
    } else {
      from.insertBefore(next, cursor);
    }
  }
  while (cursor) { const gone = cursor; cursor = cursor.nextSibling; gone.remove(); }

  if (tag === 'SELECT' && from.value !== to.value) from.value = to.value;
}

/** يرسم render() داخل host ويعيد دالة تحديث. */
export function mount(host, render) {
  const refresh = () => {
    const active = host.contains(document.activeElement) ? document.activeElement : null;
    const key = active?.getAttribute('data-focus');
    const shell = host.cloneNode(false);
    append(shell, [render()]);
    if (host.__on) shell.__on = host.__on;
    morph(host, shell);
    // نقل البطاقة في الشجرة يُفقدها التركيز، فنعيده إليها في موضعها الجديد
    if (active && document.activeElement !== active) {
      const target = active.isConnected ? active : key && host.querySelector(`[data-focus="${CSS.escape(key)}"]`);
      if (target) target.focus({ preventScroll: true });
    }
  };
  refresh();
  return refresh;
}

// مرسومة للاتجاه من اليمين إلى اليسار. ما في DIRECTIONAL ينعكس تلقائيًا في الإنجليزية عبر app.css.
const DIRECTIONAL = new Set(['prev', 'next', 'forward', 'list', 'note', 'template']);
const PATHS = {
  check: '<path d="M5 12.6l4.6 4.6L19 7.8" stroke-width="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7.2"/><path d="M16.4 16.4L21 21"/>',
  gear: '<circle cx="12" cy="12" r="3.1"/><path d="M10.3 2.9h3.4l.5 2.5 1.9.8 2.1-1.4 2.4 2.4-1.4 2.1.8 1.9 2.5.5v3.4l-2.5.5-.8 1.9 1.4 2.1-2.4 2.4-2.1-1.4-1.9.8-.5 2.5h-3.4l-.5-2.5-1.9-.8-2.1 1.4-2.4-2.4 1.4-2.1-.8-1.9-2.5-.5v-3.4l2.5-.5.8-1.9L3.4 7.2l2.4-2.4 2.1 1.4 1.9-.8z" transform="translate(1.2 1.2) scale(.9)"/>',
  calendar: '<rect x="3" y="4.6" width="18" height="16.4" rx="2.4"/><path d="M3 9.4h18M8 2.6v4M16 2.6v4"/>',
  prev: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  next: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  up: '<path d="M5.5 14.5L12 8l6.5 6.5"/>',
  down: '<path d="M5.5 9.5L12 16l6.5-6.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.2V12l3.4 1.6"/>',
  steps: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="3.4"/><path d="M8 12.4l2.8 2.8L16.2 9.4"/>',
  repeat: '<path d="M4 11V9.6A3.6 3.6 0 0 1 7.6 6H19M16 3l3 3-3 3M20 13v1.4a3.6 3.6 0 0 1-3.6 3.6H5M8 21l-3-3 3-3"/>',
  flag: '<path d="M5.5 21V4M5.5 4.6c4.4-2.6 8.2 2.4 13 0v9c-4.8 2.4-8.6-2.6-13 0"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.9H4.4zM10 21h4"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.4"/><rect x="9.7" y="4" width="5" height="11" rx="1.4"/><rect x="16.4" y="4" width="5" height="14" rx="1.4"/>',
  list: '<path d="M15 6H3M15 12H3M15 18H3M20 6h.01M20 12h.01M20 18h.01"/>',
  filter: '<path d="M3.5 5h17l-6.6 7.8V19l-3.8 1.8v-8z"/>',
  inbox: '<path d="M3.5 13.5L6.4 5h11.2l2.9 8.5V19a1.4 1.4 0 0 1-1.4 1.4H4.9A1.4 1.4 0 0 1 3.5 19zM3.5 13.5h5l1.4 2.6h4.2l1.4-2.6h5"/>',
  chart: '<path d="M4 20.5h16M7 17v-5M12 17V5M17 17V9"/>',
  archive: '<rect x="3" y="4" width="18" height="4.6" rx="1.2"/><path d="M4.8 8.6V19a1.4 1.4 0 0 0 1.4 1.4h11.6a1.4 1.4 0 0 0 1.4-1.4V8.6M9.6 12.6h4.8"/>',
  trash: '<path d="M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 13.9h10l1-13.9M10 10.5v6M14 10.5v6"/>',
  copy: '<rect x="8.4" y="8.4" width="12" height="12" rx="2.2"/><path d="M15.6 8.4V5.8a2.2 2.2 0 0 0-2.2-2.2H5.8a2.2 2.2 0 0 0-2.2 2.2v7.6a2.2 2.2 0 0 0 2.2 2.2h2.6"/>',
  pin: '<path d="M9 3.5h6l-1 6 3.4 3.6H6.6L10 9.5zM12 13.1V21"/>',
  star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  template: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="2.4"/><path d="M3.4 9h17.2M14.6 9v11.6"/>',
  timer: '<circle cx="12" cy="13.4" r="7.6"/><path d="M12 9.4v4l2.4 1.6M9.4 2.8h5.2"/>',
  play: '<path d="M7.5 4.8v14.4L19 12z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.6"/>',
  edit: '<path d="M4 20l1-4.4L16.2 4.4a1.8 1.8 0 0 1 2.6 0l.8.8a1.8 1.8 0 0 1 0 2.6L8.4 19z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5" cy="12" r="1.9" class="fill"/><circle cx="12" cy="12" r="1.9" class="fill"/><circle cx="19" cy="12" r="1.9" class="fill"/>',
  grip: '<circle cx="8.6" cy="5" r="1.75" class="fill"/><circle cx="15.4" cy="5" r="1.75" class="fill"/><circle cx="8.6" cy="12" r="1.75" class="fill"/><circle cx="15.4" cy="12" r="1.75" class="fill"/><circle cx="8.6" cy="19" r="1.75" class="fill"/><circle cx="15.4" cy="19" r="1.75" class="fill"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  image: '<rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2.2"/><circle cx="8.8" cy="9.6" r="1.6"/><path d="M4 17.4l4.8-4 3.2 2.6 3.8-4.4 4.6 4.8"/>',
  note: '<path d="M20 6H4M20 11H4M20 16H10"/>',
  columns: '<rect x="3.4" y="4" width="17.2" height="16" rx="2.2"/><path d="M12 4v16"/>',
  forward: '<path d="M20 12H5M11 5.5L4.5 12l6.5 6.5"/>',
  undo: '<path d="M4 9.5h10.5a5 5 0 0 1 0 10H9M8 5L3.6 9.5 8 14"/>',
  download: '<path d="M12 4v11M7.4 10.6L12 15.2l4.6-4.6M4.5 19.6h15"/>',
  upload: '<path d="M12 15.4V4.4M7.4 8.8L12 4.2l4.6 4.6M4.5 19.6h15"/>',
  wifi: '<path d="M3 9.4a13 13 0 0 1 18 0M6.2 13a8.4 8.4 0 0 1 11.6 0M9.4 16.6a3.8 3.8 0 0 1 5.2 0M12 20h.01"/>',
  alert: '<path d="M12 4l9 16H3zM12 10v4.4M12 17.4h.01"/>',
  flame: '<path d="M12 21a6.6 6.6 0 0 0 6.6-6.6c0-4.6-4-5.6-3.8-11-3.4 1.4-5.2 4.6-4.8 7.4-1-.4-1.8-1.4-1.9-2.6A8 8 0 0 0 5.4 14.4 6.6 6.6 0 0 0 12 21z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M18.6 5.4l-1.8 1.8M7.2 16.8l-1.8 1.8"/>',
  moon: '<path d="M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.4 8.4 0 1 0 10.6 10.6z"/>',
  device: '<rect x="3" y="4.4" width="18" height="12" rx="2"/><path d="M8.6 20h6.8M12 16.4V20"/>',
  globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c2.6 2.4 3.8 5.4 3.8 8.8s-1.2 6.4-3.8 8.8c-2.6-2.4-3.8-5.4-3.8-8.8s1.2-6.4 3.8-8.8z"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4.4v4h4M12 8v4.4l3 1.8"/>',
  collapse: '<path d="M20 12h-6M17 8.6L13.6 12l3.4 3.4M4 12h6M7 8.6l3.4 3.4L7 15.4"/>',
};

const cache = new Map();
export function icon(name, cls = '') {
  if (!cache.has(name)) {
    const box = document.createElement('div');
    box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
    cache.set(name, box.firstChild);
  }
  const svg = cache.get(name).cloneNode(true);
  svg.setAttribute('class', `i i-${name}${DIRECTIONAL.has(name) ? ' turns' : ''} ${cls}`.trim());
  return svg;
}

export const iconButton = (name, label, props = {}) =>
  h('button.icon-btn', { type: 'button', 'aria-label': label, title: label, ...props }, icon(name));

/** اسم كامل يحل محله المختصر على الشاشات الضيقة، حين يوجد مختصر. */
export const fit = (full, brief) => (full === brief ? full : [h('span.full', full), h('span.brief', brief)]);

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isNarrow = () => matchMedia('(max-width: 51.25em)').matches; // نقطة التحول نفسها في app.css

/** تنزيل محلي دون أي اتصال. */
export function downloadText(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
