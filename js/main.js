// نقطة الإقلاع: تربط التخزين بالشاشات، وتدير الوقت والأخطاء والتنقل.
import { toKey } from './core/dates.js';
import { brief, clockText, count, longDate } from './core/text.js';
import { DEFAULT_PREFS, UserError } from './core/schema.js';
import { dayTasks, movedAway, NO_FILTERS } from './core/query.js';
import { SaveError, Store } from './data/store.js';
import { ImageCache } from './data/images.js';
import { readLegacy } from './data/legacy.js';
import { activeSession, elapsed, finishFocus, pauseFocus, resumeFocus } from './app/focus.js';
import { setPrefs } from './app/organize.js';
import { hasDueReminders, takeDueReminders } from './app/reminders.js';
import { generate, pendingOccurrences } from './app/series.js';
import { app, notice } from './ui/ctx.js';
import { h, icon, iconButton, isNarrow, mount } from './ui/dom.js';
import { announce, hasDialog, openMenu, toast, whenIdle } from './ui/overlay.js';
import { initDrag, isDragging } from './ui/drag.js';
import { initPwa, quietCheck } from './ui/pwa.js';
import { checkLegacy, downloadLegacy, exportBackup } from './ui/transfer.js';
import { openSettings } from './ui/settings.js';
import { newTask, offerDraft } from './ui/details.js';
import * as cmd from './ui/commands.js';
import { dayView } from './ui/views/day.js';
import { searchView } from './ui/views/search.js';
import { calendarView } from './ui/views/calendar.js';
import { inboxView } from './ui/views/inbox.js';
import { statsView } from './ui/views/stats.js';
import { archiveView, trashView } from './ui/views/stored.js';

const root = document.getElementById('app');
const { ui } = app;
const PLACE_KEY = 'mahami.place';
const LOOK_KEY = 'mahami.look';

const VIEWS = {
  board: ['اللوحة', dayView], calendar: ['التقويم', calendarView], archive: ['الأرشيف', archiveView],
  inbox: ['الوارد', inboxView], stats: ['الإحصائيات', statsView], trash: ['سلة المحذوفات', trashView], search: ['البحث', searchView],
};

/* ---------- الهيكل ---------- */

const moreItems = () => [
  isNarrow() && { label: 'الأرشيف', icon: 'archive', run: () => app.go('archive') },
  !isNarrow() && { label: 'الوارد', icon: 'inbox', run: () => app.go('inbox') },
  !isNarrow() && { label: 'الإحصائيات', icon: 'chart', run: () => app.go('stats') },
  { label: 'سلة المحذوفات', icon: 'trash', run: () => app.go('trash') },
  { label: 'ملخص اليوم', icon: 'note', run: () => cmd.summaryDialog(ui.date) },
  { label: 'الإعدادات', icon: 'gear', run: openSettings },
];
const openMore = (e) => openMenu(e.currentTarget, moreItems(), { title: 'المزيد' });

function topbar() {
  const tab = (view) => h('button.tab', { type: 'button', 'data-focus': `tab-${view}`, 'aria-current': ui.view === view ? 'page' : null, onClick: () => app.go(view) }, VIEWS[view][0]);
  const extra = ['inbox', 'stats', 'trash'].includes(ui.view);
  return h('header.topbar',
    h('button.brand', { type: 'button', 'aria-label': 'مهامي، فتح لوحة اليوم', onClick: () => { app.go('board'); app.selectDate(toKey()); } },
      h('span.logo', { 'aria-hidden': 'true' }, icon('check')), h('span.wordmark', 'مهامي')),
    h('nav.tabs', { 'aria-label': 'التنقل الرئيسي' }, tab('board'), tab('calendar'), tab('archive'),
      h('button.tab.more', { type: 'button', 'aria-haspopup': 'menu', 'data-focus': 'more', 'aria-current': extra ? 'page' : null, onClick: openMore }, extra ? VIEWS[ui.view][0] : 'المزيد', icon('down'))),
    h('div.top-actions',
      iconButton('gear', 'الإعدادات', { 'data-focus': 'settings', onClick: openSettings }),
      iconButton('search', 'البحث', { 'data-focus': 'search', 'aria-current': ui.view === 'search' ? 'page' : null, onClick: () => { app.go('search'); document.querySelector('[data-focus="search-input"]')?.focus(); } }),
      h('button.new-btn', { type: 'button', 'data-focus': 'new', 'aria-label': ui.view === 'inbox' ? 'مهمة جديدة في الوارد' : `مهمة جديدة في ${longDate(ui.date)}`, onClick: () => newTask() }, icon('plus'), h('span', 'مهمة جديدة'))));
}

function bottomNav() {
  const item = (view, glyph, label, run) => h('button.nav-item', { type: 'button', 'data-focus': `nav-${view}`, 'aria-current': ui.view === view ? 'page' : null, onClick: run }, icon(glyph), h('span', label));
  const extra = ['archive', 'trash', 'search'].includes(ui.view);
  return h('nav.bottom-nav', { 'aria-label': 'التنقل السفلي' },
    item('inbox', 'inbox', 'الوارد', () => app.go('inbox')),
    item('board', 'board', 'اليوم', () => { app.go('board'); app.selectDate(toKey()); }),
    item('calendar', 'calendar', 'التقويم', () => app.go('calendar')),
    item('stats', 'chart', 'الإحصائيات', () => app.go('stats')),
    h('button.nav-item', { type: 'button', 'data-focus': 'nav-more', 'aria-haspopup': 'menu', 'aria-current': extra ? 'page' : null, onClick: openMore }, icon('menu'), h('span', 'المزيد')));
}

const notices = () => ui.notices.length > 0 && h('div.notices', { 'data-key': 'notices' }, ui.notices.map((n) =>
  h('div.notice', { role: 'status', 'data-key': `n-${n.id}` }, h('span', n.text),
    h('button.link-btn', { type: 'button', onClick: () => { if (!n.keep) notice(n.id, null); n.run(); } }, n.action),
    iconButton('close', 'إخفاء', { onClick: () => notice(n.id, null) }))));

const remaining = (s) => Math.max(0, s.planned - elapsed(s));

function focusBar() {
  const s = activeSession(app.state);
  if (!s) return null;
  const paused = s.status === 'paused';
  return h('section.focus-bar', { 'aria-label': 'جلسة التركيز', 'data-key': 'focus-bar' },
    icon('timer'),
    h('span.focus-clock', { 'data-clock': true, role: 'timer' }, clockText(remaining(s))),
    h('button.focus-title', { type: 'button', dir: 'auto', onClick: () => cmd.showTask(s.taskId) }, s.taskTitle),
    h('button.btn.small', { type: 'button', 'data-focus': 'focus-toggle', onClick: () => app.run((t) => (paused ? resumeFocus(t) : pauseFocus(t)), { onSuccess: () => announce(paused ? 'استُؤنفت الجلسة' : 'أُوقفت الجلسة مؤقتًا') }) }, icon(paused ? 'play' : 'pause'), paused ? 'استئناف' : 'إيقاف مؤقت'),
    h('button.btn.small', { type: 'button', onClick: () => endFocus(false) }, icon('stop'), 'إنهاء'));
}

let draw = null;
let stale = false;

app.render = () => {
  if (!draw) return;
  if (isDragging()) { stale = true; return; }
  stale = false;
  applyLook();
  draw();
};
app.renderStage = () => document.querySelectorAll('.stages > span').forEach((n, i) => n.classList.toggle('on', i === ui.stage));

const systemLight = matchMedia('(prefers-color-scheme: light)');
systemLight.addEventListener('change', () => app.render());

function applyLook() {
  const { theme, background, accent } = app.prefs;
  const mode = theme === 'system' ? (systemLight.matches ? 'light' : 'dark') : theme;
  const el = document.documentElement;
  if (el.dataset.theme !== mode) {
    el.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]').content = mode === 'light' ? '#f3f5f9' : '#10121b';
  }
  el.dataset.bg = background;
  el.dataset.accent = accent;
  try { localStorage.setItem(LOOK_KEY, JSON.stringify({ theme, background, accent })); } catch { /* المظهر محفوظ في قاعدة البيانات */ }
}

/* ---------- التنقل ---------- */

app.go = (view, { push = true } = {}) => {
  if (view === ui.view) { app.render(); return; }
  ui.view = view;
  ui.selecting = null;
  if (view === 'calendar') ui.calendarMonth = null;
  if (push) history.pushState({ view }, '');
  app.savePlace();
  app.render();
  announce(VIEWS[view][0]);
  if (view === 'board') settleStage();
};
window.addEventListener('popstate', (e) => { if (!hasDialog()) app.go(VIEWS[e.state?.view] ? e.state.view : 'board', { push: false }); });

app.selectDate = (key) => {
  const changed = ui.date !== key;
  ui.date = key;
  ui.follow = key === toKey();
  if (changed) {
    ui.selecting = null;
    if (!ui.quick?.text.trim()) ui.quick = null;
    announce(longDate(key));
  }
  app.savePlace();
  app.render();
  ensure([key]);
};

app.openDay = (key) => {
  if (ui.view !== 'board') app.go('board');
  app.selectDate(key);
};

app.savePlace = () => {
  try { sessionStorage.setItem(PLACE_KEY, JSON.stringify({ view: ui.view, date: ui.date, day: toKey(), quick: ui.quick })); } catch { /* الموضع غير مهم للبيانات */ }
};

/** إعادة التحميل تعيد الموضع؛ الفتح العادي يبدأ دائماً من اليوم. */
function restorePlace() {
  if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
  try {
    const place = JSON.parse(sessionStorage.getItem(PLACE_KEY));
    if (place?.day !== toKey() || !VIEWS[place.view]) return;
    ui.view = place.view;
    ui.date = place.date;
    ui.follow = place.date === toKey();
    if (place.quick?.text && app.state.columns.has(place.quick.columnId)) ui.quick = place.quick;
  } catch { /* موضع غير صالح */ }
}

/** على الجوال: ابدأ من «للإنجاز» لأنه وجهة مهام اليوم. */
function settleStage() {
  if (!isNarrow()) return;
  const lane = document.querySelector('.board > [data-lane="todo"]');
  lane?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
}

/* ---------- الحفظ والأخطاء ---------- */

const unsaved = [];
let closeAlert = null;

function saveFailed(error, fn, retry) {
  unsaved.push({ fn, retry });
  closeAlert?.();
  const full = error.cause?.name === 'QuotaExceededError';
  closeAlert = toast(`تعذّر الحفظ على هذا الجهاز. ${full ? 'المساحة ممتلئة. ' : ''}لم يُطبّق آخر تغيير، وما كتبته ما زال متاحًا.`, {
    kind: 'error', ms: 2 ** 30,
    onDismiss: () => { unsaved.length = 0; closeAlert = null; }, // إغلاقه يعني التخلي عن المحاولة، فلا تتكرر لاحقاً
    actions: [
      { label: 'إعادة المحاولة', run: async () => { const jobs = unsaved.splice(0); closeAlert = null; for (const job of jobs) await job.retry(); } },
      { label: 'تنزيل نسخة', run: () => { closeAlert = null; exportBackup(unsaved.map((x) => x.fn)); saveFailedAgain(error); } },
    ],
  });
}
/** بعد التنزيل يبقى خيار إعادة المحاولة. */
function saveFailedAgain(error) {
  const last = unsaved.pop();
  if (last) saveFailed(error, last.fn, last.retry);
}

app.run = async (fn, opts = {}) => {
  let result;
  try {
    result = opts.undo ? await app.store.undo(opts.undo) : await app.store.mutate(fn);
  } catch (error) {
    app.render();
    if (error instanceof UserError) {
      if (!(await opts.onUserError?.(error))) toast(error.message, { kind: 'error' });
      return null;
    }
    if (error instanceof SaveError) {
      if (!(await opts.onSaveError?.(error))) saveFailed(error, fn, () => app.run(fn, opts));
      return null;
    }
    toast('حدث خطأ غير متوقع ولم يُحفظ التغيير', { kind: 'error' });
    throw error;
  }
  await opts.onSuccess?.(result);
  return result;
};

/** يولّد النسخ المتكررة لليوم المعروض ولما فات منذ آخر فتح. */
async function ensure(dates) {
  if (pendingOccurrences(app.state, dates, toKey()).length) await app.run((t) => generate(t, dates));
}

function readFailure(error, raw) {
  const blocked = error?.message === 'blocked';
  root.replaceChildren(h('main.fatal', { role: 'alert' },
    icon('alert'), h('h1', 'تعذّرت قراءة بياناتك'),
    h('p', blocked ? 'توجد نافذة أخرى تستخدم إصدارًا أقدم من مهامي. أغلقها ثم أعد المحاولة.'
      : 'لم يتمكن المتصفح من فتح التخزين المحلي. قد يحدث هذا في وضع التصفح الخاص أو عند حظر بيانات الموقع. لم يُحذف أي شيء.'),
    h('div.field-row',
      h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'إعادة المحاولة'),
      raw && h('button.btn', { type: 'button', onClick: () => downloadLegacy(raw) }, icon('download'), 'تنزيل القائمة السابقة'))));
}

/* ---------- الوقت ---------- */

async function systemNotify(title, body) {
  if (!app.prefs.systemNotifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  const options = { body, lang: 'ar', dir: 'rtl', icon: 'icon-192.png', tag: `${title}${body}` };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, options); else new Notification(title, options);
  } catch { /* الإشعار اختياري، والتنبيه الداخلي ظهر */ }
}

async function endFocus(complete) {
  await app.run((t) => finishFocus(t), {
    onSuccess: ({ value }) => {
      if (!value) return;
      toast(complete ? `انتهت جلسة التركيز: ${brief(value.taskTitle)}` : 'حُفظ وقت التركيز', { actions: complete ? [{ label: 'عرض المهمة', run: () => cmd.showTask(value.taskId) }] : [] });
      if (complete) systemNotify('انتهت جلسة التركيز', value.taskTitle);
    },
  });
}

async function checkReminders(returning) {
  if (!hasDueReminders(app.state, new Date())) return;
  await app.run((t) => takeDueReminders(t), {
    onSuccess: ({ value: due }) => {
      if (!due.length) return;
      const show = () => { ui.find = { ...NO_FILTERS, timing: ['overdue'] }; ui.findScope = 'all'; app.go('search'); };
      if (returning || due.length > 2) {
        notice('missed', { text: due.length === 1 ? `حان موعد «${brief(due[0].title)}» أثناء غيابك` : `حان موعد ${count(due.length, 'task')} أثناء غيابك`, action: 'عرض', run: due.length === 1 ? () => cmd.showTask(due[0].id) : show });
      } else {
        for (const x of due) toast(`حان الموعد النهائي: ${brief(x.title)}`, { ms: 15000, actions: [{ label: 'عرض', run: () => cmd.showTask(x.id) }] });
      }
      systemNotify('حان الموعد النهائي', due.length === 1 ? due[0].title : count(due.length, 'task'));
    },
  });
}

let knownDay = toKey();
const editing = () => hasDialog() || isDragging() || !!ui.quick?.text.trim()
  || !!document.activeElement?.matches('input:not([type="checkbox"]), textarea, select');

/** عند منتصف الليل: يتبدّل اليوم، ولا تُرحّل أي مهمة تلقائياً. */
async function dayCheck() {
  const today = toKey();
  if (today !== knownDay) {
    knownDay = today;
    app.render();
    await welcomeBack();
    await ensure([ui.date]);
  }
  if (ui.follow && ui.date !== today && !editing()) app.selectDate(today);
}

async function welcomeBack() {
  const last = app.prefs.lastActiveDay;
  const today = toKey();
  if (last === today) return;
  if (last && last < today && (dayTasks(app.state, last).length || movedAway(app.state, last).length)) {
    notice('summary', { text: `ملخص ${cmd.nearDate(last)} جاهز`, action: 'عرض الملخص', run: () => cmd.summaryDialog(last) });
  }
  await app.run((t) => setPrefs(t, { lastActiveDay: today }));
}

let beat = 0;
let ending = false;
function tick() {
  const s = activeSession(app.state);
  if (s?.status === 'running') {
    const left = remaining(s);
    document.querySelectorAll('[data-clock]').forEach((n) => { n.textContent = clockText(left); });
    if (left <= 0 && !ending) { ending = true; endFocus(true).finally(() => { ending = false; }); }
  }
  dayCheck();
  if (++beat % 15 === 0) checkReminders(false);
  if (beat % 60 === 0) app.render(); // حالة «متأخرة» تتغير مع الوقت
}

/* ---------- الإقلاع ---------- */

async function boot() {
  const raw = readLegacy(); // يُفحص المصدر القديم قبل أي كتابة
  app.store = new Store();
  app.images = new ImageCache(app.store, () => app.render());
  try { await app.store.open(); } catch (error) { console.error(error); readFailure(error, raw); return; }

  if (!app.state.meta.has('prefs')) app.state.meta.set('prefs', DEFAULT_PREFS);
  restorePlace();
  history.replaceState({ view: ui.view }, '');
  root.replaceChildren();
  root.removeAttribute('aria-busy');
  draw = mount(root, () => [
    topbar(), notices(),
    h('main', { id: 'main', 'data-key': 'main' }, VIEWS[ui.view][1]()),
    focusBar(), bottomNav(),
  ]);
  applyLook();
  settleStage();

  app.store.subscribe((info) => {
    app.render();
    if (info.external || info.replaced || info.stores?.has('series')) ensure([ui.date]);
  });
  initDrag({
    enabled: () => ui.view === 'board' && !ui.selecting && !hasDialog(),
    describe: (id) => { const { date, columnId } = app.state.tasks.get(id); return { date, columnId }; },
    sorted: (columnId) => app.state.columns.get(columnId)?.sort !== 'manual',
    onDrop: ({ id, date, columnId, beforeId, afterId }) => (date ? cmd.moveTo(id, date) : cmd.moveToColumn(id, columnId, { beforeId, afterId })),
    onBlocked: (columnId) => cmd.sortedMessage(columnId),
    onEnd: () => { if (stale) app.render(); },
  });
  whenIdle(() => { app.render(); dayCheck(); });
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    await app.store.refresh().catch(() => {});
    tick();
    checkReminders(true);
    quietCheck();
  });
  setInterval(tick, 1000);
  document.documentElement.dataset.ready = 'true';

  initPwa();
  await ensure([ui.date]);
  await checkLegacy(raw);
  await welcomeBack();
  await checkReminders(true);
  offerDraft();
}

boot();
