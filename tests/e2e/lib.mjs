// أدوات اختبارات المتصفح. تعمل في سياق متصفح معزول، ولا تلمس بيانات المستخدم الحقيقية.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { serve } from './server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// MAHAMI_PLAYWRIGHT: مجلد يحتوي node_modules إن لم تُثبَّت الحزمة هنا
const require = createRequire(join(process.env.MAHAMI_PLAYWRIGHT ?? here, 'x.js'));
export const { chromium, devices } = require('playwright-core');
export const OUT = process.env.MAHAMI_OUT ?? join(here, 'out');
mkdirSync(OUT, { recursive: true });
export { assert };

export const TUE = '2026-11-10';
export const WED = '2026-11-11';
export const THU = '2026-11-12';
export const NOON = new Date(2026, 10, 10, 12, 0, 0);

export async function start(options = {}) {
  const server = options.server ?? await serve();
  const browser = await chromium.launch({ channel: process.env.MAHAMI_BROWSER ?? 'msedge', args: ['--lang=ar'] });
  const errors = [];

  async function open({ now = NOON, width = 1586, height = 992, mobile = false, context = null, url = server.url, before = null, sw = 'allow', wait = true } = {}) {
    const ctx = context ?? await browser.newContext({
      viewport: { width, height }, locale: 'ar', acceptDownloads: true, serviceWorkers: sw, reducedMotion: options.motion ? 'no-preference' : 'reduce',
      ...(mobile && { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${e.stack}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`console: ${m.text()}`); });
    if (now) await page.clock.install({ time: now });
    if (before) await page.addInitScript(before.fn, before.arg);
    await page.goto(url);
    if (wait) await ready(page);
    return page;
  }

  return { server, browser, open, errors, close: async () => { await browser.close(); if (!options.server) await server.close(); } };
}

export const ready = (page) => page.waitForSelector('html[data-ready]', { timeout: 10000 });

/** حالة التخزين من القرص مباشرة، لا من ذاكرة التطبيق. */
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

/** ينفّذ دالة على وحدات التطبيق نفسها داخل الصفحة. */
export const inApp = (page, fn, arg) => page.evaluate(async ([src, a]) => {
  const at = (p) => import(new URL(p, document.baseURI).href);
  const [{ app }, T, C, O, S] = await Promise.all(['js/ui/ctx.js', 'js/app/tasks.js', 'js/app/columns.js', 'js/app/organize.js', 'js/app/series.js'].map(at));
  // eslint-disable-next-line no-new-func
  return (0, eval)(`(${src})`)({ app, T, C, O, S }, a);
}, [fn.toString(), arg]);

/** مهام تجريبية معزولة. rows: { title, date, col, label:[اسم,لون], ... } */
export async function seed(page, rows) {
  return page.evaluate(async (list) => {
    const at = (p) => import(new URL(p, document.baseURI).href);
    const [{ app }, T, O] = await Promise.all(['js/ui/ctx.js', 'js/app/tasks.js', 'js/app/organize.js'].map(at));
    const { value } = await app.store.mutate((t) => list.map(({ label, project, col = 'todo', steps, ...x }) => {
      const labels = (label ? (Array.isArray(label[0]) ? label : [label]) : []).map(([name, color]) => O.saveTag(t, 'labels', { name, color }).id);
      const projectId = project ? O.saveTag(t, 'projects', { name: project, color: 'blue' }).id : null;
      const checklist = steps ? Array.from({ length: steps[1] }, (_, i) => ({ id: `s${i}-${Math.random()}`, text: `خطوة ${i + 1}`, done: i < steps[0] })) : [];
      return T.addTask(t, { ...x, columnId: col, labels, projectId, checklist }).id;
    }));
    return value;
  }, rows);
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

export const card = (page, title) => page.locator('[data-card]', { has: page.locator('.card-title', { hasText: title }) });
export const lane = (page, id) => page.locator(`[data-lane="${id}"]`);
export const titles = (page, id) => page.locator(`[data-lane="${id}"] .card-title`).allTextContents();
export const day = (page, key) => page.locator(`[data-drop-day="${key}"]`);
export const settle = (page) => page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))); }));

export async function center(locator) {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** سحب بالفأرة. to: نقطة أو عنصر. hold يبقي البطاقة مرفوعة. */
export async function drag(page, from, to, { hold = false, grip = true } = {}) {
  const a = await center(grip ? from.locator('.grip') : from.locator('.card-title'));
  const b = 'x' in to ? to : await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 8, a.y + 8, { steps: 2 });
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await settle(page);
  if (!hold) { await page.mouse.up(); await settle(page); await settle(page); }
}

export const toastText = async (page) => (await page.locator('.toast-text').allTextContents()).join(' | ');
export const toastAction = (page, label) => page.locator('.toast-btn', { hasText: label }).last().click();
export const pick = async (page, key) => { await page.locator(`.picker [data-key="${key}"]`).click(); await settle(page); };
export const menu = async (page, title, item) => {
  await card(page, title).locator('.grip').click();
  await page.locator('.menu-item', { hasText: item }).first().click();
  await settle(page);
};
