import { answer, assert, at, board, btn, card, cardMenu, choose, disk, eq, goDay, heading, MON, pick, press, quickAdd, reload, rev, saved, saves, seed, settle, titles, toasts, topDialog, TUE, WED } from './lib.mjs';

const arabicDate = (d) => {
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${days[d.getDay()]}، ${String(d.getDate()).replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[x])} ${months[d.getMonth()]}`;
};

export default {
  '01 أول تشغيل ثم إضافة مهمة بالعنوان فقط': async ({ open }) => {
    const page = await open({ now: null }); // ساعة الجهاز الحقيقية
    const now = new Date();
    eq(await heading(page), arabicDate(now));
    eq(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]), ['ar', 'rtl']);
    eq(await page.locator('.lane h2').allTextContents(), ['لاحقًا', 'للإنجاز', 'قيد التنفيذ', 'منجزة']);
    const xs = await page.locator('.lane').evaluateAll((n) => n.map((x) => x.getBoundingClientRect().x));
    assert.ok(xs[0] > xs[1] && xs[1] > xs[2] && xs[2] > xs[3], 'الأعمدة من اليمين إلى اليسار');
    eq((await disk(page)).tasks.length, 0, 'لا بيانات تجريبية');
    assert.match(await page.locator('.lane-hint').textContent(), /ابدأ يومك/);

    await btn(page, `مهمة جديدة في ${arabicDate(now)}`).click();
    assert.match(await topDialog(page).locator('.where').textContent(), new RegExp(arabicDate(now)));
    await page.keyboard.type('  شراء الحليب  ');
    await page.keyboard.press('Enter');
    await saves(page);
    eq(await titles(page, 'todo'), ['شراء الحليب']);
    const [task] = (await disk(page)).tasks;
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    eq([task.title, task.date, task.columnId], ['شراء الحليب', key, 'todo']);
    await reload(page);
    eq(await board(page), { later: [], todo: ['شراء الحليب'], doing: [], done: [] });

    // زر العمود: Enter مزدوج يحفظ مرة واحدة، والعنوان الفارغ مرفوض، و Esc يتجاهل
    await page.locator('[data-focus="add-doing"]').click();
    await page.keyboard.type('مهمة سريعة');
    await page.evaluate(() => { const f = document.querySelector('.quick'); f.requestSubmit(); f.requestSubmit(); });
    await saves(page);
    eq(await titles(page, 'doing'), ['مهمة سريعة']);
    await page.keyboard.type('   ');
    await page.keyboard.press('Enter');
    await saves(page);
    assert.match(await toasts(page), /اكتب عنوان المهمة/);
    await page.locator('.quick-input').fill('لن تُحفظ');
    await page.keyboard.press('Escape');
    await reload(page);
    eq(await board(page), { later: [], todo: ['شراء الحليب'], doing: ['مهمة سريعة'], done: [] });
    eq(await page.locator('.quick-input').count(), 0);
  },

  '01ب اليوم المحلي بعد منتصف الليل في الرياض': async ({ open }) => {
    // ٢١:٣٠ بتوقيت UTC = ٠٠:٣٠ من اليوم التالي في الرياض
    const page = await open({ now: new Date('2026-11-10T21:30:00Z'), tz: 'Asia/Riyadh' });
    eq(await heading(page), 'الأربعاء، ١١ نوفمبر');
    await quickAdd(page, 'todo', 'صباح مبكر');
    eq((await saved(page, 'صباح مبكر'))[0].date, WED);
  },

  '02 التنقل بين الأيام والأسابيع والأشهر والسنوات': async ({ open }) => {
    const page = await open();
    await seed(page, [
      { title: 'أمس ب', date: MON }, { title: 'أمس أ', date: MON }, { title: 'مهمة اليوم', date: TUE, col: 'doing' },
      { title: 'غدًا', date: WED, col: 'later' }, { title: 'بعيدة ١', date: '2028-02-29' }, { title: 'بعيدة ٢', date: '2028-02-29' },
    ]);
    const [right, today, left] = await Promise.all(['اليوم السابق', 'اليوم', 'اليوم التالي'].map((n) => btn(page, n).boundingBox()));
    assert.ok(right.x > today.x && today.x > left.x, 'السابق يمينًا والتالي يسارًا');
    await press(page, 'اليوم السابق');
    eq(await heading(page), 'الإثنين، ٩ نوفمبر');
    eq(await titles(page, 'todo'), ['أمس ب', 'أمس أ']);
    await press(page, 'اليوم');
    await press(page, 'اليوم التالي');
    eq([await heading(page), await titles(page, 'later')], ['الأربعاء، ١١ نوفمبر', ['غدًا']]);
    // اليوم مميّز بإطار حين يختلف عن المحدد
    eq(await page.locator('.day.is-today:not(.on)').getAttribute('data-drop-day'), TUE);
    // عبور السبت إلى الأحد
    await goDay(page, '2026-11-14');
    await press(page, 'اليوم التالي');
    eq(await page.locator('.day').first().getAttribute('data-drop-day'), '2026-11-15');
    eq(await heading(page), 'الأحد، ١٥ نوفمبر');
    // تاريخ بعيد من المنتقي، مع ظهور السنة
    await press(page, 'اختيار تاريخ');
    await pick(page, '2028-02-29');
    eq([await heading(page), await titles(page, 'todo')], ['الثلاثاء، ٢٩ فبراير ٢٠٢٨', ['بعيدة ١', 'بعيدة ٢']]);
    await press(page, 'اليوم التالي');
    eq(await heading(page), 'الأربعاء، ١ مارس ٢٠٢٨');
    // عبور السنة
    await press(page, 'اختيار تاريخ');
    await pick(page, '2026-12-31');
    await press(page, 'اليوم التالي');
    eq(await heading(page), 'الجمعة، ١ يناير ٢٠٢٧');
    eq(await page.locator('.day').evaluateAll((n) => n.map((x) => x.dataset.dropDay)), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    await press(page, 'اليوم');
    eq([await heading(page), await titles(page, 'doing')], ['الثلاثاء، ١٠ نوفمبر', ['مهمة اليوم']]);
  },

  '02ب منتصف الليل: يتقدّم اليوم ولا تُرحّل أي مهمة': async ({ open }) => {
    const page = await open({ now: at(2026, 11, 10, 23, 59) });
    await seed(page, [{ title: 'لم تنته', date: TUE }]);
    const before = JSON.stringify((await disk(page)).tasks);
    await page.clock.fastForward(90_000);
    await saves(page);
    eq(await heading(page), 'الأربعاء، ١١ نوفمبر');
    eq(JSON.stringify((await disk(page)).tasks), before);
    assert.match(await page.locator('.notice').textContent(), /ملخص الثلاثاء/);
    // أثناء الكتابة ينتظر التبديل حتى ينتهي التعديل
    await page.locator('[data-focus="add-todo"]').click();
    await page.keyboard.type('أكتب الآن');
    await page.clock.fastForward(24 * 3600_000);
    await settle(page);
    eq(await heading(page), 'الأربعاء، ١١ نوفمبر');
    await page.keyboard.press('Escape');
    await page.clock.runFor(2500);
    await settle(page);
    eq(await heading(page), 'الخميس، ١٢ نوفمبر');
    // يوم اختاره المستخدم بنفسه لا يتغيّر
    await goDay(page, TUE);
    await page.clock.fastForward(24 * 3600_000);
    await settle(page);
    eq(await heading(page), 'الثلاثاء، ١٠ نوفمبر');
  },

  '08 عنوان بعلامات اقتباس ولغتين ثم إلغاء التعديل': async ({ open }) => {
    const page = await open();
    const title = `راجع "API docs" و'الترجمة' <img src=x onerror=alert(1)> & «النص»`;
    await quickAdd(page, 'todo', title);
    eq(await titles(page, 'todo'), [title]);
    eq(await page.locator('.card img').count(), 0, 'النص لا يُنفَّذ');
    const open1 = () => page.locator('.card-title').first().click();
    await open1();
    const field = topDialog(page).getByLabel('عنوان المهمة');
    eq(await field.inputValue(), title);
    await field.fill('تغيير لن يُحفظ');
    await page.keyboard.press('Escape'); // المسودة محمية من الإغلاق العرضي
    assert.match(await topDialog(page).textContent(), /لديك تعديلات غير محفوظة/);
    await answer(page, 'تجاهل التعديلات');
    eq(await titles(page, 'todo'), [title]);
    eq((await disk(page)).tasks[0].title, title);
    eq(await page.evaluate(() => document.activeElement.className), 'card-title', 'يعود التركيز إلى البطاقة');
    await open1();
    await field.fill(`${title} v2`);
    await answer(page, 'حفظ');
    await reload(page);
    eq(await titles(page, 'todo'), [`${title} v2`]);
    // تعديل سريع من القائمة ثم إلغاء
    await page.locator('.grip').click();
    await choose(page, 'تعديل العنوان');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('آخر');
    await page.keyboard.press('Escape');
    await saves(page);
    eq(await titles(page, 'todo'), [`${title} v2`]);
  },

  '09 أربع خطوات، إنجاز اثنتين، نقل ثم نسخ': async ({ open }) => {
    const page = await open();
    await quickAdd(page, 'todo', 'إعداد العرض');
    await card(page, 'إعداد العرض').locator('.card-title').click();
    const input = topDialog(page).getByLabel('خطوة جديدة');
    for (const s of ['جمع المادة', 'كتابة النص', 'تصميم الشرائح', 'التدرّب']) { await input.fill(s); await page.keyboard.press('Enter'); }
    await topDialog(page).getByLabel('إكمال: جمع المادة').check();
    await topDialog(page).getByLabel('إكمال: كتابة النص').check();
    assert.match(await topDialog(page).locator('.steps-head').textContent(), /اكتمل ٢ من ٤/);
    await answer(page, 'حفظ');
    const bar = () => card(page, 'إعداد العرض').locator('.bar > span').evaluate((n) => n.style.width);
    eq(await bar(), '50%');
    await cardMenu(page, 'إعداد العرض', 'نقل إلى عمود');
    await choose(page, 'قيد التنفيذ');
    eq([await titles(page, 'doing'), await bar()], [['إعداد العرض'], '50%']);
    await cardMenu(page, 'إعداد العرض', 'نسخ إلى تاريخ');
    await pick(page, WED);
    const rows = await saved(page, 'إعداد العرض');
    eq(rows.length, 2);
    const [original, copy] = rows[0].date === TUE ? rows : rows.reverse();
    assert.notEqual(original.id, copy.id);
    eq([original.checklist.map((s) => s.done), copy.checklist.map((s) => s.done)], [[true, true, false, false], [false, false, false, false]]);
    eq([copy.date, copy.completedAt], [WED, null]);
    assert.ok(copy.checklist.every((s) => !original.checklist.some((o) => o.id === s.id)), 'خطوات مستقلة');
    await goDay(page, WED);
    assert.match(await card(page, 'إعداد العرض').locator('.steps').getAttribute('aria-label'), /اكتمل ٠ من ٤ عناصر/);
    // إكمال كل الخطوات يعرض إنهاء المهمة ولا ينهيها وحده
    await card(page, 'إعداد العرض').locator('.card-title').click();
    for (const box of await topDialog(page).locator('.steps-list input[type=checkbox]').all()) await box.check();
    await answer(page, 'حفظ');
    assert.match(await toasts(page), /اكتملت كل الخطوات/);
    eq(await titles(page, 'done'), []);
    const before = await rev(page);
    await page.locator('.toast-btn', { hasText: 'إنهاء المهمة' }).click();
    await saves(page);
    eq([await titles(page, 'done'), await rev(page) - before], [['إعداد العرض'], 1]);
  },
};
