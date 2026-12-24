import { above, answer, assert, at, board, btn, card, cardMenu, choose, disk, drag, eq, goDay, heading, inside, lane, MON, pick, press, quickAdd, reload, rev, saved, saves, seed, settle, titles, toastDo, toasts, topDialog, THU, TUE, WED } from './lib.mjs';

const tab = async (page, view) => { await page.locator(`[data-focus="tab-${view}"]`).click(); await settle(page); };
const more = async (page, label) => { await page.locator('[data-focus="more"]').click(); await choose(page, label); };
const find = async (page, text) => { await page.getByLabel('نص البحث').fill(text); await settle(page); };
const chip = async (page, name) => { await page.locator('.filter-panel').getByRole('button', { name, exact: true }).click(); await settle(page); };
const results = (page) => page.locator('.results .card-title').allTextContents();
const openTask = async (page, title) => { await card(page, title).locator('.card-title').click(); await settle(page); };

export default {
  'column-colors': async ({ open }) => {
    const { DESIGN, shot, prefer } = await import('./lib.mjs');
    const page = await open({ width: 1280, height: 610 });
    await seed(page, DESIGN);
    const todo = page.locator('.lane[data-lane="todo"]');
    const show = async () => {
      await todo.locator('.lane-menu').click();
      await choose(page, 'تغيير اللون');
    };
    await show();
    await page.locator('.column-color [data-color="pink"].swatch').click();
    await page.locator('.column-color input').fill('#fe6895');
    await shot(page, 'picker');
    await press(page, 'حفظ');
    await saves(page);
    await reload(page);
    eq(await todo.getAttribute('data-color'), '#fe6895');
    await shot(page, 'colors');
    await goDay(page, WED);
    await prefer(page, {theme:'light'});
    eq(await todo.locator('.status').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(254, 104, 149)');
    await show();
    await press(page, 'استعادة اللون الافتراضي');
    await press(page, 'حفظ');
    await saves(page);
    eq(await todo.getAttribute('data-color'), 'purple');
  },
  '10 حذف المنجزة الظاهرة ثم إضافة مهمة ثم التراجع': async ({ open }) => {
    const page = await open();
    await seed(page, [
      { title: 'منجزة ١', date: TUE, col: 'done' }, { title: 'نشطة ١', date: TUE }, { title: 'منجزة ٢', date: TUE, col: 'done' },
      { title: 'نشطة ٢', date: TUE, col: 'doing' }, { title: 'منجزة أمس', date: MON, col: 'done' }, { title: 'منجزة الغد', date: WED, col: 'done' },
    ]);
    const original = (await disk(page)).tasks;
    await press(page, 'عرض القائمة');
    await page.locator('.seg button', { hasText: 'المنجزة' }).click();
    await settle(page);
    eq(await titles(page, 'done'), ['منجزة ١', 'منجزة ٢']);
    await btn(page, 'إجراءات جماعية').click();
    const label = 'حذف المهام المنجزة: مهمتان · ١٠ نوفمبر'; // المجموعة والعدد والتاريخ
    eq(await page.locator('.menu-item.danger').textContent(), label);
    await choose(page, label);
    const gone = (await disk(page)).tasks.filter((x) => x.deletedAt).map((x) => x.title).sort();
    eq(gone, ['منجزة ١', 'منجزة ٢'], 'لا يُحذف إلا الظاهر في هذا اليوم');
    assert.match(await toasts(page), /نُقلت مهمتان إلى سلة المحذوفات/);
    // تبقى إمكانية التراجع خمس ثوانٍ على الأقل
    await page.locator('.seg button', { hasText: 'الكل' }).click();
    await quickAdd(page, 'todo', 'جديدة');
    await page.clock.runFor(5000);
    eq(await page.locator('.toast-btn', { hasText: 'تراجع' }).count(), 1);
    await toastDo(page, 'تراجع');
    const now = (await disk(page)).tasks;
    eq(now.length, 7);
    eq(now.filter((x) => x.deletedAt).length, 0);
    eq(await titles(page, 'done'), ['منجزة ١', 'منجزة ٢']);
    eq(await titles(page, 'todo'), ['نشطة ١', 'جديدة']);
    for (const old of original) { const { rev: r1, updatedAt: u1, ...a } = old; const { rev: r2, updatedAt: u2, ...b } = now.find((x) => x.id === old.id); eq(b, a, `${old.title} كما كانت`); }
    // بعد زوال التنبيه تبقى الاستعادة من السلة
    await cardMenu(page, 'منجزة ٢', 'نقل إلى السلة');
    await page.clock.runFor(9000);
    eq(await page.locator('.toast').count(), 0);
    await more(page, 'سلة المحذوفات');
    await btn(page, 'استعادة منجزة ٢').click();
    await saves(page);
    eq((await saved(page, 'منجزة ٢'))[0].deletedAt, null);
    // التحديد اليدوي لا يتجاوز المحدد
    await tab(page, 'board');
    await press(page, 'تحديد');
    await page.getByLabel('تحديد نشطة ٢').check();
    await btn(page, 'إجراء على ١').click();
    await choose(page, 'أرشفة المهام المحددة: مهمة واحدة · ١٠ نوفمبر');
    eq((await disk(page)).tasks.filter((x) => x.archivedAt).map((x) => x.title), ['نشطة ٢']);
  },

  '11 التقويم والبحث حسب التسمية والمشروع والمتأخرة': async ({ open }) => {
    const page = await open();
    await seed(page, [
      { title: 'تقرير الربع', date: '2026-12-03', label: ['عمل', 'blue'], project: 'الإطلاق', priority: 'high' },
      { title: 'مراجعة الميزانية', date: MON, label: ['عمل', 'blue'], due: { date: MON, time: null } },
      { title: 'قراءة', date: TUE, label: ['شخصي', 'mint'], description: 'كتاب التصميم' },
      { title: 'تسليم سابق', date: MON, col: 'done', due: { date: '2026-11-08', time: null }, project: 'الإطلاق' },
      { title: 'اتصال', date: WED, due: { date: '2026-11-14', time: '09:30' }, steps: [0, 2] },
    ]);
    // التقويم: أشهر وأعداد وفتح يوم
    await tab(page, 'calendar');
    eq(await heading(page), 'نوفمبر ٢٠٢٦');
    assert.match(await page.locator(`.month-day[data-key="${MON}"]`).getAttribute('aria-label'), /المخطط مهمتان، المنجز ١/);
    await press(page, 'الشهر التالي');
    eq(await heading(page), 'ديسمبر ٢٠٢٦');
    await page.locator('.month-day[data-key="2026-12-03"]').click();
    await settle(page);
    eq([await heading(page), await titles(page, 'todo')], ['الخميس، ٣ ديسمبر', ['تقرير الربع']]);
    await page.goBack(); // زر الرجوع يعود إلى التقويم
    await settle(page);
    eq(await page.locator('.calendar-view').count(), 1);
    // قائمة الأسبوع دون فقد اليوم المحدد
    await page.locator('.seg button', { hasText: 'أسبوع' }).click();
    await settle(page);
    eq(await page.locator('.agenda-day.on').getAttribute('data-key'), '2026-12-03');
    await press(page, 'اليوم');
    eq(await page.locator('.agenda-name').allTextContents(), ['مراجعة الميزانية', 'تسليم سابق', 'قراءة', 'اتصال']);
    eq(await page.locator('.agenda-day.on').getAttribute('data-key'), TUE);
    // البحث
    await btn(page, 'البحث').click();
    await find(page, 'التصميم'); // في الوصف، ومع تطبيع الهمزات والتشكيل
    eq(await results(page), ['قراءة']);
    await find(page, 'قراءه');
    eq(await results(page), ['قراءة']);
    await find(page, '');
    await page.locator('.filter-panel summary').click();
    await chip(page, 'عمل');
    eq((await results(page)).sort(), ['تقرير الربع', 'مراجعة الميزانية'].sort());
    assert.match(await page.locator('.result-head').textContent(), /نتيجتان/);
    await chip(page, 'الإطلاق'); // كل الفئات يجب أن تتطابق
    eq(await results(page), ['تقرير الربع']);
    assert.match(await card(page, 'تقرير الربع').locator('.where').textContent(), /الخميس، ٣ ديسمبر · للإنجاز/);
    await btn(page, 'مسح الفلاتر').click();
    await settle(page);
    assert.match(await page.locator('.empty').textContent(), /اكتب كلمة أو اختر فلترًا/);
    await page.locator('.filter-panel summary').click();
    await chip(page, 'متأخرة');
    eq(await results(page), ['مراجعة الميزانية'], 'المنجزة لا تُعد متأخرة');
    await chip(page, 'مستحقة هذا الأسبوع'); // أي قيمة داخل الفئة تكفي
    eq((await results(page)).sort(), ['اتصال', 'تسليم سابق', 'مراجعة الميزانية'].sort());
    await page.locator('.seg button', { hasText: 'الثلاثاء' }).click(); // اليوم المحدد فقط
    await settle(page);
    assert.match(await page.locator('.empty').textContent(), /لا توجد نتائج/);
    await page.locator('.seg button', { hasText: 'كل التواريخ' }).click();
    // فتح النتيجة يفتح البطاقة نفسها، و«عرض» ينقل إلى يومها
    await openTask(page, 'مراجعة الميزانية');
    assert.match(await topDialog(page).textContent(), /الإثنين، ٩ نوفمبر/);
    await page.keyboard.press('Escape');
    // يوم فارغ غير يوم بلا نتائج
    await tab(page, 'board');
    await goDay(page, THU);
    assert.match(await page.locator('.lane-hint').textContent(), /لا توجد مهام لهذا اليوم/);
    eq(await page.locator('.filter-note').count(), 0);
    await goDay(page, TUE);
    await press(page, 'تصفية');
    await topDialog(page).getByRole('button', { name: 'عمل', exact: true }).click();
    await answer(page, 'تم');
    assert.match(await page.locator('.filter-note').textContent(), /لا توجد نتائج تطابق الفلاتر/);
    // مهمة جديدة يخفيها الفلتر
    await quickAdd(page, 'todo', 'مخفية');
    assert.match(await toasts(page), /الفلتر الحالي يخفيها/);
    await toastDo(page, 'إظهارها');
    eq(await titles(page, 'todo'), ['قراءة', 'مخفية']);
  },

  '12 تكرار شهري في اليوم ٣١ عبر فبراير مع نقل نسخة': async ({ open }) => {
    const page = await open({ now: at(2027, 1, 31, 10) });
    await quickAdd(page, 'todo', 'إقفال الشهر');
    await openTask(page, 'إقفال الشهر');
    const input = topDialog(page).getByLabel('خطوة جديدة');
    await input.fill('مراجعة الكشوف');
    await page.keyboard.press('Enter');
    await topDialog(page).getByLabel('إكمال: مراجعة الكشوف').check();
    await topDialog(page).getByRole('button', { name: 'شهري' }).click();
    eq(await topDialog(page).getByLabel(/يوم الشهر/).inputValue(), '31');
    await answer(page, 'حفظ');
    const go = async (key) => { await press(page, 'اختيار تاريخ'); await pick(page, key); };
    const all = async () => (await disk(page)).tasks.filter((x) => x.seriesId);
    await go('2027-02-28');
    eq(await titles(page, 'todo'), ['إقفال الشهر'], 'آخر يوم في فبراير');
    assert.match(await card(page, 'إقفال الشهر').locator('.steps').getAttribute('aria-label'), /اكتمل ٠ من عنصر واحد/, 'كل نسخة تبدأ بخطوات غير منجزة');
    await go('2027-03-28');
    eq(await titles(page, 'todo'), []);
    await go('2027-03-31');
    eq(await titles(page, 'todo'), ['إقفال الشهر'], 'يعود إلى ٣١');
    await go('2027-04-30');
    eq(await titles(page, 'todo'), ['إقفال الشهر']);
    await go('2028-02-29');
    eq(await titles(page, 'todo'), ['إقفال الشهر'], 'سنة كبيسة');
    // نقل نسخة فبراير ثم إعادة الفتح بعد شهرين
    await go('2027-02-28');
    await cardMenu(page, 'إقفال الشهر', 'نقل إلى تاريخ');
    await pick(page, '2027-03-02');
    const ids = (await all()).map((x) => x.id).sort();
    const ctx = page.context();
    await page.close();
    const later = await open({ ctx, now: at(2027, 4, 2, 9) });
    await saves(later);
    const rows = (await disk(later)).tasks.filter((x) => x.seriesId);
    eq(rows.map((x) => x.id).sort(), ids, 'لا نسخ مكررة بعد إعادة الفتح');
    eq(rows.filter((x) => x.seriesDate === '2027-02-28').map((x) => x.date), ['2027-03-02']);
    eq(new Set(rows.map((x) => x.seriesDate)).size, rows.length);
    const goLater = async (key) => { await press(later, 'اختيار تاريخ'); await pick(later, key); };
    await goLater('2027-02-28');
    eq(await titles(later, 'todo'), [], 'لا تتولد النسخة المنقولة من جديد');
    // حذف نسخة واحدة لا يعيدها، و«هذه وما بعدها» يحفظ الماضي
    await goLater('2027-04-30');
    await cardMenu(later, 'إقفال الشهر', 'نقل إلى السلة');
    await answer(later, 'هذه المرة');
    await goLater('2027-05-31');
    eq(await titles(later, 'todo'), ['إقفال الشهر']);
    await goLater('2027-04-30');
    eq(await titles(later, 'todo'), []);
    await goLater('2027-05-31');
    await card(later, 'إقفال الشهر').locator('.card-title').click();
    await topDialog(later).getByLabel('عنوان المهمة').fill('إقفال مبكر');
    await topDialog(later).getByRole('button', { name: 'حفظ', exact: true }).click();
    await answer(later, 'هذه وما بعدها');
    await goLater('2027-06-30');
    eq(await titles(later, 'todo'), ['إقفال مبكر']);
    await goLater('2027-03-31');
    eq(await titles(later, 'todo'), ['إقفال الشهر'], 'النسخ السابقة لم تتغير');
    await goLater('2027-06-30');
    await cardMenu(later, 'إقفال مبكر', 'نقل إلى السلة');
    await answer(later, 'هذه وما بعدها');
    await goLater('2027-07-31');
    eq(await titles(later, 'todo'), []);
    await goLater('2027-05-31');
    eq(await titles(later, 'todo'), ['إقفال مبكر']);
  },

  '18 تثبيت ثلاث مهام وجلسة تركيز وملخص اليوم': async ({ open }) => {
    const page = await open({ now: at(2026, 11, 10, 9) });
    await seed(page, [...['أ', 'ب', 'ج', 'د'].map((x) => ({ title: `مهمة ${x}`, date: TUE, col: x === 'د' ? 'doing' : 'todo' })), { title: 'سابقة', date: TUE, col: 'done' }]);
    for (const x of ['أ', 'ب', 'ج']) await cardMenu(page, `مهمة ${x}`, 'تثبيت ضمن أهم ثلاث');
    eq(await page.locator('.pin-chip').allTextContents(), ['مهمة أ', 'مهمة ب', 'مهمة ج']);
    await cardMenu(page, 'مهمة د', 'تثبيت ضمن أهم ثلاث');
    assert.match(await topDialog(page).textContent(), /ثلاث مهام بالفعل/);
    await answer(page, 'مهمة ب');
    eq(await page.locator('.pin-chip').allTextContents(), ['مهمة أ', 'مهمة ج', 'مهمة د']);
    eq((await disk(page)).days[0].pins.length, 3);
    // الترحيل يزيل التثبيت
    await cardMenu(page, 'مهمة ج', 'نقل إلى تاريخ');
    await pick(page, WED);
    eq(await page.locator('.pin-chip').allTextContents(), ['مهمة أ', 'مهمة د']);
    // المؤقت
    await cardMenu(page, 'مهمة أ', 'بدء جلسة تركيز');
    await topDialog(page).getByRole('button', { name: '٤٥ دقيقة' }).click();
    await answer(page, 'ابدأ');
    const clock = async () => { const [m, s] = (await page.locator('.focus-clock').textContent()).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).split(':').map(Number); return m * 60 + s; };
    // المتوقع من ساعة الصفحة نفسها، فلا يؤثر بطء الجهاز أثناء الاختبار. round: الرقم التقريبي للقارئ
    const now = () => page.evaluate(() => Date.now());
    const began = await now();
    let rested = 0;
    const near = async (round, why, ran = null) => {
      const [got, want] = [await clock(), 45 * 60 - ((ran ?? await now()) - began - rested) / 1000];
      assert.ok(Math.abs(got - want) <= 2 && Math.abs(got - round) <= 30, `${why}: ${got} بدل ${want}`);
    };
    await page.clock.fastForward(10 * 60_000);
    await page.clock.runFor(1100);
    await near(35 * 60, 'بعد عشر دقائق');
    await reload(page);
    await near(35 * 60, 'بعد إعادة التحميل');
    // جلسة واحدة في الوقت نفسه
    await cardMenu(page, 'مهمة د', 'بدء جلسة تركيز');
    assert.match(await toasts(page), /جلسة تركيز جارية/);
    await btn(page, 'إيقاف مؤقت').click();
    const paused = await now();
    await saves(page);
    await page.clock.fastForward(30 * 60_000); // الاستراحة لا تُحسب
    await page.clock.runFor(1100);
    await near(35 * 60, 'أثناء الإيقاف', paused);
    await btn(page, 'استئناف').click();
    rested = await now() - paused;
    await saves(page);
    await page.clock.fastForward(5 * 60_000);
    await page.clock.runFor(1100);
    await near(30 * 60, 'بعد الاستئناف');
    await btn(page, 'إنهاء').click();
    await saves(page);
    eq((await disk(page)).sessions.length, 1);
    // الملخص يطابق السجل دون عدّ مزدوج
    await card(page, 'مهمة أ').locator('.check').click();
    await saves(page);
    eq(await page.locator('.pin-chip').allTextContents(), ['مهمة د'], 'الإنجاز يزيل التثبيت');
    await press(page, 'خيارات اليوم');
    await choose(page, 'ملخص اليوم');
    const sum = await topDialog(page).locator('.sum').evaluateAll((n) => n.map((s) => [s.querySelector('h3').firstChild.textContent, s.querySelector('.sum-n').textContent, [...s.querySelectorAll('li')].map((l) => l.textContent)]));
    eq(sum[0], ['أُنجز في هذا اليوم', '٢', ['مهمة أ', 'سابقة']]);
    eq(sum[1], ['متبقٍ', '٢', ['مهمة ب', 'مهمة د']]);
    eq(sum[2], ['مرحّل', '١', ['مهمة ج ← ١١ نوفمبر']]);
    eq(sum[3], ['وقت التركيز', '١٥ دقيقة', ['مهمة أ: ١٥ دقيقة']]);
    await answer(page, 'ترحيل غير المنجز');
    assert.match(await topDialog(page).textContent(), /مهمتان غير منجزة/);
    await page.keyboard.press('Escape');
    // اكتمال المدة ينهي الجلسة وحده حتى بعد سكون طويل
    await cardMenu(page, 'مهمة د', 'بدء جلسة تركيز');
    await topDialog(page).getByRole('button', { name: '١٥ دقيقة' }).click();
    await answer(page, 'ابدأ');
    await page.clock.fastForward(3 * 3600_000);
    await page.clock.runFor(1100);
    await saves(page);
    const session = (await disk(page)).sessions.find((s) => s.planned === 900);
    eq([session.status, (Date.parse(session.segments[0][1]) - Date.parse(session.segments[0][0])) / 1000], ['finished', 900]);
  },

  '19 طي عمود وتسميته وأرشفة بطاقة واستعادة من السلة': async ({ open }) => {
    const page = await open();
    await seed(page, [{ title: 'أولى', date: TUE }, { title: 'ثانية', date: TUE }, { title: 'ثالثة', date: TUE }, { title: 'في الغد', date: WED, col: 'doing' }, { title: 'منتهية', date: TUE, col: 'done' }]);
    const col = async (name, item) => { await btn(page, `خيارات عمود ${name}`).click(); await choose(page, item); };
    const rename = async (from, to) => { await col(from, 'إعادة تسمية'); await page.keyboard.press('Control+A'); await page.keyboard.type(to); await page.keyboard.press('Enter'); await saves(page); };
    await rename('منجزة', 'تمّت');
    await card(page, 'ثانية').locator('.check').click(); // الدور محفوظ بعد التسمية
    await saves(page);
    eq([await titles(page, 'done'), (await saved(page, 'ثانية'))[0].completedOn], [['منتهية', 'ثانية'], TUE]);
    await col('لاحقًا', 'طي العمود');
    eq(await lane(page, 'later').getAttribute('class'), 'lane collapsed');
    await drag(page, card(page, 'ثالثة'), lane(page, 'later')); // العمود المطوي هدف صالح
    eq((await saved(page, 'ثالثة'))[0].columnId, 'later');
    await reload(page);
    eq(await page.locator('.lane h2').allTextContents(), ['للإنجاز', 'قيد التنفيذ', 'تمّت']);
    await btn(page, 'توسيع عمود لاحقًا، مهمة واحدة').click();
    await saves(page);
    eq(await titles(page, 'later'), ['ثالثة']);
    // أرشفة ثم استعادة
    await cardMenu(page, 'ثانية', 'أرشفة');
    eq(await titles(page, 'done'), ['منتهية']);
    await more(page, 'الإحصائيات');
    eq(await page.locator('[data-key="completed"] .tile-value').textContent(), '٢', 'الأرشفة تُبقي سجل الإنجاز');
    await tab(page, 'archive');
    await page.getByLabel('بحث في الأرشيف').fill('ثانيه');
    await settle(page);
    await btn(page, 'استعادة ثانية').click();
    await saves(page);
    const [back] = await saved(page, 'ثانية');
    eq([back.date, back.columnId, back.archivedAt, back.completedOn], [TUE, 'done', null, TUE]);
    // السلة: الاستعادة إلى الترتيب نفسه، والحذف النهائي إجراء منفصل بتأكيد وعدد
    await tab(page, 'board');
    await quickAdd(page, 'todo', 'وسطى', 'أخيرة');
    await cardMenu(page, 'وسطى', 'نقل إلى السلة');
    await more(page, 'سلة المحذوفات');
    await btn(page, 'استعادة وسطى').click();
    await saves(page);
    await tab(page, 'board');
    eq(await titles(page, 'todo'), ['أولى', 'وسطى', 'أخيرة']);
    await cardMenu(page, 'وسطى', 'نقل إلى السلة');
    await cardMenu(page, 'أخيرة', 'نقل إلى السلة');
    await more(page, 'سلة المحذوفات');
    await page.getByLabel('تحديد وسطى').check();
    await btn(page, 'حذف نهائي').click();
    assert.match(await topDialog(page).textContent(), /مهمة واحدة.*لا يمكن التراجع/);
    await answer(page, 'إلغاء');
    eq((await saved(page, 'وسطى')).length, 1);
    await btn(page, 'حذف نهائي').click();
    await answer(page, 'حذف مهمة واحدة نهائيًا');
    eq([(await saved(page, 'وسطى')).length, (await saved(page, 'أخيرة')).length], [0, 1]);
    // حذف عمود فيه مهام: أثره في كل الأيام ووجهة إلزامية، وعمود الإنجاز محمي
    await tab(page, 'board');
    await btn(page, 'خيارات عمود تمّت').click();
    assert.ok(await page.locator('.menu-item', { hasText: 'حذف العمود' }).isDisabled());
    await page.keyboard.press('Escape');
    await col('قيد التنفيذ', 'حذف العمود');
    assert.match(await topDialog(page).textContent(), /مهمة واحدة في يوم واحد/);
    await answer(page, 'للإنجاز');
    eq((await saved(page, 'في الغد'))[0].columnId, 'todo');
    await toastDo(page, 'تراجع');
    eq([(await saved(page, 'في الغد'))[0].columnId, await page.locator('.lane h2').allTextContents()], ['doing', ['لاحقًا', 'للإنجاز', 'قيد التنفيذ', 'تمّت']]);
    // عمود مخصص ونسخ البنية وإعادة الترتيب
    await col('للإنجاز', 'إضافة عمود بعده');
    await page.keyboard.type('بانتظار الرد');
    await page.keyboard.press('Enter');
    await saves(page);
    await col('بانتظار الرد', 'نسخ بنية العمود فارغة');
    await col('بانتظار الرد', 'تقديم العمود');
    eq(await page.locator('.lane h2').allTextContents(), ['لاحقًا', 'بانتظار الرد', 'للإنجاز', 'بانتظار الرد (نسخة)', 'قيد التنفيذ', 'تمّت']);
    // إجراء جماعي على العمود لليوم المعروض فقط
    await col('للإنجاز', 'نقل مهمة واحدة إلى عمود آخر');
    await choose(page, 'لاحقًا');
    await answer(page, 'نقل مهمة واحدة');
    eq([await titles(page, 'later'), await titles(page, 'todo')], [['ثالثة', 'أولى'], []]);
    await reload(page);
    eq((await page.locator('.lane h2').allTextContents()).length, 6);
  },

  '21 الوارد والقوالب والتفاصيل والتذكيرات': async ({ open }) => {
    const page = await open({ now: at(2026, 11, 10, 9) });
    await more(page, 'الوارد');
    await page.getByLabel('فكرة جديدة').fill('فكرة مقال');
    await page.keyboard.press('Enter');
    await saves(page);
    eq((await saved(page, 'فكرة مقال'))[0].date, null);
    await btn(page, 'جدولة فكرة مقال').click();
    await pick(page, WED);
    await answer(page, 'قيد التنفيذ');
    eq(await page.locator('.empty strong').textContent(), 'الوارد فارغ');
    await tab(page, 'board');
    assert.match(await page.locator('.day-progress').textContent(), /لا توجد مهام/);
    await goDay(page, WED);
    eq(await titles(page, 'doing'), ['فكرة مقال']);
    // كل الحقول من الواجهة
    await openTask(page, 'فكرة مقال');
    const d = topDialog(page);
    await d.getByLabel('الوصف').fill('سطر أول\nسطر "ثانٍ" with English');
    await d.getByRole('button', { name: 'عالية' }).click();
    const make = async (group, name) => { await d.getByRole('group', { name: group }).getByRole('button', { name: 'جديد' }).click(); await topDialog(page).getByLabel('الاسم').fill(name); await page.keyboard.press('Enter'); await saves(page); };
    await make('تسمية', 'كتابة');
    await make('تسمية', 'مهم');
    await make('مشروع', 'المدونة');
    await d.getByRole('button', { name: '٣٠ دقيقة', exact: true }).click();
    await d.locator('.form-sec', { hasText: 'الموعد النهائي' }).getByRole('button', { name: 'بلا موعد' }).click();
    await pick(page, TUE);
    assert.match(await d.textContent(), /الموعد النهائي يسبق يوم العمل/);
    await d.getByLabel('الساعة').selectOption('09');
    await d.getByLabel('الدقيقة').selectOption('30');
    await d.getByLabel('اسم الرابط').fill('المرجع');
    await d.getByLabel('عنوان الرابط').fill('javascript:alert(1)');
    await page.keyboard.press('Enter');
    assert.match(await toasts(page), /رابط ويب صحيح/);
    await d.getByLabel('عنوان الرابط').fill('example.com/a?b=1');
    await page.keyboard.press('Enter');
    await d.getByRole('group', { name: 'لون الغلاف' }).getByRole('button', { name: 'فيروزي' }).click();
    await answer(page, 'حفظ');
    const [task] = await saved(page, 'فكرة مقال');
    eq([task.description, task.priority, task.labels.length, !!task.projectId, task.estimate, task.due, task.links[0].url, task.cover], ['سطر أول\nسطر "ثانٍ" with English', 'high', 2, true, 30, { date: TUE, time: '09:30' }, 'https://example.com/a?b=1', { type: 'color', color: 'teal' }]);
    const text = await card(page, 'فكرة مقال').innerText();
    for (const part of ['كتابة', 'مهم', 'المدونة', '٣٠ دقيقة', 'عالية', 'المرجع']) assert.ok(text.includes(part), part);
    eq(await card(page, 'فكرة مقال').locator('a').getAttribute('rel'), 'noopener noreferrer');
    // تنبيه عند حلول الموعد، مرة واحدة فقط
    await page.clock.fastForward(31 * 60_000);
    await page.clock.runFor(16_000);
    await saves(page);
    assert.match(await toasts(page), /حان الموعد النهائي: فكرة مقال/);
    assert.match(await card(page, 'فكرة مقال').getAttribute('class'), /late/);
    await reload(page);
    await page.clock.runFor(16_000);
    eq(await page.locator('.toast', { hasText: 'حان الموعد' }).count(), 0);
    await goDay(page, WED);
    await card(page, 'فكرة مقال').locator('.check').click();
    await saves(page);
    assert.ok(!/late/.test(await card(page, 'فكرة مقال').getAttribute('class')), 'الإنجاز يزيل التحذير');
    // قالب
    await cardMenu(page, 'فكرة مقال', 'حفظ كقالب');
    await answer(page, 'حفظ');
    await page.locator('.new-btn').click();
    await topDialog(page).getByRole('button', { name: 'فكرة مقال' }).click();
    await topDialog(page).getByLabel('عنوان المهمة').fill('مقال ثانٍ');
    await answer(page, 'إضافة');
    const [made] = await saved(page, 'مقال ثانٍ');
    eq([made.priority, made.labels.length, made.columnId, made.due], ['high', 2, 'todo', null]);
  },
};
