import { above, answer, assert, below, board, btn, card, cardMenu, center, choose, dayCell, DESIGN, disk, drag, eq, goDay, heading, inside, lane, pick, press, quickAdd, reload, rev, saved, saves, seed, settle, shot, titles, toastDo, toasts, topDialog, THU, TUE, WED } from './lib.mjs';

const NO_DRAG = async (page) => eq(await page.evaluate(() => [
  document.querySelectorAll('.ghost, .drop-slot, .lifted, .drop-over, .lane-over').length, document.documentElement.classList.contains('dragging')]), [0, false], 'لا أثر بصري للسحب');
const events = async (page, id) => (await disk(page)).events.filter((e) => e.taskId === id).sort((a, b) => (a.at === b.at ? a.seq - b.seq : a.at < b.at ? -1 : 1));

/** لمس حقيقي عبر بروتوكول المتصفح، فيمر بمنطق التمرير والإلغاء نفسه. */
async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  return {
    down: (x, y) => send('touchStart', [[x, y]]),
    move: async (x0, y0, x1, y1, steps = 10) => { for (let i = 1; i <= steps; i++) { await send('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await page.waitForTimeout(16); } },
    up: () => send('touchEnd', []),
    cancel: () => send('touchCancel', []),
    /** تمريرة سريعة: تُرسل البداية وأول الحركة معاً، فلا يحوّلها بطء الجهاز إلى ضغطة مطوّلة. */
    swipe: async (x, y, dx, dy) => {
      await Promise.all([send('touchStart', [[x, y]]), ...[0.1, 0.2, 0.3].map((k) => send('touchMove', [[x + dx * k, y + dy * k]]))]);
      for (const k of [0.45, 0.6, 0.75, 0.9, 1]) { await send('touchMove', [[x + dx * k, y + dy * k]]); await page.waitForTimeout(16); }
      await send('touchEnd', []);
      await page.waitForTimeout(400);
    },
    tap: async (locator) => { const { x, y } = await center(locator); await send('touchStart', [[x, y]]); await send('touchEnd', []); await settle(page); },
  };
}

export default {
  '03 سحب تصميم الواجهة إلى قيد التنفيذ ثم إعادة ترتيبها': async ({ open }) => {
    const page = await open({ motion: true });
    await seed(page, DESIGN);
    const before = await rev(page);
    const originalHeight = (await card(page, 'تصميم الواجهة').boundingBox()).height;
    await drag(page, card(page, 'تصميم الواجهة'), below(page, 'كتابة التقرير'), { hold: true });
    // الشكل أثناء السحب: ميل وظل وإطار نعناعي، وموضع متقطع محجوز
    const look = await page.evaluate(() => {
      const g = getComputedStyle(document.querySelector('.ghost'));
      const slot = document.querySelector('.drop-slot');
      const m = new DOMMatrix(g.transform);
      return { tilt: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI), border: g.borderTopColor, shadow: g.boxShadow !== 'none', slot: getComputedStyle(slot).borderTopStyle, lane: slot.closest('[data-lane]').dataset.lane, height: slot.offsetHeight };
    });
    eq([look.tilt, look.border, look.shadow, look.slot, look.lane], [-4, 'rgb(98, 248, 203)', true, 'dashed', 'doing']);
    assert.ok(originalHeight > 0 && Math.abs(look.height - originalHeight) <= 1, 'الفراغ بحجم البطاقة');
    eq(await rev(page), before, 'لا كتابة قبل الإفلات');
    await page.mouse.up();
    await saves(page);
    await NO_DRAG(page);
    eq(await titles(page, 'doing'), ['كتابة التقرير', 'تصميم الواجهة']);
    eq(await rev(page) - before, 1, 'حفظ واحد فقط');
    const [task] = await saved(page, 'تصميم الواجهة');
    eq((await events(page, task.id)).map((e) => e.type), ['create', 'stage']);
    eq(await page.locator('dialog[open]').count(), 0, 'لا تُفتح التفاصيل بعد الإفلات');

    // أول القائمة، ثم آخرها، ثم الوسط
    await drag(page, card(page, 'تصميم الواجهة'), above(page, 'كتابة التقرير'));
    eq(await titles(page, 'doing'), ['تصميم الواجهة', 'كتابة التقرير']);
    await drag(page, card(page, 'تصميم الواجهة'), below(page, 'شراء دفتر جديد'), { by: 'title' });
    eq(await titles(page, 'later'), ['ترتيب الملفات', 'شراء دفتر جديد', 'تصميم الواجهة']);
    await drag(page, card(page, 'تصميم الواجهة'), above(page, 'شراء دفتر جديد'));
    eq(await titles(page, 'later'), ['ترتيب الملفات', 'تصميم الواجهة', 'شراء دفتر جديد']);
    // عمود فارغ
    await drag(page, card(page, 'كتابة التقرير'), inside(page, 'todo'));
    eq(await titles(page, 'doing'), []);
    await drag(page, card(page, 'مراجعة المحاضرة'), inside(page, 'doing'));
    const want = { later: ['ترتيب الملفات', 'تصميم الواجهة', 'شراء دفتر جديد'], todo: ['كتابة التقرير'], doing: ['مراجعة المحاضرة'], done: ['إرسال البريد', 'دفع الفاتورة'] };
    eq(await board(page), want);
    await reload(page);
    eq(await board(page), want, 'الترتيب باقٍ بعد إعادة التحميل');
    // التراجع يعكس عملية السحب وحدها ويُبقي ما أضيف بعدها
    await drag(page, card(page, 'كتابة التقرير'), inside(page, 'doing'));
    await page.evaluate(() => { document.querySelector('.toast').dispatchEvent(new PointerEvent('pointerenter')); });
    await quickAdd(page, 'doing', 'أضيفت بعد السحب');
    await toastDo(page, 'تراجع');
    eq([await titles(page, 'todo'), await titles(page, 'doing')], [['كتابة التقرير'], ['مراجعة المحاضرة', 'أضيفت بعد السحب']]);
  },

  '03ب الترتيب التلقائي والفلتر أثناء السحب': async ({ open }) => {
    const page = await open();
    await seed(page, [
      { title: 'أ', date: TUE, priority: 'low', label: ['ظاهر', 'mint'] }, { title: 'ب', date: TUE, priority: 'high' },
      { title: 'ج', date: TUE, label: ['ظاهر', 'mint'] }, { title: 'د', date: TUE, col: 'doing', label: ['ظاهر', 'mint'] },
    ]);
    // فلتر يخفي «ب»: الإدراج بين الظاهر يحفظ الترتيب النسبي للمخفي
    await press(page, 'تصفية');
    await topDialog(page).getByRole('button', { name: 'ظاهر' }).click();
    await answer(page, 'تم');
    eq(await titles(page, 'todo'), ['أ', 'ج']);
    await drag(page, card(page, 'د'), above(page, 'ج'));
    eq(await titles(page, 'todo'), ['أ', 'د', 'ج']);
    await btn(page, 'مسح الفلاتر').click();
    await settle(page);
    const all = await titles(page, 'todo');
    eq(all.filter((x) => x !== 'د'), ['أ', 'ب', 'ج'], 'ترتيب المخفي لم يتغير');
    assert.ok(all.indexOf('أ') < all.indexOf('د') && all.indexOf('د') < all.indexOf('ج'));
    // ترتيب حسب الأولوية: إعادة الترتيب داخل العمود مرفوضة بشرح
    await btn(page, 'خيارات عمود للإنجاز').click();
    await choose(page, 'حسب الأولوية');
    eq((await titles(page, 'todo')).slice(0, 2), ['ب', 'أ']);
    const before = await rev(page);
    await drag(page, card(page, 'أ'), above(page, 'ب'));
    eq(await rev(page), before);
    assert.match(await toasts(page), /عُد إلى الترتيب اليدوي/);
    await toastDo(page, 'ترتيب يدوي');
    eq((await titles(page, 'todo')).filter((x) => x !== 'د'), ['أ', 'ب', 'ج'], 'الترتيب اليدوي محفوظ');
  },

  '04 إلغاء السحب والإفلات خارج اللوحة (فأرة ولوحة مفاتيح)': async ({ open }) => {
    const page = await open({ motion: true });
    await seed(page, DESIGN);
    const before = [await board(page), await rev(page)];
    const same = async (why) => { await saves(page); await page.waitForTimeout(220); await NO_DRAG(page); eq([await board(page), await rev(page)], before, why); eq(await page.locator('dialog[open]').count(), 0); };
    await drag(page, card(page, 'تصميم الواجهة'), inside(page, 'doing'), { hold: true });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await same('Esc');
    await drag(page, card(page, 'تصميم الواجهة'), { x: 900, y: 40 });
    await same('خارج اللوحة');
    await drag(page, card(page, 'تصميم الواجهة'), inside(page, 'done'), { hold: true });
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.up();
    await same('فقدان النافذة');
    await drag(page, card(page, 'تصميم الواجهة'), dayCell(page, TUE)); // اليوم نفسه
    await same('اليوم الحالي نفسه');
    // حركة صغيرة تبقى نقرة، والأزرار لا تبدأ سحباً
    const { x, y } = await center(card(page, 'تصميم الواجهة').locator('.check'));
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 300, y + 10, { steps: 5 });
    await NO_DRAG(page);
    await page.mouse.up();
    await same('زر الإنجاز لا يُسحب');

    // البديل الكامل بلوحة المفاتيح
    await card(page, 'تصميم الواجهة').locator('.grip').focus();
    await page.keyboard.press('Enter');
    const items = await page.locator('dialog.menu .menu-item').allTextContents();
    for (const need of ['نقل إلى عمود', 'نقل إلى تاريخ', 'تحريك لأعلى', 'تحريك لأسفل']) assert.ok(items.includes(need), need);
    const to = async (label) => { for (let i = 0; i < 20 && (await page.evaluate(() => document.activeElement.textContent)) !== label; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await saves(page); };
    await to('تحريك لأعلى');
    eq(await titles(page, 'todo'), ['تصميم الواجهة', 'مراجعة المحاضرة']);
    const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
    eq(await focused(), 'نقل وخيارات: تصميم الواجهة', 'التركيز يعود إلى البطاقة');
    await page.keyboard.press('Enter');
    await to('نقل إلى عمود');
    await to('قيد التنفيذ');
    eq(await titles(page, 'doing'), ['كتابة التقرير', 'تصميم الواجهة']);
    eq(await focused(), 'نقل وخيارات: تصميم الواجهة');
    eq(await page.locator('#live').textContent(), 'نُقلت إلى قيد التنفيذ', 'إعلان لقارئ الشاشة');
    await page.keyboard.press('Enter');
    await to('نقل إلى تاريخ');
    await page.keyboard.press('ArrowLeft'); // اليوم التالي في تقويم من اليمين إلى اليسار
    await page.keyboard.press('Enter');
    await saves(page);
    eq((await saved(page, 'تصميم الواجهة'))[0].date, WED);
  },

  '04ب اللمس: التمرير والضغط المطوّل والإلغاء وزر النقل (محاكاة جوال)': async ({ open }) => {
    const page = await open({ width: 390, height: 844, mobile: true, motion: true });
    await seed(page, [...DESIGN, ...Array.from({ length: 9 }, (_, i) => ({ title: `إضافية ${i + 1}`, date: TUE }))]);
    const f = await finger(page);
    const before = [await board(page), await rev(page)];
    const same = async (why) => { await saves(page); await page.waitForTimeout(250); await NO_DRAG(page); eq([await board(page), await rev(page)], before, why); eq(await page.locator('dialog[open]').count(), 0, `${why}: لا تفاصيل`); };
    const scroll = () => page.evaluate(() => [Math.abs(document.querySelector('.board').scrollLeft), document.querySelector('[data-list="todo"]').scrollTop].map(Math.round));

    // تمرير عمودي يبدأ من جسم البطاقة
    let p = await center(card(page, 'إضافية 1').locator('.card-title'));
    const s0 = await scroll();
    await f.swipe(p.x, p.y, 0, -160);
    assert.ok((await scroll())[1] > s0[1] + 80, 'القائمة تتمرر');
    await same('تمرير عمودي');
    // تمرير أفقي بين الأعمدة
    p = await center(card(page, 'إضافية 3').locator('.card-title'));
    const s1 = await scroll();
    await f.swipe(p.x, p.y, 200, 0);
    await page.waitForTimeout(500); // الاستقرار على العمود
    assert.ok(Math.abs((await scroll())[0] - s1[0]) > 80, 'اللوحة تتمرر أفقيًا');
    await same('تمرير أفقي');

    // ضغطة مطوّلة على الجسم ثم إلغاء من النظام
    await page.evaluate(() => { document.querySelector('[data-lane="todo"]').scrollIntoView({ inline: 'start', behavior: 'instant' }); document.querySelector('[data-list="todo"]').scrollTop = 0; });
    await page.waitForTimeout(150);
    p = await center(card(page, 'مراجعة المحاضرة').locator('.card-title'));
    await f.down(p.x, p.y); await page.waitForTimeout(480);
    eq(await page.locator('.ghost').count(), 1, 'الضغط المطوّل يرفع البطاقة');
    await f.move(p.x, p.y, p.x + 10, p.y + 120);
    await shot(page, 'mobile-drag');
    await f.cancel();
    await same('إلغاء اللمس');
    // المقبض يسحب فوراً: إعادة ترتيب باللمس
    p = await center(card(page, 'مراجعة المحاضرة').locator('.grip'));
    const target = await below(page, 'تصميم الواجهة')();
    await f.down(p.x, p.y); await f.move(p.x, p.y, p.x, target.y, 14); await settle(page); await f.up();
    await saves(page);
    eq((await titles(page, 'todo')).slice(0, 2), ['تصميم الواجهة', 'مراجعة المحاضرة']);
    eq(await rev(page), before[1] + 1);
    // إلى يوم آخر في الشريط باللمس
    p = await center(card(page, 'مراجعة المحاضرة').locator('.grip'));
    const day = await center(dayCell(page, THU));
    await f.down(p.x, p.y); await f.move(p.x, p.y, day.x, day.y, 14); await settle(page);
    eq(await page.locator('.day.drop-over').getAttribute('data-drop-day'), THU);
    await f.up();
    await saves(page);
    eq((await saved(page, 'مراجعة المحاضرة'))[0].date, THU);
    // زر النقل دون سحب
    await f.tap(card(page, 'تصميم الواجهة').locator('.grip'));
    await f.tap(page.locator('dialog.menu .menu-item', { hasText: 'نقل إلى عمود' }));
    await f.tap(page.locator('dialog.menu[open] .menu-item', { hasText: 'قيد التنفيذ' }));
    await saves(page);
    eq((await saved(page, 'تصميم الواجهة'))[0].columnId, 'doing');
    return 'محاكاة جوال 390×844 بلمس عبر بروتوكول المتصفح، وليس هاتفًا فعليًا';
  },

  '05 سحب بطاقة من الثلاثاء إلى الأربعاء ثم التراجع': async ({ open }) => {
    const page = await open();
    await seed(page, [
      { title: 'قبلها', date: TUE, col: 'doing' },
      { title: 'تصميم الواجهة', date: TUE, col: 'doing', steps: [2, 4], due: { date: THU, time: '18:00' } },
      { title: 'بعدها', date: TUE, col: 'doing' }, { title: 'في الأربعاء', date: WED, col: 'doing' },
    ]);
    const [origin] = await saved(page, 'تصميم الواجهة');
    await drag(page, card(page, 'تصميم الواجهة'), dayCell(page, WED), { hold: true });
    eq(await page.locator('.day.drop-over').getAttribute('data-drop-day'), WED, 'اليوم الهدف مميّز');
    await page.mouse.up();
    await saves(page);
    eq(await heading(page), 'الثلاثاء، ١٠ نوفمبر', 'يبقى على اليوم المصدر');
    assert.match(await toasts(page), /نُقلت إلى الأربعاء/);
    eq(await page.locator('.toast-btn').allTextContents(), ['عرض', 'تراجع']);
    // سجل اليوم المصدر
    await page.locator('.moved-head').click();
    await settle(page);
    const row = page.locator('.moved-list li');
    eq(await row.count(), 1);
    assert.match(await row.textContent(), /رُحّلت.*تصميم الواجهة.*قيد التنفيذ.*٢ من ٤.*إلى الأربعاء، ١١ نوفمبر/);
    await toastDo(page, 'تراجع');
    eq(await titles(page, 'doing'), ['قبلها', 'تصميم الواجهة', 'بعدها'], 'يعود إلى موضعه الأصلي');
    eq(await page.locator('.moved').count(), 0);
    const [back] = await saved(page, 'تصميم الواجهة');
    eq([back.id, back.rank, back.date], [origin.id, origin.rank, TUE]);
    // النقل ثانية دون تراجع
    await drag(page, card(page, 'تصميم الواجهة'), dayCell(page, WED));
    await toastDo(page, 'عرض');
    eq(await heading(page), 'الأربعاء، ١١ نوفمبر');
    eq(await titles(page, 'doing'), ['في الأربعاء', 'تصميم الواجهة'], 'نهاية العمود نفسه');
    const [moved] = await saved(page, 'تصميم الواجهة');
    eq([moved.id, moved.due, moved.checklist, (await saved(page, 'تصميم الواجهة')).length], [origin.id, origin.due, origin.checklist, 1]);
    await reload(page);
    await goDay(page, TUE);
    await page.locator('.moved-head').click();
    await page.locator('.moved-list .link-btn').click();
    await settle(page);
    eq(await heading(page), 'الأربعاء، ١١ نوفمبر', 'رابط المهمة الحالية');
    // تحذير الموعد حين يسبق يوم العمل الجديد
    await cardMenu(page, 'تصميم الواجهة', 'نقل إلى تاريخ');
    await pick(page, '2026-11-13');
    assert.match(await toasts(page), /موعدها النهائي يسبق يوم العمل/);
    // نقل ثانٍ: لكل يوم سجلّه، والعودة إلى يوم سابق تعرض بطاقة واحدة
    await goDay(page, WED);
    eq(await page.locator('.moved .count').textContent(), '١');
    await goDay(page, '2026-11-13');
    await cardMenu(page, 'تصميم الواجهة', 'نقل إلى تاريخ');
    await pick(page, TUE);
    await goDay(page, TUE);
    eq([await titles(page, 'doing'), await page.locator('.moved').count()], [['قبلها', 'بعدها', 'تصميم الواجهة'], 0]);
    await card(page, 'تصميم الواجهة').locator('.card-title').click();
    await topDialog(page).locator('.history summary').click();
    await settle(page);
    const log = await topDialog(page).locator('.history li span').allTextContents();
    eq(log.filter((x) => x.startsWith('رُحّلت')).length, 3, 'سجل الحركة كامل في التفاصيل');
  },

  '06 ترحيل غير المنجز مع إبقاء المنجز': async ({ open }) => {
    const page = await open();
    await seed(page, DESIGN);
    await press(page, 'خيارات اليوم');
    await choose(page, 'ترحيل غير المنجز');
    const d = topDialog(page);
    assert.match(await d.textContent(), /٣ مهام غير منجزة في الثلاثاء، ١٠ نوفمبر/);
    assert.match(await d.textContent(), /إلى\s*الأربعاء، ١١ نوفمبر/);
    eq(await d.locator('.check-row span').allTextContents(), ['مراجعة المحاضرة', 'تصميم الواجهة', 'كتابة التقرير']);
    const before = await rev(page);
    await d.getByLabel(/مراجعة المحاضرة/).uncheck();
    await answer(page, 'ترحيل مهمتان إلى الأربعاء');
    eq(await rev(page) - before, 1, 'معاملة واحدة');
    eq(await board(page), { later: ['ترتيب الملفات', 'شراء دفتر جديد'], todo: ['مراجعة المحاضرة'], doing: [], done: ['إرسال البريد', 'دفع الفاتورة'] });
    await goDay(page, WED);
    eq(await board(page), { later: ['ترتيب الملفات', 'شراء دفتر جديد'], todo: ['تصميم الواجهة'], doing: ['كتابة التقرير'], done: [] });
    // إغلاق وفتح من جديد
    const ctx = page.context();
    await page.close();
    const again = await open({ ctx });
    eq(await heading(again), 'الثلاثاء، ١٠ نوفمبر');
    await again.locator('.moved-head').click();
    await settle(again);
    eq(await again.locator('.moved-title').allTextContents(), ['تصميم الواجهة', 'كتابة التقرير']);
    assert.match(await again.locator('.moved-list li').last().textContent(), /٢ من ٤/);
  },

  '07 إنجاز بالسحب ثم إعادة فتح ثم إنجاز بالزر': async ({ open }) => {
    const page = await open();
    const [id] = await seed(page, [{ title: 'المهمة', date: TUE, col: 'doing' }, { title: 'أخرى', date: TUE }]);
    await drag(page, card(page, 'المهمة'), inside(page, 'done'));
    eq([await titles(page, 'done'), await card(page, 'المهمة').locator('.check').getAttribute('aria-pressed')], [['المهمة'], 'true']);
    assert.match(await dayCell(page, TUE).getAttribute('aria-label'), /مهمتان، المنجز ١/);
    await card(page, 'المهمة').locator('.check').click();
    await saves(page);
    eq(await titles(page, 'doing'), ['المهمة'], 'يعود إلى مرحلته السابقة');
    await drag(page, card(page, 'المهمة'), inside(page, 'done'));
    await drag(page, card(page, 'المهمة'), inside(page, 'later')); // السحب خارج «منجزة» يعيد الفتح
    eq((await saved(page, 'المهمة'))[0].completedAt, null);
    await card(page, 'المهمة').locator('.check').click();
    await saves(page);
    const [task] = await saved(page, 'المهمة');
    eq([task.columnId, task.completedOn, task.prevColumnId], ['done', TUE, 'later']);
    eq((await events(page, id)).map((e) => e.type), ['create', 'complete', 'reopen', 'complete', 'reopen', 'stage', 'schedule', 'complete'], 'السجل محفوظ كاملاً');
    // الأرقام متطابقة في كل الشاشات
    assert.match(await page.locator('.day-progress').textContent(), /١ من ٢ منجزة/);
    await press(page, 'عرض القائمة');
    eq(await page.locator('.seg .count').allTextContents(), ['٢', '١', '١']);
    await page.locator('[data-focus="tab-calendar"]').click();
    await settle(page);
    assert.match(await page.locator(`[data-key="${TUE}"]`).getAttribute('aria-label'), /المخطط مهمتان، المنجز ١/);
    await btn(page, 'البحث').click();
    await page.getByLabel('نص البحث').fill('المهمة');
    await settle(page);
    assert.match(await card(page, 'المهمة').getAttribute('class'), /done/);
    await page.locator('[data-focus="more"]').click();
    await choose(page, 'الإحصائيات');
    eq(await page.locator('[data-key="completed"] .tile-value').textContent(), '١', 'إنجاز واحد يُحسب');
    eq(await page.locator('.contrib .row-btn span').allTextContents(), ['المهمة']);
  },

  '07ب نقل مهمة منجزة إلى يوم آخر': async ({ open }) => {
    const page = await open();
    await seed(page, [{ title: 'منتهية', date: TUE, col: 'doing', steps: [1, 2] }]);
    await card(page, 'منتهية').locator('.check').click();
    await saves(page);
    await drag(page, card(page, 'منتهية'), dayCell(page, WED));
    assert.match(await topDialog(page).textContent(), /هذه المهمة منجزة/);
    await answer(page, 'نسخها كمهمة جديدة');
    let rows = await saved(page, 'منتهية');
    eq(rows.map((x) => [x.date, x.columnId, x.checklist.filter((s) => s.done).length]).sort(), [[TUE, 'done', 1], [WED, 'todo', 0]]);
    await cardMenu(page, 'منتهية', 'نقل إلى تاريخ');
    await pick(page, THU);
    await answer(page, 'إعادة فتحها ثم نقلها');
    rows = await saved(page, 'منتهية');
    eq(rows.map((x) => [x.date, x.columnId]).sort(), [[WED, 'todo'], [THU, 'doing']]);
    const moved = rows.find((x) => x.date === THU);
    eq((await events(page, moved.id)).map((e) => e.type), ['create', 'complete', 'reopen', 'move'], 'الإنجاز السابق محفوظ وإعادة الفتح مسجّلة');
    eq(moved.completedAt, null);
  },
};
