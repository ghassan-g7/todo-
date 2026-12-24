// اللغة والاتجاه والمظهر: التبديل والحفظ والسحب والتقويم والمحتوى المختلط والنسخ الاحتياطية، في اللغتين.
import { readFile } from 'node:fs/promises';
import { above, answer, AROUND, assert, below, board, btn, card, cardMenu, center, choose, dayCell, DESIGN, disk, drag, eq, goDay, heading, inside, lane, pick, prefer, press, quickAdd, ready, reload, saved, saves, say, seed, settle, shot, titles, toastDo, toasts, topDialog, THU, TUE, WED } from './lib.mjs';
import { closeAll, hush, scenes } from './layout.mjs';

const LANGS = ['ar', 'en'];
const looks = (page) => page.evaluate(() => { const { lang, dir, dataset } = document.documentElement; return [lang, dir, dataset.theme]; });
const setup = async (page, lang = 'ar') => { await btn(page, say(lang)('nav.settings')).click(); await settle(page); };
/** اختيار حقيقي من بطاقات الإعدادات. */
const choosePref = async (page, group, value) => { await page.locator(`[data-key="pick-${group}"] input[value="${value}"]`).check(); await saves(page); };
const chosen = (page, group) => page.locator(`[data-key="pick-${group}"] input:checked`).getAttribute('value');
const prefs = async (page) => (await disk(page)).meta.find((m) => m.id === 'prefs');
/** كل المحفوظ عدا التفضيلات وعدّاد الحفظ. */
const content = async (page) => { const d = await disk(page); return JSON.stringify({ ...d, meta: d.meta.filter((m) => !['prefs', 'rev'].includes(m.id)) }); };
const systemLanguage = async (page, tag) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setUserAgentOverride', { userAgent: await page.evaluate(() => navigator.userAgent), acceptLanguage: tag });
  await page.evaluate(() => window.dispatchEvent(new Event('languagechange')));
  await settle(page);
};
const download = async (page, act) => { const [file] = await Promise.all([page.waitForEvent('download'), act()]); return readFile(await file.path(), 'utf8'); };
const restore = async (page, text) => { await topDialog(page).locator('[data-role="import"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await saves(page); };
const leftOf = async (locator) => (await center(locator)).box.x;

/** يراقب كل نص واسم يظهر على الشاشة، حتى العابر منه، ويسجّل ما ليس بلغة الواجهة. */
const watch = {
  fn: () => {
    window.__stray = new Set();
    const ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-description', 'aria-valuetext'];
    const strange = (text) => {
      const plain = text.replace(/JSON|JPEG|PNG|WebP|https|Enter/g, '');
      return /undefined|NaN|\[object|\{\w+\}|\b[a-z]+\.[a-z]+[A-Z]?\w*\b/.test(text) || (document.documentElement.lang === 'en' ? /[\u0600-\u06FF]/ : /[A-Za-z]/).test(plain);
    };
    const look = (node) => {
      if (node.nodeType === 3) { const p = node.parentElement; if (p && !p.closest('script, style, noscript, [data-user]') && !p.closest(`[lang]:not(html)`) && strange(node.textContent)) window.__stray.add(node.textContent.trim()); return; }
      if (node.nodeType !== 1) return;
      for (const a of ATTRS) if (node.hasAttribute(a) && strange(node.getAttribute(a))) window.__stray.add(`${a}: ${node.getAttribute(a)}`);
      for (const child of node.childNodes) look(child);
    };
    new MutationObserver((list) => { for (const m of list) { if (m.type === 'childList') m.addedNodes.forEach(look); else look(m.target); } })
      .observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    window.__scan = () => { look(document.documentElement); return [...window.__stray]; };
  },
};

const ENGLISH = {
  task: 'Design the homepage', long: 'Review the final contract with the legal team before sending it to the client on Thursday morning', find: 'review',
  rows: [
    { title: 'Tidy up files', date: TUE, col: 'later', label: ['Admin', 'red'], estimate: 15 }, { title: 'Buy a notebook', date: TUE, col: 'later', label: ['Shopping', 'brown'], estimate: 60 },
    { title: 'Review lecture', date: TUE, label: ['Study', 'purple'], estimate: 95 }, { title: 'Design the homepage', date: TUE, project: 'Launch', priority: 'high' },
    { title: 'Write the report', date: TUE, col: 'doing', steps: [2, 4], due: { date: TUE, time: '09:30' } }, { title: 'Send email', date: TUE, col: 'done' },
    { title: 'Review the final contract with the legal team before sending it to the client on Thursday morning', date: TUE, priority: 'medium', due: { date: THU, time: null }, description: 'Notes' },
    { title: 'Read a chapter', date: WED }, { title: 'An idea', date: null },
  ],
};
const ARABIC = { rows: [...DESIGN.map((x) => (x.title === 'مراجعة المحاضرة' ? { ...x, priority: 'high', due: { date: TUE, time: '09:30' }, estimate: 95, project: 'الإطلاق' } : x)), ...AROUND, { title: 'فكرة', date: null }], long: 'مراجعة المحاضرة' };

/** يمر على كل الشاشات والحوارات ثم على العمليات التي تعرض تنبيهات وأسئلة. */
async function tour(page, lang, { rows, ...names }) {
  const t = say(lang);
  const task = names.task ?? 'تصميم الواجهة';
  await seed(page, rows);
  for (const go of Object.values(scenes(page, t, names))) { await closeAll(page); await go(); }
  await closeAll(page);
  await page.locator('[data-focus="tab-board"], [data-focus="nav-board"]').locator('visible=true').click();
  await settle(page);
  const step = async (item, title = task) => { await hush(page); await cardMenu(page, title, t(item)); };
  // نقل ونسخ وتثبيت وإنجاز وقالب وتركيز
  await step('card.toDate'); await pick(page, WED); await toastDo(page, t('common.undo'));
  await step('card.toColumn'); await choose(page, t('column.doing'));
  await step('card.pin'); await step('card.unpin');
  await card(page, task).locator('.check').click(); await saves(page);
  await step('card.toDate'); await pick(page, WED); await answer(page, t('move.doneCopy'));
  await step('card.template'); await answer(page, t('common.save'));
  await step('card.focus', rows[0].title); await answer(page, t('focus.start'));
  await btn(page, t('focus.pause')).click(); await saves(page);
  await btn(page, t('focus.end')).click(); await saves(page);
  // أيام أخرى، وسجل الحركة، والحالة الفارغة
  await hush(page);
  await step('card.toDate', rows[0].title); await pick(page, WED);
  eq((await saved(page, rows[0].title))[0].columnId, 'todo');
  await step('card.toDate', rows[2].title); await pick(page, WED);
  await page.locator('.moved-head').click(); await settle(page);
  await goDay(page, '2026-11-12');
  await goDay(page, TUE);
  // الأعمدة: طي ونسخ وإضافة وحذف
  const column = async (item, id = 'later') => { await hush(page); await page.locator(`[data-focus="lane-${id}"]`).click(); await settle(page); await choose(page, t(item)); };
  await column('lane.copy');
  await column('sort.due', 'todo');
  await column('lane.collapse', 'todo');
  await column('lane.delete', 'doing');
  assert.match(await topDialog(page).textContent(), new RegExp(t('column.doing')));
  await answer(page, t('common.cancel'));
  // خطأ إدخال، وحذف نهائي، وتصدير، وملف مرفوض، ومعاينة استعادة
  await page.locator('[data-focus="add-doing"]').click(); await page.keyboard.press('Enter'); await saves(page); await page.keyboard.press('Escape');
  await page.locator('[data-focus="settings"]').click(); await settle(page);
  const file = await download(page, () => btn(page, t('settings.export')).click());
  await restore(page, '{');
  await closeAll(page);
  await page.locator('[data-focus="settings"]').click(); await settle(page);
  const other = JSON.parse(file);
  other.data.tasks[0].title = names.task ? 'Edited elsewhere' : 'عُدّلت في مكان آخر';
  other.data.tasks[0].updatedAt = '2026-11-10T20:00:00.000Z';
  await restore(page, JSON.stringify(other));
  await topDialog(page).locator('input[type="radio"]').nth(0).check(); await settle(page);
  await answer(page, t('backup.mergeGo'));
  await closeAll(page);
  return page.evaluate(() => window.__scan());
}

const mixed = [
  { title: 'Review PR #42 مع الفريق', date: TUE, col: 'todo', label: ['عاجل ASAP', 'red'], project: 'Project X', description: 'سطر عربي\nand an English line' },
  { title: 'تقرير Q4 (النهائي)', date: TUE, col: 'todo', label: ['تقارير', 'blue'], steps: [1, 2] },
  { title: 'Fix bug: “urgent”!', date: TUE, col: 'doing' }, { title: 'مهمة ١٠٠٪ (عاجلة)', date: TUE, col: 'doing' },
];

export default {
  '22 اللغة والمظهر: كل التركيبات والاستقلال والحفظ': async ({ open }) => {
    const page = await open({ scheme: 'light' });
    eq(await looks(page), ['ar', 'rtl', 'dark'], 'مستخدم جديد: العربية والداكنة حتى لو كان جهازه فاتحًا');
    await prefer(page, { accent: 'purple', background: 'ocean', dayView: 'list' });
    await page.evaluate(() => { window.__same = true; });
    let now = 'ar';
    for (const lang of LANGS) {
      for (const theme of ['dark', 'light', 'system']) {
        await setup(page, now);
        const before = await prefs(page);
        await choosePref(page, 'language', lang);
        now = lang;
        eq((await prefs(page)).theme, before.theme, 'اللغة لا تغيّر المظهر');
        await choosePref(page, 'theme', theme);
        const after = await prefs(page);
        eq([after.language, after.theme, after.accent, after.background, after.dayView], [lang, theme, 'purple', 'ocean', 'list'], 'المظهر لا يغيّر اللغة، والبقية محفوظة');
        eq([await chosen(page, 'language'), await chosen(page, 'theme')], [lang, theme]);
        eq(await looks(page), [lang, lang === 'ar' ? 'rtl' : 'ltr', theme === 'system' ? 'light' : theme], `${lang} + ${theme}`);
        eq(await topDialog(page).locator('.dlg-title').textContent(), say(lang)('nav.settings'));
        eq(await page.locator('.choice-name').first().textContent(), 'العربية', 'اسم اللغة بلغتها دائمًا');
        eq(await page.locator('.choice-name').nth(1).textContent(), 'English');
        await page.keyboard.press('Escape');
        await settle(page);
        eq(await heading(page), lang === 'ar' ? 'الثلاثاء، ١٠ نوفمبر' : 'Tuesday, November 10');
        if (theme === 'system') { // يتبع الجهاز لحظة تغيّره، في الاتجاهين
          for (const scheme of ['dark', 'light']) { await page.emulateMedia({ colorScheme: scheme }); await page.waitForFunction((s) => document.documentElement.dataset.theme === s, scheme); }
        }
        eq(await page.evaluate(() => window.__same ?? false), true, 'دون إعادة تحميل');
        const was = await looks(page);
        await reload(page);
        eq(await looks(page), was, 'محفوظ بعد إعادة الفتح');
        eq([await page.locator('html').getAttribute('data-accent'), await page.locator('html').getAttribute('data-bg'), await page.title()], ['purple', 'ocean', say(lang)('app.name')]);
        await page.evaluate(() => { window.__same = true; });
      }
    }
    // إعادة ضبط المظهر لا تمس اللغة
    await setup(page, 'en');
    await btn(page, 'Reset appearance').click();
    await saves(page);
    eq(await looks(page), ['en', 'ltr', 'dark']);
    const p = await prefs(page);
    eq([p.language, p.theme, p.accent, p.background, p.dayView], ['en', 'dark', 'mint', 'plain', 'board']);
    // لوحة المفاتيح: الأسهم تتنقل بين البطاقات
    await page.locator('[data-key="pick-theme"] input:checked').focus();
    await page.keyboard.press('ArrowRight'); await saves(page);
    eq([await chosen(page, 'theme'), await page.evaluate(() => document.activeElement.value)], ['system', 'system'], 'التركيز يبقى بعد إعادة الرسم');
    return 'العربية والإنجليزية × داكنة وفاتحة وتلقائية، مع إعادة فتح بعد كل تركيبة';
  },

  '22ب لغة الجهاز: اكتشاف وتغيّر وعودة': async ({ open }) => {
    for (const [locale, want] of [['ar-EG', 'ar'], ['en-GB', 'en'], ['fr-FR', 'en']]) {
      const page = await open({ locale });
      eq(await looks(page), ['ar', 'rtl', 'dark'], `${locale}: العربية ما لم يختر المستخدم`);
      await setup(page);
      await choosePref(page, 'language', 'system');
      eq((await looks(page))[0], want, locale);
      assert.match(await page.locator('[data-key="language-note"]').textContent(), want === 'ar' ? /العربية/ : /English/);
      await reload(page);
      eq((await looks(page))[0], want, `${locale}: بعد إعادة الفتح`);
      eq((await prefs(page)).language, 'system');
      if (locale === 'en-GB') { // تغيّرت لغة الجهاز والتطبيق مفتوح
        await systemLanguage(page, 'ar-SA');
        eq([(await looks(page)).slice(0, 2), await heading(page)], [['ar', 'rtl'], 'الثلاثاء، ١٠ نوفمبر']);
        await systemLanguage(page, 'de-DE');
        eq([(await looks(page)).slice(0, 2), await heading(page)], [['en', 'ltr'], 'Tuesday, November 10']);
        await prefer(page, { language: 'ar' });
        await systemLanguage(page, 'en-US');
        eq((await looks(page))[0], 'ar', 'الاختيار الصريح لا يتبع الجهاز');
      }
      await page.context().close();
    }
  },

  '22ج لا وميض عند الفتح، والمستخدم السابق يحتفظ بمظهره': async ({ open, context, server }) => {
    const ctx = await context({ scheme: 'dark' });
    let page = await open({ ctx, now: null });
    await prefer(page, { language: 'en', theme: 'light', background: 'sand' });
    await page.close();
    // كل إطار يُرسم قبل وصول الشيفرة وبعدها يُسجَّل، مع تأخير ملفات التطبيق لإطالة لحظة الفتح
    await ctx.addInitScript(() => {
      window.__frames = [];
      const note = () => { const r = document.documentElement; if (document.body) window.__frames.push([r.lang, r.dir, r.dataset.theme, r.dataset.bg, document.title, getComputedStyle(document.body).backgroundColor].join()); requestAnimationFrame(note); };
      requestAnimationFrame(note);
    });
    await ctx.route('**/js/main.js', async (route) => { await new Promise((r) => { setTimeout(r, 600); }); await route.continue(); });
    page = await ctx.newPage();
    await page.goto(server.url, { waitUntil: 'commit' });
    await page.locator('.loading').first().waitFor();
    eq(await page.locator('.loading').first().innerText(), 'Loading your tasks…', 'نص التحميل بلغة المستخدم');
    await ready(page);
    await settle(page);
    const frames = await page.evaluate(() => window.__frames);
    eq([...new Set(frames)], ['en,ltr,light,sand,Mahami,rgb(247, 242, 234)'], 'كل إطار باللغة والمظهر الصحيحين');
    assert.ok(frames.length > 10);
    // مستخدم سابق: تفضيلاته محفوظة بلا لغة
    await page.evaluate(() => new Promise((resolve, reject) => {
      localStorage.setItem('mahami.look', JSON.stringify({ theme: 'light', background: 'sand', accent: 'mint' }));
      const req = indexedDB.open('mahami');
      req.onsuccess = () => {
        const tx = req.result.transaction('meta', 'readwrite');
        const store = tx.objectStore('meta');
        store.get('prefs').onsuccess = (e) => { const old = e.target.result; delete old.language; store.put(old); };
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = reject;
      };
    }));
    await page.close();
    page = await open({ ctx, now: null });
    eq([await looks(page), await page.locator('html').getAttribute('data-bg')], [['ar', 'rtl', 'light'], 'sand'], 'العربية مع مظهره السابق');
    await setup(page);
    eq([await chosen(page, 'language'), await chosen(page, 'theme')], ['ar', 'light']);
    return `${frames.length} إطارًا منذ أول رسم`;
  },

  '22د التبديل الفوري يحفظ العمل الجاري': async ({ open, context }) => {
    const ctx = await context({ width: 840, height: 760 });
    const one = await open({ ctx });
    await seed(one, [...DESIGN, ...AROUND]);
    await one.evaluate(() => { window.__same = true; });
    // يوم آخر وعمود مفتوح للكتابة وتمرير أفقي
    await goDay(one, WED);
    await one.locator('[data-focus="add-todo"]').click();
    await one.locator('.quick-input').fill('لم أُضفها بعد');
    await one.evaluate(() => { document.querySelector('.board').scrollLeft = -60; });
    const scroll = () => one.evaluate(() => Math.round(document.querySelector('.board').scrollLeft));
    const from = await scroll();
    assert.ok(from < -40, 'اللوحة ممررة');
    await setup(one);
    await choosePref(one, 'language', 'en');
    eq(await one.evaluate(() => document.activeElement.value), 'en', 'التركيز يبقى على الاختيار نفسه');
    await one.keyboard.press('Escape');
    await settle(one);
    eq([await heading(one), await one.locator('.quick-input').inputValue(), await scroll()], ['Wednesday, November 11', 'لم أُضفها بعد', -from], 'اليوم والمسودة والتمرير كما كانت');
    await one.keyboard.press('Escape');
    // نافذة ثانية تبدّل اللغة وحوار الأولى مفتوح بمسودة
    await goDay(one, TUE);
    await card(one, 'كتابة التقرير').locator('.card-title').click();
    await topDialog(one).getByLabel('Description').fill('وصف لم يُحفظ and more');
    await topDialog(one).getByLabel('Description').evaluate((n) => { n.setSelectionRange(4, 9); });
    const two = await open({ ctx });
    eq((await looks(two))[0], 'en', 'النافذة الجديدة بالإنجليزية');
    await setup(two, 'en');
    await choosePref(two, 'language', 'ar');
    await one.waitForFunction(() => document.documentElement.lang === 'ar');
    await settle(one);
    const box = topDialog(one).getByLabel('الوصف');
    eq([await box.inputValue(), await box.evaluate((n) => [n === document.activeElement, n.selectionStart, n.selectionEnd])], ['وصف لم يُحفظ and more', [true, 4, 9]], 'النص والمؤشر كما كانا');
    eq(await topDialog(one).locator('.dlg-title').textContent(), 'تفاصيل المهمة');
    await answer(one, 'حفظ');
    eq((await saved(one, 'كتابة التقرير'))[0].description, 'وصف لم يُحفظ and more');
    // تنبيه ظاهر وقائمة مفتوحة يتبدلان في مكانهما
    await cardMenu(one, 'تصميم الواجهة', 'أرشفة');
    assert.match(await toasts(one), /أُرشفت المهمة/);
    await card(one, 'مراجعة المحاضرة').locator('.grip').click();
    await settle(one);
    await choosePref(two, 'language', 'en');
    await one.waitForFunction(() => document.documentElement.lang === 'en');
    await settle(one);
    assert.match(await toasts(one), /Task archived/);
    assert.ok((await one.locator('dialog.menu .menu-item').allTextContents()).includes('Move to date'));
    await one.keyboard.press('Escape');
    // الشاشة والشهر والبحث تبقى
    await one.locator('[data-focus="tab-calendar"]').click();
    await btn(one, 'Next month').click();
    await settle(one);
    await choosePref(two, 'language', 'ar');
    await one.waitForFunction(() => document.documentElement.lang === 'ar');
    await settle(one);
    eq(await heading(one), 'ديسمبر ٢٠٢٦');
    eq(await one.evaluate(() => window.__same), true, 'لم تُحمّل الصفحة من جديد');
  },

  '23 السحب ولوحة المفاتيح من اليسار إلى اليمين ثم العودة': async ({ open }) => {
    const page = await open({ motion: true });
    await seed(page, DESIGN);
    const order = async () => { const xs = await Promise.all(['later', 'todo', 'doing', 'done'].map((c) => leftOf(lane(page, c)))); return xs.every((x, i) => !i || x > xs[i - 1]) ? 'ltr' : xs.every((x, i) => !i || x < xs[i - 1]) ? 'rtl' : 'mixed'; };
    eq(await order(), 'rtl');
    await prefer(page, { language: 'en' });
    eq(await order(), 'ltr', 'الأعمدة من اليسار');
    eq(await board(page), { later: ['ترتيب الملفات', 'شراء دفتر جديد'], todo: ['مراجعة المحاضرة', 'تصميم الواجهة'], doing: ['كتابة التقرير'], done: ['إرسال البريد', 'دفع الفاتورة'] }, 'الترتيب نفسه');
    // بين عمودين، مع صورة السحب ومؤشر الإفلات
    await drag(page, card(page, 'تصميم الواجهة'), below(page, 'كتابة التقرير'), { hold: true });
    const look = await page.evaluate(() => { const g = document.querySelector('.ghost').getBoundingClientRect(); const s = document.querySelector('.drop-slot').getBoundingClientRect(); const m = new DOMMatrix(getComputedStyle(document.querySelector('.ghost')).transform); return { tilt: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI), lane: document.querySelector('.drop-slot').closest('[data-lane]').dataset.lane, near: Math.abs(g.left - s.left) < 260, width: Math.round(s.width) }; });
    eq([look.tilt, look.lane, look.near], [4, 'doing', true], 'الميل نحو جهة القراءة، والمؤشر في عمود الإفلات');
    await shot(page, 'en-drag');
    await page.mouse.up(); await saves(page);
    eq(await titles(page, 'doing'), ['كتابة التقرير', 'تصميم الواجهة']);
    await drag(page, card(page, 'تصميم الواجهة'), above(page, 'كتابة التقرير'));
    eq(await titles(page, 'doing'), ['تصميم الواجهة', 'كتابة التقرير'], 'ترتيب داخل العمود');
    await drag(page, card(page, 'كتابة التقرير'), inside(page, 'done'));
    assert.match(await card(page, 'كتابة التقرير').getAttribute('class'), /done/);
    await toastDo(page, 'Undo');
    eq(await titles(page, 'doing'), ['تصميم الواجهة', 'كتابة التقرير']);
    // إلى يوم، ثم تراجع، ثم بلوحة المفاتيح
    await drag(page, card(page, 'تصميم الواجهة'), dayCell(page, THU));
    assert.match(await toasts(page), /Moved to Thursday/);
    eq((await saved(page, 'تصميم الواجهة'))[0].date, THU);
    await toastDo(page, 'Undo');
    await card(page, 'تصميم الواجهة').locator('.grip').focus();
    await page.keyboard.press('Enter');
    const to = async (label) => { for (let i = 0; i < 20 && (await page.evaluate(() => document.activeElement.textContent)) !== label; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await saves(page); };
    await to('Move to column'); await to('To do');
    eq(await page.locator('#live').textContent(), 'Moved to To do');
    eq(await titles(page, 'todo'), ['مراجعة المحاضرة', 'تصميم الواجهة']);
    await page.keyboard.press('Enter');
    await to('Move to date');
    await page.keyboard.press('ArrowRight'); // اليوم التالي على اليمين في الإنجليزية
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await saves(page);
    eq((await saved(page, 'تصميم الواجهة'))[0].date, WED);
    // العودة إلى العربية: البيانات كما هي والاتجاه معكوس
    const before = await content(page);
    await prefer(page, { language: 'ar' });
    eq([await order(), await content(page)], ['rtl', before]);
    await drag(page, card(page, 'مراجعة المحاضرة'), inside(page, 'later'));
    eq((await titles(page, 'later')).includes('مراجعة المحاضرة'), true);
  },

  '23ب اللمس بالإنجليزية: تمرير الأعمدة وسحبها (محاكاة جوال)': async ({ open }) => {
    const page = await open({ width: 390, height: 844, mobile: true });
    await prefer(page, { language: 'en' });
    await reload(page);
    await seed(page, DESIGN);
    const cdp = await page.context().newCDPSession(page);
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
    const slide = async (a, b, steps = 12) => { for (let i = 1; i <= steps; i++) { await send('touchMove', [[a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps]]); await page.waitForTimeout(16); } };
    const near = (id) => page.waitForFunction((c) => Math.abs(document.querySelector(`[data-lane="${c}"]`).getBoundingClientRect().x) < 24, id);
    /** اللوحة توقفت عن الانزلاق إلى موضعها. */
    const still = async (id) => { const at = () => page.evaluate(() => document.querySelector('.board').scrollLeft); for (let last = null, now = await at(); last !== now; now = await at()) { last = now; await page.waitForTimeout(150); } await near(id); };
    await near('todo'); // يبدأ من عمود اليوم
    // سحب الإصبع إلى اليسار يكشف العمود التالي الواقع يمينًا
    const p = await center(card(page, 'مراجعة المحاضرة').locator('.card-title'));
    await Promise.all([send('touchStart', [[p.x, p.y]]), ...[0.1, 0.2, 0.3].map((k) => send('touchMove', [[p.x - 220 * k, p.y]]))]);
    for (const k of [0.45, 0.6, 0.75, 0.9, 1]) { await send('touchMove', [[p.x - 220 * k, p.y]]); await page.waitForTimeout(16); }
    await send('touchEnd', []);
    await near('doing');
    await still('doing'); // استقر على العمود التالي. القفز أثناء الانزلاق يلغيه المتصفح
    await page.waitForFunction(() => document.querySelectorAll('.stages > span')[2].classList.contains('on'));
    await page.evaluate(() => document.querySelector('[data-lane="todo"]').scrollIntoView({ inline: 'start', behavior: 'instant' }));
    await still('todo');
    // المقبض إلى يوم في الشريط، ثم ضغطة مطوّلة إلى عمود مجاور مع التمرير التلقائي
    let a = await center(card(page, 'مراجعة المحاضرة').locator('.grip'));
    await send('touchStart', [[a.x, a.y]]); await slide(a, await center(dayCell(page, THU))); await page.waitForFunction((day) => document.querySelector('.day.drop-over')?.dataset.dropDay === day, THU); await send('touchEnd', []);
    await saves(page);
    eq((await saved(page, 'مراجعة المحاضرة'))[0].date, THU);
    await still('todo');
    a = await center(card(page, 'تصميم الواجهة').locator('.card-title'));
    await send('touchStart', [[a.x, a.y]]); await page.waitForTimeout(480);
    eq(await page.locator('.ghost').count(), 1);
    await slide(a, { x: 372, y: a.y + 40 });
    await page.waitForFunction(() => document.querySelector('.drop-slot')?.closest('[data-lane]')?.dataset.lane === 'doing', null, { timeout: 5000 });
    await send('touchEnd', []);
    await saves(page);
    eq((await saved(page, 'تصميم الواجهة'))[0].columnId, 'doing', 'الحافة اليمنى تمرر إلى العمود التالي');
    return 'محاكاة جوال 390×844 بلمس عبر بروتوكول المتصفح';
  },

  '24 التقويم والتنقل بين الأيام في الاتجاهين': async ({ open }) => {
    const page = await open();
    await seed(page, [...DESIGN, ...AROUND]);
    for (const lang of LANGS) {
      const t = say(lang);
      const later = lang === 'ar' ? -1 : 1; // جهة المستقبل على الشاشة
      const side = async (prev, next) => Math.sign((await leftOf(next)) - (await leftOf(prev)));
      /** جهة رأس السهم كما تظهر على الشاشة، بعد أي انعكاس. */
      const points = (locator) => locator.locator('svg').evaluate((n) => {
        const path = n.querySelector('path');
        const [from, tip, to] = [0, 0.5, 1].map((k) => path.getPointAtLength(path.getTotalLength() * k).x);
        return Math.sign(tip - (from + to) / 2) * (new DOMMatrix(getComputedStyle(n).transform).a < 0 ? -1 : 1);
      });
      await prefer(page, { language: lang });
      await page.locator('[data-focus="tab-board"]').click(); await settle(page);
      // أيام: الموضع والسهم والنتيجة
      eq([await side(btn(page, t('day.prev')), btn(page, t('day.next'))), await side(dayCell(page, TUE), dayCell(page, WED))], [later, later], `${lang}: التالي في جهة القراءة`);
      eq([await points(btn(page, t('day.next'))), await points(btn(page, t('day.prev')))], [later, -later], `${lang}: السهم يشير إلى جهته`);
      await press(page, t('day.next'));
      eq(await heading(page), lang === 'ar' ? 'الأربعاء، ١١ نوفمبر' : 'Wednesday, November 11');
      await press(page, t('day.prev')); await press(page, t('day.prev'));
      eq(await heading(page), lang === 'ar' ? 'الإثنين، ٩ نوفمبر' : 'Monday, November 9');
      await press(page, t('common.today'));
      // التقويم: شهر وأسبوع
      await page.locator('[data-focus="tab-calendar"]').click(); await settle(page);
      eq([await side(btn(page, t('calendar.prevMonth')), btn(page, t('calendar.nextMonth'))), await side(page.locator(`.month [data-key="${TUE}"]`), page.locator(`.month [data-key="${WED}"]`))], [later, later]);
      eq((await page.locator('.month-dow').allInnerTexts()), lang === 'ar' ? ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
      await press(page, t('calendar.nextMonth')); await press(page, t('calendar.nextMonth'));
      eq(await heading(page), lang === 'ar' ? 'يناير ٢٠٢٧' : 'January 2027');
      await press(page, t('calendar.prevMonth')); await press(page, t('calendar.prevMonth')); await press(page, t('calendar.prevMonth'));
      eq(await heading(page), lang === 'ar' ? 'أكتوبر ٢٠٢٦' : 'October 2026');
      await press(page, t('common.today'));
      await page.locator('.calendar-view .seg button', { hasText: t('calendar.week') }).click(); await settle(page);
      await press(page, t('calendar.nextWeek'));
      assert.match(await heading(page), lang === 'ar' ? /١٥.*٢١ نوفمبر/ : /Nov.*15.*21/);
      await press(page, t('calendar.prevWeek'));
      await page.locator('.calendar-view .seg button', { hasText: t('calendar.month') }).click(); await settle(page);
      // منتقي التاريخ: السهم يتبع اتجاه الشبكة
      await page.locator('[data-focus="tab-board"]').click(); await settle(page);
      await press(page, t('common.today'));
      await press(page, t('day.pick'));
      await page.keyboard.press(lang === 'ar' ? 'ArrowLeft' : 'ArrowRight');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await settle(page);
      eq(await heading(page), lang === 'ar' ? 'الأربعاء، ١٨ نوفمبر' : 'Wednesday, November 18');
      await press(page, t('common.today'));
    }
  },

  '25 محتوى مختلط وأعمدة مخصصة: لا شيء يُترجم أو يتغير': async ({ open }) => {
    const page = await open();
    await seed(page, mixed);
    const names = () => page.locator('.lane-head h2').allTextContents();
    await btn(page, 'خيارات عمود لاحقًا').click(); await choose(page, 'إعادة تسمية');
    await topDialog(page).locator('input').fill('Backlog — أفكار'); await answer(page, 'حفظ');
    await press(page, 'خيارات اليوم'); await choose(page, 'إضافة عمود');
    await topDialog(page).locator('input').fill('مراجعة Review'); await answer(page, 'إضافة');
    await cardMenu(page, 'تقرير Q4 (النهائي)', 'حفظ كقالب'); await answer(page, 'حفظ');
    const ar = await names();
    const before = await content(page);
    const shown = await page.locator('.card-title, .tag').allTextContents();
    for (const lang of ['en', 'ar', 'en']) { await setup(page, lang === 'en' ? 'ar' : 'en'); await choosePref(page, 'language', lang); await page.keyboard.press('Escape'); await settle(page); }
    eq(await content(page), before, 'المحفوظ مطابق حرفًا بحرف: المهام والتواريخ والترتيب والسجل والأعمدة والقوالب');
    eq((await page.locator('.card-title, .tag').allTextContents()), shown, 'العناوين والتسميات والمشاريع كما كُتبت');
    eq(ar.filter((x) => /Backlog|Review/.test(x)), ['Backlog — أفكار', 'مراجعة Review']);
    const en = await names();
    eq([...en].sort(), ['Backlog — أفكار', 'To do', 'In progress', 'Done', 'مراجعة Review'].sort(), 'المدمج يُترجم والمخصص يبقى');
    // المحاذاة تتبع الواجهة، واتجاه النص يتبع محتواه
    const align = (title) => card(page, title).locator('.card-title').evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); const [t, b] = [r.getBoundingClientRect(), n.getBoundingClientRect()]; return [getComputedStyle(n).direction, Math.abs(t.left - b.left) < Math.abs(t.right - b.right) ? 'left' : 'right']; });
    eq([await align('Review PR #42 مع الفريق'), await align('تقرير Q4 (النهائي)'), await align('مهمة ١٠٠٪ (عاجلة)')], [['ltr', 'left'], ['rtl', 'left'], ['rtl', 'left']]);
    eq(await card(page, 'تقرير Q4 (النهائي)').locator('.grip').getAttribute('aria-label'), 'Move and options: \u2068تقرير Q4 (النهائي)\u2069', 'الاسم المعزول لا يبعثر الجملة');
    await shot(page, 'en-mixed');
    // تسمية العمود المدمج وإضافة مهمة من الواجهة الإنجليزية
    await btn(page, 'Options for the In progress column').click(); await choose(page, 'Rename');
    await topDialog(page).locator('input').fill('Doing now'); await answer(page, 'Save');
    await quickAdd(page, 'doing', 'Mixed جديدة 2');
    await prefer(page, { language: 'ar' });
    eq([(await names()).includes('Doing now'), (await names()).includes('للإنجاز'), (await titles(page, 'doing')).at(-1)], [true, true, 'Mixed جديدة 2']);
    eq([await align('Review PR #42 مع الفريق'), await align('تقرير Q4 (النهائي)')], [['ltr', 'right'], ['rtl', 'right']]);
    await reload(page);
    eq((await names()).includes('Doing now'), true);
    await shot(page, 'ar-mixed');
  },

  '26 النسخ الاحتياطية بين اللغات ومع الملفات السابقة': async ({ open, context }) => {
    const page = await open();
    await seed(page, mixed);
    await setup(page);
    await choosePref(page, 'language', 'en'); await choosePref(page, 'theme', 'light');
    const text = await download(page, () => btn(page, 'Download backup').click());
    const file = JSON.parse(text);
    eq([file.format, file.data.meta.find((m) => m.id === 'prefs').language, file.data.columns.map((c) => c.name).sort()], [2, 'en', ['لاحقًا', 'للإنجاز', 'قيد التنفيذ', 'منجزة'].sort()], 'صيغة القائمة المشتركة، والأسماء المدمجة كما هي في المحفوظ');
    const replace = async (p, lang, data) => {
      const t = say(lang);
      await restore(p, data);
      await topDialog(p).locator('.option', { hasText: t('backup.replace') }).locator('input').check();
      const full = (await disk(p)).tasks.length > 0;
      await answer(p, t('backup.replaceGo'));
      if (full) await answer(p, t('backup.replaceNow')); // السؤال الثاني حين توجد بيانات تُستبدل
    };
    // جهاز جديد بالعربية والداكنة: الاستعادة تعيد اللغة والمظهر معًا
    const other = await open({ ctx: await context() });
    await setup(other);
    await replace(other, 'ar', text);
    eq(await looks(other), ['en', 'ltr', 'light']);
    assert.match(await toasts(other), /4 tasks restored/);
    eq((await titles(other, 'todo')), ['Review PR #42 مع الفريق', 'تقرير Q4 (النهائي)']);
    // ملف من قبل إضافة اللغات: يبقى اختيار اللغة، ويعود المظهر
    const old = JSON.parse(text);
    const p = old.data.meta.find((m) => m.id === 'prefs');
    delete p.language; p.theme = 'dark'; p.accent = 'pink';
    for (const c of old.data.columns) delete c.renamed;
    old.data.columns.find((c) => c.id === 'doing').name = 'جارٍ الآن';
    await replace(other, 'en', JSON.stringify(old));
    eq([await looks(other), await other.locator('html').getAttribute('data-accent')], [['en', 'ltr', 'dark'], 'pink']);
    await closeAll(other);
    eq(await other.locator('.lane-head h2').allTextContents(), ['Later', 'To do', 'جارٍ الآن', 'Done'], 'اسم سابق مخصص يبقى كما كُتب');
    // الدمج لا يغيّر التفضيلات
    await setup(other, 'en');
    await choosePref(other, 'theme', 'system');
    file.data.tasks[0].title = 'أُضيفت بالدمج'; file.data.tasks[0].id = crypto.randomUUID(); file.data.events = []; file.data.meta[0].language = 'ar';
    await restore(other, JSON.stringify(file));
    await answer(other, 'Merge');
    assert.match(await toasts(other), /Merge complete: 1 task added/);
    eq([(await prefs(other)).language, (await prefs(other)).theme], ['en', 'system']);
    // ملف تالف: السبب بلغة الواجهة، ولا تغيير
    const before = await content(other);
    await restore(other, '{"app":"x"}');
    assert.match(await topDialog(other).textContent(), /isn’t a Mahami backup.*Your current data hasn’t changed/);
    eq(await content(other), before);
  },

  '26ب ترحيل القائمة القديمة من الواجهة الإنجليزية': async ({ open }) => {
    const source = JSON.stringify([{ id: 'a1', text: 'شراء الخبز', done: false, createdAt: 1760000000000 }, { id: 'a2', text: 'Call the bank', done: true }]);
    const page = await open({ before: { fn: (raw) => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('todoTasks', raw); } }, arg: source } });
    assert.match(await topDialog(page).textContent(), /استيراد قائمتك السابقة/, 'العربية افتراضيًا');
    await answer(page, 'لاحقًا');
    await prefer(page, { language: 'en' });
    assert.match(await page.locator('.notice').textContent(), /previous list is safe/);
    await reload(page);
    await closeAll(page);
    await setup(page, 'en');
    await btn(page, 'Import previous list').click(); await settle(page);
    assert.match(await topDialog(page).textContent(), /Open tasks go to “To do” and completed ones to “Done”/);
    await answer(page, 'Import 2 tasks');
    assert.match(await toasts(page), /2 tasks imported to/);
    await closeAll(page);
    eq([await titles(page, 'todo'), await titles(page, 'done')], [['شراء الخبز'], ['Call the bank']]);
    eq(await page.evaluate(() => localStorage.getItem('todoTasks')), source, 'الأصل لم يُمس');
    eq((await disk(page)).tasks.map((x) => x.id).sort(), ['a1', 'a2']);
  },

  '28 لا نص عربي في الواجهة الإنجليزية (سطح المكتب)': async ({ open }) => {
    const page = await open({ before: watch });
    await prefer(page, { language: 'en' });
    await reload(page);
    eq(await tour(page, 'en', ENGLISH), []);
  },
  '28ب لا نص عربي في الواجهة الإنجليزية (جوال)': async ({ open }) => {
    const page = await open({ before: watch, width: 390, height: 844, mobile: true });
    await prefer(page, { language: 'en' });
    await reload(page);
    await seed(page, ENGLISH.rows);
    for (const go of Object.values(scenes(page, say('en'), ENGLISH))) { await closeAll(page); await go(); }
    eq(await page.evaluate(() => window.__scan()), []);
  },
  '28ج لا نص إنجليزي في الواجهة العربية': async ({ open }) => {
    const page = await open({ before: watch });
    eq(await tour(page, 'ar', ARABIC), []);
  },
};
