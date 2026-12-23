// محرك السحب: فأرة ولمس عبر Pointer Events.
// لا يكتب شيئاً بنفسه؛ يستدعي onDrop مرة واحدة عند إفلات صالح.
import { isRtl } from '../core/i18n.js';
import { h, reducedMotion } from './dom.js';

const LONG_PRESS = 400;
const TOUCH_SLOP = 10;
const MOUSE_SLOP = 5;
const EDGE = 64;
const TILT = 4; // تميل البطاقة نحو جهة بداية السطر

let press = null;
let drag = null;
let swallowClick = false;

export const isDragging = () => drag !== null;

/**
 * hooks: enabled(), describe(id) → { date, columnId }, sorted(columnId) → bool,
 *        onDrop(target), onBlocked(columnId), onEnd(dropped)
 */
export function initDrag(hooks) {
  document.addEventListener('pointerdown', (e) => begin(e, hooks));
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', (e) => {
    clearPress();
    if (drag && e.pointerId === drag.pointer) finish(true);
  });
  document.addEventListener('pointercancel', () => { clearPress(); if (drag) finish(false); });
  window.addEventListener('blur', () => { clearPress(); if (drag) finish(false); });
  document.addEventListener('keydown', (e) => {
    if (drag && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
  }, true);
  // يمنع تمرير الصفحة أثناء السحب فقط؛ التمرير قبل اكتمال الضغطة يبقى طبيعياً
  document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (drag || press?.touch) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // نهاية السحب ليست نقرة
  document.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
}

function clearPress() {
  if (press) clearTimeout(press.timer);
  press = null;
}

function begin(e, hooks) {
  swallowClick = false;
  if (drag || !e.isPrimary || e.button !== 0 || !hooks.enabled()) return;
  const card = e.target.closest('[data-card]');
  if (!card) return;
  const grip = e.target.closest('[data-grip]');
  // العنوان جزء من جسم البطاقة؛ بقية الأزرار والروابط والحقول لا تبدأ سحباً
  if (!grip && e.target.closest('button:not(.card-title), a, input, textarea, select, label')) return;
  const touch = e.pointerType !== 'mouse';
  press = { card, hooks, touch, grip: !!grip, pointer: e.pointerId, x: e.clientX, y: e.clientY, timer: 0 };
  if (touch && !grip) press.timer = setTimeout(() => lift(press.x, press.y), LONG_PRESS);
}

function move(e) {
  if (drag) {
    if (e.pointerId !== drag.pointer) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.dirty = true;
    return;
  }
  if (!press || e.pointerId !== press.pointer) return;
  const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (press.touch && !press.grip) {
    if (far > TOUCH_SLOP) clearPress(); // المستخدم يمرّر، لا يسحب
  } else if (far > MOUSE_SLOP) {
    lift(e.clientX, e.clientY);
  }
}

function lift(x, y) {
  const { card, hooks, pointer, touch, x: px, y: py } = press;
  clearPress();
  if (!card.isConnected) return;
  const box = card.getBoundingClientRect();
  const { date, columnId } = hooks.describe(card.dataset.id);

  const ghost = card.cloneNode(true);
  ghost.removeAttribute('data-card');
  ghost.removeAttribute('data-key');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.add('ghost');
  ghost.style.width = `${box.width}px`;
  ghost.style.height = `${box.height}px`;
  document.body.append(ghost);

  const slot = h('div.drop-slot', { 'aria-hidden': 'true' });
  slot.style.height = `${box.height}px`;
  card.after(slot);
  card.classList.add('lifted');

  drag = {
    card, ghost, slot, hooks, pointer, date, columnId, id: card.dataset.id,
    dx: px - box.left, dy: py - box.top, x, y, box,
    home: slot.parentNode, homeNext: card, target: null, day: null, dirty: true, raf: 0, started: false,
  };
  document.documentElement.classList.add('dragging');
  getSelection()?.removeAllRanges();
  if (touch) navigator.vibrate?.(25);
  drag.raf = requestAnimationFrame(frame);
}

function frame() {
  if (!drag) return;
  const scrolled = autoScroll();
  if (drag.dirty || scrolled) {
    drag.dirty = false;
    const { ghost, x, y, dx, dy } = drag;
    ghost.style.transform = `translate(${x - dx}px, ${y - dy}px) rotate(${reducedMotion() ? 0 : isRtl() ? -TILT : TILT}deg)`;
    aim();
  }
  drag.raf = requestAnimationFrame(frame);
}

function aim() {
  const { x, y, card, slot } = drag;
  const under = document.elementFromPoint(x, y);
  const day = under?.closest('[data-drop-day]') ?? null;
  if (drag.day && drag.day !== day) drag.day.classList.remove('drop-over');
  drag.day = day;
  if (day) {
    day.classList.add('drop-over');
    park();
    drag.target = day.dataset.dropDay === drag.date ? null : { id: drag.id, date: day.dataset.dropDay };
    return;
  }

  const lane = under?.closest('[data-lane]') ?? null;
  if (!lane) { park(); drag.target = null; return; }
  const list = lane.querySelector('[data-list]');
  const columnId = lane.dataset.lane;
  const sorted = drag.hooks.sorted(columnId);
  if (!list) { // عمود مطوي
    park();
    drag.target = columnId === drag.columnId ? null : { id: drag.id, columnId };
    lane.classList.add('lane-over');
    drag.lane = lane;
    return;
  }
  if (drag.lane && drag.lane !== lane) drag.lane.classList.remove('lane-over');

  if (sorted && columnId === drag.columnId) {
    park();
    drag.target = { blocked: true };
    return;
  }

  const cards = [...list.children].filter((n) => n.matches('[data-card]') && n !== card);
  const top = list.getBoundingClientRect().top - list.scrollTop;
  const slotBox = slot.parentNode === list ? [slot.offsetTop + top, slot.offsetTop + slot.offsetHeight + top] : null;
  if (!(slotBox && y >= slotBox[0] && y <= slotBox[1]) || sorted) {
    let next = null;
    if (!sorted) next = cards.find((n) => y < n.offsetTop + top + n.offsetHeight / 2) ?? null;
    put(list, next ?? list.querySelector('[data-end]'));
  }
  const order = [...list.children].filter((n) => n === slot || cards.includes(n));
  const i = order.indexOf(slot);
  drag.target = {
    id: drag.id, columnId,
    beforeId: order[i + 1]?.dataset.id ?? null,
    afterId: order[i - 1]?.dataset.id ?? null,
  };
  const same = columnId === drag.columnId && neighbours(card, list, cards, drag.target);
  if (same) drag.target = null;
}

/** هل الموضع هو موضع البطاقة الأصلي نفسه؟ */
function neighbours(card, list, cards, { beforeId, afterId }) {
  const all = [...list.children].filter((n) => n.matches('[data-card]'));
  const i = all.indexOf(card);
  return (all[i + 1]?.dataset.id ?? null) === beforeId && (all[i - 1]?.dataset.id ?? null) === afterId;
}

const park = () => {
  drag.lane?.classList.remove('lane-over');
  drag.lane = null;
  put(drag.home, drag.homeNext.nextSibling === drag.slot ? drag.slot.nextSibling : drag.homeNext.nextSibling);
};

/** ينقل الفراغ مع تحريك البطاقات المجاورة بسلاسة. */
function put(list, before) {
  const { slot } = drag;
  if (before === slot || (slot.parentNode === list && slot.nextSibling === before)) return;
  const touched = new Set([slot.parentNode, list]);
  const nodes = [...touched].flatMap((l) => [...l.children]).filter((n) => n !== slot && n !== drag.card);
  const old = reducedMotion() ? null : new Map(nodes.map((n) => [n, n.offsetTop]));
  list.insertBefore(slot, before);
  if (!old) return;
  for (const [n, was] of old) {
    const by = was - n.offsetTop;
    if (by) n.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
}

function autoScroll() {
  const { x, y } = drag;
  let moved = false;
  const pull = (d) => Math.ceil(((EDGE - d) / EDGE) * 16);
  const under = document.elementFromPoint(x, y);
  if (under?.closest('[data-drop-day]')) return false;
  for (let el = under?.closest('[data-scroll]'); el; el = el.parentElement?.closest('[data-scroll]')) {
    const r = el.getBoundingClientRect();
    if (el.dataset.scroll.includes('y') && el.scrollHeight > el.clientHeight) {
      const before = el.scrollTop;
      if (y - r.top < EDGE) el.scrollTop -= pull(Math.max(0, y - r.top));
      else if (r.bottom - y < EDGE) el.scrollTop += pull(Math.max(0, r.bottom - y));
      moved ||= el.scrollTop !== before;
    }
    if (el.dataset.scroll.includes('x') && el.scrollWidth > el.clientWidth) {
      const before = el.scrollLeft;
      if (x - r.left < EDGE) el.scrollLeft -= pull(Math.max(0, x - r.left));
      else if (r.right - x < EDGE) el.scrollLeft += pull(Math.max(0, r.right - x));
      moved ||= el.scrollLeft !== before;
    }
  }
  return moved;
}

function finish(commit) {
  if (drag.dirty && commit) { drag.dirty = false; aim(); }
  const { card, ghost, slot, target, hooks, box, day, lane, columnId } = drag;
  cancelAnimationFrame(drag.raf);
  document.documentElement.classList.remove('dragging');
  day?.classList.remove('drop-over');
  lane?.classList.remove('lane-over');
  drag = null;
  swallowClick = true;
  setTimeout(() => { swallowClick = false; }, 60);

  const drop = commit && target && !target.blocked ? target : null;
  if (drop?.columnId && slot.parentNode && slot.closest('[data-lane]')?.dataset.lane === drop.columnId) {
    slot.replaceWith(card); // يستقر في مكانه فوراً ثم يؤكده الحفظ
  } else {
    slot.remove();
  }
  card.classList.remove('lifted');

  if (drop || reducedMotion()) ghost.remove();
  else {
    const back = ghost.animate([{ transform: ghost.style.transform }, { transform: `translate(${box.left}px, ${box.top}px)` }], { duration: 180, easing: 'ease-out' });
    back.onfinish = () => ghost.remove();
    back.oncancel = back.onfinish;
  }
  if (commit && target?.blocked) hooks.onBlocked(columnId);
  if (drop) hooks.onDrop(drop);
  hooks.onEnd(!!drop);
}
