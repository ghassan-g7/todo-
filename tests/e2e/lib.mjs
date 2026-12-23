// أدوات اختبارات المتصفح. كل اختبار يعمل في سياق متصفح معزول، فلا يلمس بيانات المستخدم الحقيقية.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { serve } from './server.mjs';
import ar from '../../js/i18n/ar.js';
import en from '../../js/i18n/en.js';

const here = dirname(fileURLToPath(import.meta.url));
// MAHAMI_PLAYWRIGHT: مجلد فيه node_modules إن لم تُثبَّت الحزمة داخل tests
const require = createRequire(join(process.env.MAHAMI_PLAYWRIGHT ?? here, 'x.js'));
const { chromium } = require('playwright-core');
export const OUT = process.env.MAHAMI_OUT ?? join(here, 'out');
mkdirSync(OUT, { recursive: true });
export { assert };

export const MON = '2026-11-09';
export const TUE = '2026-11-10';
export const WED = '2026-11-11';
export const THU = '2026-11-12';
/** نص الواجهة من القاموس: say('en')('card.archive') ← Archive */
export const say = (lang) => (key, params = {}) => ({ ar, en })[lang][key].replace(/\{(\w+)\}/g, (_, k) => params[k]);
export const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

export async function start() {
  const server = await serve();
  const browser = await chromium.launch({ channel: process.env.MAHAMI_BROWSER ?? 'msedge', args: ['--lang=ar'] });
  const errors = [];
  const foreign = [];
  const contexts = [];

  async function context({ width = 1586, height = 992, mobile = false, motion = false, sw = 'block', tz, home = server.url, locale = 'ar', scheme = 'light' } = {}) {
    const ctx = await browser.newContext({
      viewport: { width, height }, locale, colorScheme: scheme, acceptDownloads: true, serviceWorkers: sw, timezoneId: tz,
      reducedMotion: motion ? 'no-preference' : 'reduce',
      ...(mobile && { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }),
    });
    contexts.push(ctx);
    ctx.on('request', (r) => { if (!r.url().startsWith(home) && !/^(blob|data|edge|chrome):/.test(r.url())) foreign.push(r.url()); }); // edge: لوحة تنزيلات المتصفح نفسه
    return ctx;
  }

  /** now: وقت ثابت البداية ثم يمضي طبيعياً. null يستخدم ساعة الجهاز. كل انتظار محدود، فيظهر الفشل سريعاً. */
  async function open({ now = at(2026, 11, 10), ctx = null, url = server.url, before = null, wait = true, ...options } = {}) {
    const owner = ctx ?? await context(options);
    const page = await owner.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${e.stack}`));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Failed to load resource|ERR_|net::|blocked by Playwright/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
    if (now) {
      // الساعة الوهمية تخفي نوع التنقل، والتطبيق يميّز به إعادة التحميل من الفتح العادي
      await owner.addInitScript(() => { window.__performance ??= performance; });
      await page.clock.install({ time: now });
      await owner.addInitScript(() => { performance.getEntriesByType = (type) => window.__performance.getEntriesByType(type); });
    }
    if (before) await page.addInitScript(before.fn, before.arg);
    await page.goto(url);
    if (wait) await ready(page);
    return page;
  }

  return {
    server, browser, open, context, errors, foreign,
    clean: async () => { await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {}))); },
    close: async () => { await browser.close(); await server.close().catch(() => {}); },
  };
}

export const ready = (page) => page.waitForSelector('html[data-ready]', { timeout: 10000 });
export const reload = async (page) => { await page.reload(); await ready(page); await settle(page); };
export const settle = (page) => page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))); }));

/** ما هو محفوظ على القرص فعلاً، لا ما في ذاكرة التطبيق. */
export const disk = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('mahami');
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result;
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names);
    const out = {};
    for (const n of names) tx.objectStore(n).getAll().onsuccess = (e) => { out[n] = e.target.result; };
    tx.oncomplete = () => { db.close(); resolve(out); };
  };
}));
export const saved = async (page, title) => (await disk(page)).tasks.filter((x) => x.title === title);
export const rev = async (page) => (await disk(page)).meta.find((m) => m.id === 'rev').value;

/** يحفظ تفضيلات بعملية التطبيق نفسها. الاختيار من شاشة الإعدادات يختبره i18n.mjs. */
export const prefer = async (page, fields) => {
  await page.evaluate(async (f) => {
    const [{ app }, O] = await Promise.all(['js/ui/ctx.js', 'js/app/organize.js'].map((p) => import(new URL(p, document.baseURI).href)));
    await app.run((t) => O.setPrefs(t, f));
  }, fields);
  await settle(page);
};

/** تجهيز بيانات تجريبية بعمليات التطبيق نفسها. rows: { title, date, col, label:[اسم,لون], project, steps:[منجز,كل], ... } */
export async function seed(page, rows) {
  const ids = await page.evaluate(async (list) => {
    const load = (p) => import(new URL(p, document.baseURI).href);
    const [{ app }, T, O] = await Promise.all(['js/ui/ctx.js', 'js/app/tasks.js', 'js/app/organize.js'].map(load));
    const { value } = await app.store.mutate((t) => list.map(({ label, project, col = 'todo', steps, ...x }) => {
      const labels = (label ? (Array.isArray(label[0]) ? label : [label]) : []).map(([name, color]) => O.saveTag(t, 'labels', { name, color }).id);
      const projectId = project ? O.saveTag(t, 'projects', { name: project, color: 'blue' }).id : null;
      const checklist = steps ? Array.from({ length: steps[1] }, (_, i) => ({ id: crypto.randomUUID(), text: `خطوة ${i + 1}`, done: i < steps[0] })) : [];
      return T.addTask(t, { ...x, columnId: col, labels, projectId, checklist }).id;
    }));
    return value;
  }, rows);
  await settle(page);
  return ids;
}

export const DESIGN = [
  { title: 'ترتيب الملفات', date: TUE, col: 'later', label: ['تنظيم', 'red'], estimate: 15 },
  { title: 'شراء دفتر جديد', date: TUE, col: 'later', label: ['مشتريات', 'brown'], estimate: 10 },
  { title: 'مراجعة المحاضرة', date: TUE, col: 'todo', label: ['دراسة', 'purple'], estimate: 45 },
  { title: 'تصميم الواجهة', date: TUE, col: 'todo', label: ['مشروع', 'blue'] },
  { title: 'كتابة التقرير', date: TUE, col: 'doing', steps: [2, 4] },
  { title: 'إرسال البريد', date: TUE, col: 'done', label: ['مراسلات', 'green'], estimate: 5 },
  { title: 'دفع الفاتورة', date: TUE, col: 'done', label: ['مالية', 'purple'], estimate: 5 },
];
export const AROUND = [
  { title: 'اتصال', date: '2026-11-08' }, { title: 'موعد', date: MON, label: ['مواعيد', 'amber'] },
  { title: 'قراءة الفصل', date: WED, label: ['دراسة', 'purple'] }, { title: 'رياضة', date: '2026-11-13', label: ['صحة', 'mint'] },
  { title: 'زيارة', date: '2026-11-14', label: [['دراسة', 'purple'], ['مواعيد', 'amber']] },
];

export const card = (page, title) => page.locator('#main article.card', { has: page.locator('.card-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
export const lane = (page, id) => page.locator(`[data-lane="${id}"]`);
export const titles = (page, id) => page.locator(`[data-lane="${id}"] [data-card] .card-title`).allTextContents();
export const board = async (page) => Object.fromEntries(await Promise.all(['later', 'todo', 'doing', 'done'].map(async (c) => [c, await titles(page, c)])));
export const dayCell = (page, key) => page.locator(`[data-drop-day="${key}"]`);
export const heading = (page) => page.locator('#main h1').textContent();
export const btn = (page, name, exact = true) => page.getByRole('button', { name, exact });
export const press = async (page, name, exact = true) => { await btn(page, name, exact).click(); await settle(page); };
export const goDay = async (page, key) => { await dayCell(page, key).click(); await settle(page); };
export const topDialog = (page) => page.locator('dialog[open]').last();

export async function center(locator) {
  const box = await locator.boundingBox();
  assert.ok(box, 'العنصر غير ظاهر');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** سحب بالفأرة إلى نقطة أو عنصر. hold يبقي البطاقة مرفوعة. */
export async function drag(page, from, to, { hold = false, by = 'grip' } = {}) {
  const a = await center(by === 'grip' ? from.locator('.grip') : from.locator('.card-title'));
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 8, a.y + 8, { steps: 2 });
  await settle(page);
  const b = typeof to === 'function' ? await to() : 'x' in to ? to : await center(to);
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await settle(page);
  if (hold) return;
  await page.mouse.up();
  await saves(page);
}

/** ينتظر تحقق شرط غير متزامن. waitForFunction لا تنتظر الوعود: تعد الوعد نفسه نجاحًا فتعود فورًا. */
export const until = async (page, condition, arg) => {
  for (let i = 0; i < 100; i++) { if (await page.evaluate(condition, arg)) return; await page.waitForTimeout(100); }
  assert.fail(`لم يتحقق الشرط خلال ١٠ ثوانٍ: ${condition}`);
};

/** ينتظر اكتمال كل ما في طابور الحفظ. */
export const saves = async (page) => {
  await settle(page);
  await page.evaluate(async () => { const { app } = await import(new URL('js/ui/ctx.js', document.baseURI).href); for (let i = 0; i < 3; i++) { await app.store.queue; await new Promise((r) => { setTimeout(r, 10); }); } });
  await settle(page);
};

/** نقطة فوق بطاقة أو تحتها أو داخل عمود فارغ. */
export const above = (page, title) => async () => { const { x, box } = await center(card(page, title)); return { x, y: box.y + 6 }; };
export const below = (page, title) => async () => { const { x, box } = await center(card(page, title)); return { x, y: box.y + box.height - 4 }; };
export const inside = (page, col) => async () => { const { x, box } = await center(page.locator(`[data-list="${col}"]`)); return { x, y: box.y + Math.min(80, box.height / 2) }; };

export const toasts = async (page) => (await page.locator('.toast-text').allTextContents()).join(' | ');
export const toastDo = async (page, label) => { await page.locator('.toast-btn', { hasText: label }).last().click(); await saves(page); };
export const pick = async (page, key) => { // منتقي التاريخ: ينتقل بالأزرار إلى الشهر المطلوب ثم يختار اليوم
  const picker = page.locator('dialog.picker[open]');
  const [y, m] = key.split('-').map(Number);
  for (let guard = 0; guard < 40; guard++) {
    const year = Number((await picker.locator('.year output').textContent()).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660));
    if (year === y) break;
    await picker.locator('.year button').nth(year < y ? 1 : 0).click();
  }
  await picker.locator('.pick-head select').selectOption(String(m));
  await picker.locator(`[data-key="${key}"]`).click();
  await saves(page);
};
export const choose = async (page, label) => { await page.locator('dialog.menu[open] .menu-item', { hasText: label }).first().click(); await saves(page); };
export const cardMenu = async (page, title, item) => { await card(page, title).locator('.grip').click(); await choose(page, item); };
export const answer = async (page, label) => { await topDialog(page).getByRole('button', { name: label, exact: true }).click(); await saves(page); };

/** نص المفتاح ثم Enter في حقل الإضافة السريعة لعمود. */
export async function quickAdd(page, col, ...list) {
  await page.locator(`[data-focus="add-${col}"]`).click();
  for (const title of list) { await page.locator('.quick-input').fill(title); await page.keyboard.press('Enter'); await saves(page); }
  await page.keyboard.press('Escape');
  await settle(page);
}

export const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
export const eq = (actual, expected, message) => assert.deepEqual(actual, expected, message);
