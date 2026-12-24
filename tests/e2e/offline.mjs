import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { answer, assert, at, board, btn, card, cardMenu, choose, dayCell, DESIGN, disk, drag, eq, goDay, heading, inside, OUT, pick, press, quickAdd, ready, reload, saved, saves, say, seed, settle, titles, toastDo, toasts, topDialog, TUE, until, WED } from './lib.mjs';
import { ROOT, serve } from './server.mjs';

const SITE = ['index.html', 'manifest.json', 'service-worker.js', 'mahami-cards-180.png', 'mahami-cards-192.png', 'mahami-cards-512.png', 'mahami-cards-512-maskable.png', 'css', 'fonts', 'js', 'tools'];
const RELEASED = '40745a3b819af2acb09abe2e5519ffcedf0e60e9'; // الإصدار المنشور قبل V2
const folder = (name) => { const dir = join(OUT, 'sites', `${name}-${process.pid}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); return dir; };

/** نسخة كاملة من الموقع المنشور، مع تعديل اختياري ثم توليد بصماتها كما في النشر. */
function build(name, edits = {}) {
  const dir = folder(name);
  for (const f of SITE) cpSync(join(ROOT, f), join(dir, f), { recursive: true });
  for (const [file, change] of Object.entries(edits)) writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8')));
  execFileSync(process.execPath, [join(dir, 'tools', 'precache.mjs')]);
  return dir;
}
function released() {
  const dir = folder('released');
  for (const f of ['index.html', 'manifest.json', 'service-worker.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) writeFileSync(join(dir, f), execFileSync('git', ['show', `${RELEASED}:${f}`], { cwd: ROOT, maxBuffer: 1 << 24 }));
  return dir;
}

/** خادم مستقل لكل اختبار، يمكن إطفاؤه وتبديل ما ينشره. */
async function site(context, root) {
  const server = await serve({ root });
  const ctx = await context({ sw: 'allow', home: server.url });
  return { server, ctx, publish: (dir) => { server.root = dir; server.override = null; } };
}
const offlineReady = async (page) => { await until(page, async () => { const reg = await navigator.serviceWorker.getRegistration(); return reg?.active?.state === 'activated' && !!navigator.serviceWorker.controller; }); };
const stores = (page) => page.evaluate(() => caches.keys());
const version = (dir) => readFileSync(join(dir, 'service-worker.js'), 'utf8').match(/VERSION = '(\w+)'/)?.[1];
const askUpdate = async (page) => { await btn(page, 'الإعدادات').click(); await topDialog(page).getByRole('button', { name: 'التحقق من تحديث' }).click(); };
const download = async (page, act) => { const [file] = await Promise.all([page.waitForEvent('download'), act()]); return readFile(await file.path(), 'utf8'); };

export default {
  '16 وضع الطيران: إعادة الفتح وكل العمليات والخادم مطفأ': async ({ context, open }) => {
    const { server, ctx } = await site(context, ROOT);
    let page = await open({ ctx, url: server.url });
    await offlineReady(page);
    await btn(page, 'الإعدادات').click();
    await page.waitForFunction(() => /جاهز للعمل دون اتصال/.test(document.querySelector('.status-line')?.textContent));
    await page.keyboard.press('Escape');
    await seed(page, DESIGN);
    const requests = server.log.map((r) => r.method);
    assert.ok(requests.every((m) => m === 'GET'), 'ملفات ثابتة فقط');
    const before = server.log.length;

    await ctx.setOffline(true);
    await server.close(); // لا خادم على الإطلاق
    await page.close();
    page = await open({ ctx, url: server.url });
    eq(await board(page), { later: ['ترتيب الملفات', 'شراء دفتر جديد'], todo: ['مراجعة المحاضرة', 'تصميم الواجهة'], doing: ['كتابة التقرير'], done: ['إرسال البريد', 'دفع الفاتورة'] });
    ok(await page.evaluate(async () => { await document.fonts.load("600 20px 'Readex Pro'", 'مهامي'); return document.fonts.check("600 20px 'Readex Pro'", 'مهامي'); }), 'الخط من الجهاز');
    // إضافة وتعديل وسحب
    await quickAdd(page, 'todo', 'كُتبت دون اتصال');
    await drag(page, card(page, 'تصميم الواجهة'), inside(page, 'doing'));
    await drag(page, card(page, 'مراجعة المحاضرة'), dayCell(page, WED));
    await card(page, 'كُتبت دون اتصال').locator('.card-title').click();
    await topDialog(page).getByLabel('الوصف').fill('وصف دون اتصال');
    await topDialog(page).getByRole('button', { name: 'يومي' }).click();
    await answer(page, 'حفظ');
    // نسخ متكررة ليوم آخر
    await goDay(page, WED);
    eq(await titles(page, 'todo'), ['مراجعة المحاضرة', 'كُتبت دون اتصال']);
    eq(await titles(page, 'later'), ['ترتيب الملفات', 'شراء دفتر جديد']);
    // التقويم والبحث
    await page.locator('[data-focus="tab-calendar"]').click();
    await settle(page);
    eq(await heading(page), 'نوفمبر ٢٠٢٦');
    await btn(page, 'البحث').click();
    await page.getByLabel('نص البحث').fill('وصف دون اتصال');
    await settle(page);
    assert.ok(await page.locator('.results .card').count() >= 1);
    // تصدير ثم استعادة
    await btn(page, 'الإعدادات').click();
    const text = await download(page, () => topDialog(page).getByRole('button', { name: 'تنزيل نسخة احتياطية' }).click());
    const count = JSON.parse(text).data.tasks.length;
    await topDialog(page).locator('[data-role="import"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await saves(page);
    await topDialog(page).getByRole('radio', { name: /استبدال كل بياناتي/ }).check();
    await answer(page, 'استبدال البيانات');
    await answer(page, 'استبدال دون نسخة');
    assert.match(await toasts(page), /استُعيدت/);
    await page.keyboard.press('Escape');
    // إعادة تحميل دون اتصال، ثم فحص التحديث لا يكسر شيئاً
    await reload(page);
    eq((await disk(page)).tasks.length, count);
    await askUpdate(page);
    await page.waitForFunction(() => /تعذّر التحقق من التحديث/.test(document.querySelector('#toasts')?.textContent));
    eq(server.log.length, before, 'لم يُرسل أي طلب');
    await ctx.setOffline(false);
    await reload(page);
    eq([(await saved(page, 'كُتبت دون اتصال'))[0].description, (await saved(page, 'تصميم الواجهة'))[0].columnId, (await saved(page, 'مراجعة المحاضرة'))[0].date], ['وصف دون اتصال', 'doing', WED], 'التغييرات باقية بعد عودة الاتصال');
    return `كل الطلبات GET لملفات ثابتة (${requests.length})، وصفر طلبات أثناء العمل دون اتصال والخادم مطفأ`;
  },

  '16ب اللغتان دون اتصال، والتحديث من الواجهة الإنجليزية': async ({ context, open }) => {
    const v1 = build('lang1');
    const v2 = build('lang2', { 'css/app.css': (s) => `${s}\n/* v2 */\n` });
    const { server, ctx, publish } = await site(context, v1);
    let page = await open({ ctx, url: server.url });
    await offlineReady(page);
    await seed(page, DESIGN);
    const stage = await board(page);
    await ctx.setOffline(true);
    const before = server.log.length;
    await page.close();
    // كل لغة تُختار وتُفتح من جديد دون اتصال
    const opened = async (lang) => {
      eq(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]), lang === 'en' ? ['en', 'ltr'] : ['ar', 'rtl']);
      eq([await heading(page), await board(page)], [lang === 'en' ? 'Tuesday, November 10' : 'الثلاثاء، ١٠ نوفمبر', stage]);
      ok(await page.evaluate(async (text) => { await document.fonts.load("600 20px 'Readex Pro'", text); return document.fonts.check("600 20px 'Readex Pro'", text); }, lang === 'en' ? 'Tasks' : 'مهام'), 'الخط من الجهاز');
    };
    page = await open({ ctx, url: server.url });
    let now = 'ar';
    for (const lang of ['en', 'ar', 'en']) {
      await btn(page, say(now)('nav.settings')).click();
      await page.locator(`[data-key="pick-language"] input[value="${lang}"]`).check();
      await saves(page);
      now = lang;
      await topDialog(page).getByText(say(lang)('offline.ready')).waitFor();
      await page.close();
      page = await open({ ctx, url: server.url });
      await opened(lang);
    }
    await quickAdd(page, 'todo', 'Added offline');
    // محاكاة انقطاع الشبكة لا تشمل فحص المتصفح نفسه لملف عامل الخدمة. اختبار ١٦ يطفئ الخادم كليًا
    eq(server.log.slice(before).filter((r) => !r.path.endsWith('/service-worker.js')), [], 'لم يُطلب أي ملف من التطبيق');
    // تحديث يُعرض ويُثبَّت بالإنجليزية، واللغة والبيانات باقية
    await ctx.setOffline(false);
    publish(v2);
    await btn(page, 'Settings').click();
    await topDialog(page).getByRole('button', { name: 'Check for updates' }).click();
    await page.keyboard.press('Escape');
    await page.waitForSelector('.notice >> text=An update is available');
    await Promise.all([page.waitForEvent('load'), btn(page, 'Update now').click()]);
    await ready(page);
    await settle(page);
    await until(page, async (name) => { const k = await caches.keys(); return k.length === 1 && k[0] === name; }, `mahami-${version(v2)}`);
    eq([await heading(page), (await titles(page, 'todo')).at(-1)], ['Tuesday, November 10', 'Added offline']);
    await ctx.setOffline(true);
    await server.close();
    await reload(page);
    eq([await heading(page), (await titles(page, 'todo')).at(-1)], ['Tuesday, November 10', 'Added offline'], 'الإصدار الجديد يعمل بالإنجليزية والخادم مطفأ');
  },

  '17 تحديث فاشل ثم إصدار سليم': async ({ context, open }) => {
    const v1 = build('v1');
    const v2 = build('v2', { 'index.html': (s) => s.replace('<title>مهامي</title>', '<title>مهامي ٢</title>') });
    const { server, ctx, publish } = await site(context, v1);
    let page = await open({ ctx, url: server.url });
    await offlineReady(page);
    await quickAdd(page, 'todo', 'قبل التحديث');
    // إصدار جديد ملفّ منه مفقود
    publish(v2);
    server.override = (file) => (file === '/js/ui/drag.js' ? { status: 404, type: 'text/html', body: '<h1>404</h1>' } : null);
    await askUpdate(page);
    await until(page, async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing; });
    await until(page, async () => (await caches.keys()).length === 1);
    await page.waitForTimeout(900); // لا يعود مخزن ناقص بعد التنظيف
    await page.keyboard.press('Escape');
    eq(await stores(page), [`mahami-${version(v1)}`], 'المخزن السليم وحده باقٍ');
    eq(await page.locator('.notice').count(), 0, 'لا يُعرض تحديث ناقص');
    // صفحة 404 لكل شيء، ثم دون اتصال: الواجهة السابقة تعمل
    server.override = () => ({ status: 404, type: 'text/html', body: '<h1>404: File not found</h1>' });
    await reload(page);
    eq([await page.title(), await titles(page, 'todo')], ['مهامي', ['قبل التحديث']]);
    await ctx.setOffline(true);
    await reload(page);
    eq([await page.title(), await titles(page, 'todo')], ['مهامي', ['قبل التحديث']]);
    await ctx.setOffline(false);
    // إصدار سليم أثناء وجود مسودتين: عنوان لم يُضف، وتفاصيل لم تُحفظ
    server.override = null;
    const other = await open({ ctx, url: server.url });
    await page.bringToFront();
    await askUpdate(page);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.notice >> text=تحديث متاح');
    eq(await page.title(), 'مهامي', 'لا يُعاد التحميل دون موافقة');
    await goDay(page, WED);
    await card(other, 'قبل التحديث').locator('.card-title').click();
    await page.locator('[data-focus="add-doing"]').click();
    await page.keyboard.type('مسودة لم تُضف');
    await topDialog(other).getByLabel('الوصف').fill('وصف لم يُحفظ');
    await Promise.all([page.waitForEvent('load'), btn(page, 'تحديث الآن').click()]);
    await ready(page);
    await settle(page);
    eq([await page.title(), await heading(page), await page.locator('.quick-input').inputValue()], ['مهامي ٢', 'الأربعاء، ١١ نوفمبر', 'مسودة لم تُضف']);
    assert.match(await toasts(page), /لديك مسودة لم تُحفظ: قبل التحديث/);
    await toastDo(page, 'متابعة التعديل');
    eq(await topDialog(page).getByLabel('الوصف').inputValue(), 'وصف لم يُحفظ');
    await answer(page, 'حفظ');
    await page.locator('.quick-input').focus();
    await page.keyboard.press('Enter');
    await saves(page);
    eq([(await disk(page)).tasks.map((x) => [x.title, x.description, x.date]).sort()], [[['قبل التحديث', 'وصف لم يُحفظ', TUE], ['مسودة لم تُضف', '', WED]].sort()]);
    eq(await stores(page), [`mahami-${version(v2)}`], 'حُذف مخزن الإصدار السابق وحده');
    assert.match(await other.locator('.notice').textContent(), /حُدّث التطبيق في نافذة أخرى/);
    eq(await topDialog(other).getByLabel('الوصف').inputValue(), 'وصف لم يُحفظ', 'النافذة الأخرى لا تُعاد قسرًا');
    await ctx.setOffline(true);
    await server.close();
    await reload(page);
    eq(await page.title(), 'مهامي ٢', 'الإصدار الجديد يعمل دون اتصال');
  },

  '17ب الترقية من الإصدار المنشور ثم التراجع عنه': async ({ context, open }) => {
    const old = released();
    const next = build('next');
    const { server, ctx, publish } = await site(context, old);
    let page = await ctx.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(server.url);
    for (const text of ['أولى', 'ثانية "بين اقتباس"', 'ثالثة with English']) { await page.locator('#taskInput').fill(text); await page.keyboard.press('Enter'); }
    await page.locator('#taskList li', { hasText: 'ثانية' }).locator('.check').click();
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const source = await page.evaluate(() => localStorage.getItem('todoTasks'));
    eq(JSON.parse(source).length, 3);
    eq(await stores(page), ['todo-cache-v4']);
    await page.close();

    // نشر V2: أول فتح عادي بعد انتهاء مهلة GitHub Pages (١٠ دقائق) يصل إليه، ثم يحل عامله محل القديم
    const tenMinutesLater = async () => { const p = await ctx.newPage(); await (await ctx.newCDPSession(p)).send('Network.clearBrowserCache'); await p.close(); };
    publish(next);
    await tenMinutesLater();
    page = await open({ ctx, url: server.url });
    assert.match(await topDialog(page).textContent(), /استيراد قائمتك السابقة/);
    await answer(page, 'استيراد ٣ مهام');
    const order = JSON.parse(source).filter((x) => !x.done).map((x) => x.text);
    eq([await titles(page, 'todo'), await titles(page, 'done')], [order, ['ثانية "بين اقتباس"']]);
    await until(page, async (name) => { const k = await caches.keys(); return k.length === 1 && k[0] === name; }, `mahami-${version(next)}`);
    await quickAdd(page, 'todo', 'أضيفت في V2');
    const data = async (p) => { const d = await disk(p); return d.tasks.map((x) => [x.id, x.title, x.columnId]).sort(); };
    const before = await data(page);
    await ctx.setOffline(true);
    await reload(page);
    eq(await data(page), before, 'يعمل دون اتصال بعد الترقية مباشرة');
    await ctx.setOffline(false);

    // التراجع: إعادة نشر الإصدار السابق
    publish(old);
    await tenMinutesLater();
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await until(page, async () => (await caches.keys()).includes('todo-cache-v4'));
    await page.close();
    page = await ctx.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#taskList li');
    eq((await page.locator('#taskList li').count()), 3, 'القائمة القديمة كما كانت');
    eq(await page.evaluate(() => localStorage.getItem('todoTasks')), source);
    eq(await data(page), before, 'بيانات V2 باقية أثناء التراجع');
    await page.close();
    // العودة إلى V2
    publish(next);
    await tenMinutesLater();
    page = await open({ ctx, url: server.url });
    eq(await data(page), before);
    eq(await page.locator('dialog[open]').count(), 0, 'لا يُعرض الاستيراد من جديد');
    return 'شُغّل الإصدار المنشور 40745a3 نفسه، ثم V2، ثم التراجع، ثم العودة';
  },
};

function ok(value, message) { assert.ok(value, message); }
