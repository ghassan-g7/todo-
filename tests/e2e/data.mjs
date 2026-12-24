import { readFile } from 'node:fs/promises';
import { answer, assert, at, board, btn, card, cardMenu, choose, DESIGN, disk, drag, eq, goDay, heading, inside, MON, pick, prefer, press, quickAdd, ready, reload, rev, saved, saves, say, seed, settle, titles, toastDo, toasts, topDialog, TUE, WED } from './lib.mjs';

const legacy = (list) => ({ fn: (raw) => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('todoTasks', raw); } }, arg: typeof list === 'string' ? list : JSON.stringify(list) });
const raw = (page) => page.evaluate(() => localStorage.getItem('todoTasks'));
const settings = async (page) => { await btn(page, 'الإعدادات').click(); await settle(page); };
const download = async (page, act) => { const [file] = await Promise.all([page.waitForEvent('download'), act()]); return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }; };
const restore = async (page, text, name = 'backup.json') => { await topDialog(page).locator('[data-role="import"]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) }); await saves(page); };
const content = async (page) => { const d = await disk(page); return { ...d, meta: d.meta.filter((m) => m.id !== 'rev'), images: d.images.map((i) => ({ id: i.id, type: i.type })) }; };
const byId = (rows) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));

/** يجعل القرص ممتلئاً: كل كتابة تفشل كما يفعل المتصفح عند تجاوز الحصة. */
const fill = (page, on) => page.evaluate((full) => {
  const p = IDBObjectStore.prototype;
  window.__put ??= p.put;
  p.put = full ? function put(...a) { const req = window.__put.apply(this, a); this.transaction.abort(); throw new DOMException('full', 'QuotaExceededError', { req }); } : window.__put;
}, on);

const OLD = [
  { id: 't1', text: 'شراء الخبز', done: false, createdAt: 1760000000000 },
  { text: 'بلا معرّف', done: false },
  { id: 't2', text: 'مكرر العنوان', done: true, createdAt: '2025-10-01T08:00:00.000Z' },
  { id: 't3', text: 'مكرر العنوان', done: false, createdAt: 1761000000000 },
  { id: 't4', text: 'قالت: "انتهيت" & <b>English</b>', done: true },
  { id: 't5', text: 'آخر مهمة', done: false },
];

export default {
  '13 استيراد القائمة القديمة وفتح التطبيق مرتين': async ({ open, context }) => {
    const ctx = await context();
    const source = JSON.stringify(OLD);
    const one = await open({ ctx, before: legacy(source) });
    assert.match(await topDialog(one).textContent(), /استيراد قائمتك السابقة/);
    eq(await topDialog(one).locator('.facts dd').allTextContents(), ['٤', '٢']);
    assert.match(await topDialog(one).textContent(), /تُضاف إلى\s*الثلاثاء، ١٠ نوفمبر/);
    eq((await disk(one)).tasks.length, 0, 'لا كتابة قبل الموافقة');
    // نافذة ثانية مفتوحة على المعاينة نفسها
    const two = await open({ ctx });
    assert.match(await topDialog(two).textContent(), /استيراد قائمتك السابقة/);
    const file = await download(one, () => topDialog(one).getByRole('button', { name: 'تنزيل الأصل' }).click());
    eq(file.text, source, 'الأصل قابل للتنزيل كما هو');
    await answer(one, 'استيراد ٦ مهام');
    await saves(one);
    await topDialog(two).getByRole('button', { name: /^استيراد/ }).click();
    await saves(two);
    const check = async (page, why) => {
      const { tasks, meta } = await disk(page);
      eq(tasks.length, 6, `${why}: العدد`);
      eq(await titles(page, 'todo'), ['شراء الخبز', 'بلا معرّف', 'مكرر العنوان', 'آخر مهمة'], `${why}: ترتيب المفتوحة`);
      eq(await titles(page, 'done'), ['مكرر العنوان', 'قالت: "انتهيت" & <b>English</b>'], `${why}: ترتيب المنجزة`);
      for (const id of ['t1', 't2', 't3', 't4', 't5']) assert.ok(tasks.some((x) => x.id === id), `المعرّف ${id} محفوظ`);
      eq(new Set(tasks.map((x) => x.id)).size, 6);
      eq(tasks.find((x) => x.id === 't1').createdAt, new Date(1760000000000).toISOString());
      eq(tasks.filter((x) => x.completionUnknown).map((x) => x.id).sort(), ['t2', 't4']);
      eq(meta.find((m) => m.id === 'legacy').status, 'done');
      eq(await raw(page), source, 'المصدر لم يُمس');
    };
    await check(one, 'النافذة الأولى');
    await reload(two);
    await check(two, 'النافذة الثانية');
    await reload(one);
    await reload(one);
    eq(await one.locator('dialog[open], .notice').count(), 0, 'لا يُعرض الاستيراد ثانية');
    await check(one, 'بعد إعادة الفتح');
    // لا تُحسب المنجزات القديمة ضمن اليوم
    await one.locator('[data-focus="more"]').click();
    await choose(one, 'الإحصائيات');
    eq(await one.locator('[data-key="completed"] .tile-value').textContent(), '٠');
    eq(await one.locator('[data-key="streak"] .tile-value').textContent(), '٠');
  },

  '13ب تأجيل الاستيراد، وتاريخ آخر، وقائمة تالفة': async ({ open }) => {
    const page = await open({ before: legacy(OLD) });
    await answer(page, 'لاحقًا');
    assert.match(await page.locator('.notice').textContent(), /لم تُستورد بعد/);
    eq((await disk(page)).tasks.length, 0);
    await reload(page);
    eq(await page.locator('dialog[open]').count(), 0, 'التأجيل محفوظ');
    await page.locator('.notice .link-btn').click();
    await topDialog(page).locator('.field-btn').click();
    await pick(page, MON);
    // فشل الكتابة يلغي الاستيراد كله ويُبقي المصدر لإعادة المحاولة
    await fill(page, true);
    await answer(page, 'استيراد ٦ مهام');
    assert.match(await toasts(page), /تعذّر الحفظ على هذا الجهاز/);
    eq([(await disk(page)).tasks.length, await raw(page)], [0, JSON.stringify(OLD)]);
    await fill(page, false);
    await answer(page, 'استيراد ٦ مهام');
    eq((await disk(page)).tasks.map((x) => x.date), Array(6).fill(MON));
    eq(await heading(page), 'الإثنين، ٩ نوفمبر');

    const broken = await open({ before: legacy('[{"id":"1","text":"نص مبتو') });
    assert.match(await topDialog(broken).textContent(), /غير مقروءة.*لم نغيّرها ولم نحذفها/);
    const file = await download(broken, () => topDialog(broken).getByRole('button', { name: 'تنزيل المحتوى الأصلي' }).click());
    eq(file.text, '[{"id":"1","text":"نص مبتو');
    await answer(broken, 'المتابعة دون استيراد');
    await quickAdd(broken, 'todo', 'يعمل كالمعتاد');
    eq([await titles(broken, 'todo'), await raw(broken)], [['يعمل كالمعتاد'], '[{"id":"1","text":"نص مبتو']);
  },

  '14 تصدير واستعادة في متصفح آخر ثم ملفات تالفة': async ({ open }) => {
    const page = await open();
    await seed(page, [...DESIGN, { title: 'متكررة', date: TUE }]);
    // صورة وتكرار وقالب ونقل وتثبيت وأرشيف وسلة وجلسة وتفضيلات، من الواجهة
    await card(page, 'مراجعة المحاضرة').locator('.card-title').click();
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2000; c.height = 900; const x = c.getContext('2d'); x.fillStyle = '#62f8cb'; x.fillRect(0, 0, 2000, 900); return c.toDataURL('image/png').split(',')[1]; });
    await topDialog(page).locator('input[type=file]').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForSelector('dialog .cover.image.big img');
    await answer(page, 'حفظ');
    await card(page, 'متكررة').locator('.card-title').click();
    await topDialog(page).getByRole('button', { name: 'أسبوعي' }).click();
    await answer(page, 'حفظ');
    await cardMenu(page, 'كتابة التقرير', 'حفظ كقالب');
    await answer(page, 'حفظ');
    await drag(page, card(page, 'تصميم الواجهة'), page.locator(`[data-drop-day="${WED}"]`));
    await cardMenu(page, 'كتابة التقرير', 'تثبيت ضمن أهم ثلاث');
    await cardMenu(page, 'إرسال البريد', 'أرشفة');
    await cardMenu(page, 'شراء دفتر جديد', 'نقل إلى السلة');
    await cardMenu(page, 'كتابة التقرير', 'بدء جلسة تركيز');
    await answer(page, 'ابدأ');
    await btn(page, 'إنهاء').click();
    await settings(page);
    await topDialog(page).getByRole('radio', { name: 'فاتحة' }).check();
    await topDialog(page).getByRole('group', { name: 'الخلفية' }).getByRole('button', { name: 'محيط' }).click();
    await saves(page);
    const file = await download(page, () => topDialog(page).getByRole('button', { name: 'تنزيل نسخة احتياطية' }).click());
    assert.match(file.name, /^mahami-2026-11-10-\d{4}\.json$/);
    const source = await content(page);
    eq([source.images.length, source.series.length, source.templates.length, source.sessions.length, source.days[0].pins.length], [1, 1, 1, 1, 1]);
    const size = await page.evaluate(async () => { const i = document.querySelector('.card .cover img'); await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
    eq(size, [1280, 576], 'الصورة مصغّرة');

    // متصفح آخر فيه بيانات مختلفة
    const other = await open();
    await quickAdd(other, 'todo', 'موجودة هنا');
    await settings(other);
    await restore(other, file.text);
    assert.match(await topDialog(other).textContent(), /استعادة نسخة احتياطية.*المهام٨/);
    await topDialog(other).getByRole('radio', { name: /استبدال كل بياناتي/ }).check();
    await answer(other, 'استبدال البيانات');
    assert.match(await topDialog(other).textContent(), /ستُستبدل مهمة واحدة/);
    const [keep] = [await download(other, () => topDialog(other).getByRole('button', { name: 'تنزيل نسخة ثم الاستبدال' }).click())];
    assert.match(keep.text, /موجودة هنا/);
    await saves(other);
    const copy = await content(other);
    for (const store of Object.keys(source)) eq(byId(copy[store]), byId(source[store]), `مخزن ${store}`);
    eq(await other.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.bg]), ['light', 'ocean'], 'التفضيلات');
    await other.keyboard.press('Escape');
    await reload(other);
    eq(await board(other), await board(page));
    eq(await other.evaluate(async () => { const i = document.querySelector('.card .cover img'); await i.decode(); return i.naturalWidth; }), 1280, 'الصورة مستعادة');
    await goDay(other, WED);
    eq(await titles(other, 'todo'), ['تصميم الواجهة']);
    // تكرار الدمج لا يكرر شيئاً
    await settings(other);
    await restore(other, file.text);
    await topDialog(other).getByRole('button', { name: 'دمج', exact: true }).click();
    await saves(other);
    eq((await disk(other)).tasks.length, source.tasks.length);

    // ملفات تالفة: كل واحد يُرفض برسالة محددة ولا يتغيّر شيء
    const before = JSON.stringify(await content(other));
    const good = JSON.parse(file.text);
    const edit = (fn) => { const x = structuredClone(good); fn(x); return JSON.stringify(x); };
    for (const [text, reason] of [
      [file.text.slice(0, file.text.length / 2), /تالف أو غير مكتمل/], ['{"a":1}', /ليس نسخة احتياطية من مهامي/], [edit((x) => { x.format = 99; }), /بإصدار أحدث/],
      [edit((x) => { x.data.tasks[0].columnId = 'لا وجود له'; }), /عمود غير موجود/], [edit((x) => { delete x.data.events; }), /قسم «السجل» مفقود/],
      [edit((x) => { x.data.tasks[1].date = '2026-13-45'; }), /سجل غير صالح في قسم «المهام»/], [edit((x) => { x.data.tasks[0].links = [{ id: 'l', label: '', url: 'javascript:alert(1)' }]; }), /سجل غير صالح/],
      ['ليس ملفًا', /تالف/],
    ]) {
      await restore(other, text);
      const said = await topDialog(other).textContent();
      assert.match(said, reason);
      assert.match(said, /بياناتك الحالية لم تتغير/);
      await answer(other, 'حسنًا');
    }
    eq(JSON.stringify(await content(other)), before);
  },

  '14ب الدمج يعرض الاختلاف ولا يستبدل بصمت': async ({ open }) => {
    const page = await open();
    await quickAdd(page, 'todo', 'مشتركة', 'ثابتة');
    await settings(page);
    const file = await download(page, () => topDialog(page).getByRole('button', { name: 'تنزيل نسخة احتياطية' }).click());
    await page.keyboard.press('Escape');
    await cardMenu(page, 'مشتركة', 'تعديل العنوان');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('عدّلتها هنا');
    await page.keyboard.press('Enter');
    await saves(page);
    const merge = async (policy) => { await settings(page); await restore(page, file.text); if (policy) await topDialog(page).getByRole('radio', { name: policy }).check(); const text = await topDialog(page).textContent(); await topDialog(page).getByRole('button', { name: 'دمج', exact: true }).click(); await saves(page); await page.keyboard.press('Escape'); await settle(page); return text; };
    const said = await merge(null);
    assert.match(said, /لا مهام جديدة، ١ مطابقة، ١ مختلفة/);
    assert.match(said, /عدّلتها هنا.*في الملف: مشتركة/);
    eq((await titles(page, 'todo')).sort(), ['ثابتة', 'عدّلتها هنا'], 'الافتراضي يُبقي نسختي');
    await merge(/الاحتفاظ بالنسختين/);
    await merge(/الاحتفاظ بالنسختين/);
    eq((await titles(page, 'todo')).sort(), ['ثابتة', 'عدّلتها هنا', 'مشتركة'].sort());
    await merge(/استخدام نسخة الملف/);
    eq((await titles(page, 'todo')).filter((x) => x === 'مشتركة').length, 2);
    // قائمة قديمة مصدّرة من عنوان آخر تُستورد يدوياً
    await settings(page);
    await restore(page, JSON.stringify(OLD.slice(0, 2)));
    await answer(page, 'استيراد مهمتان');
    assert.ok((await titles(page, 'todo')).includes('بلا معرّف'));
  },

  ...Object.fromEntries([
    ['14ج الدمج مع إبقاء نسختي: المهمة وسجلها وجلساتها وتثبيتها كما هي', 'mine', 'ar'],
    ['14د الدمج مع الاحتفاظ بالنسختين: لكل نسخة سجلها وجلساتها وتثبيتها', 'both', 'en'],
    ['14هـ الدمج مع استخدام نسخة الملف: يُضاف سجلها ولا يضيع ما هنا', 'theirs', 'ar'],
  ].map(([name, policy, lang]) => [name, async ({ open, context }) => {
    const focus = async (page, title, minutes) => {
      await cardMenu(page, title, 'بدء جلسة تركيز');
      await answer(page, 'ابدأ');
      await page.clock.fastForward(minutes * 60_000);
      await btn(page, 'إنهاء').click();
      await saves(page);
    };
    const save = async (page) => { await settings(page); const { text } = await download(page, () => topDialog(page).getByRole('button', { name: 'تنزيل نسخة احتياطية' }).click()); await page.keyboard.press('Escape'); await settle(page); return text; };
    const load = async (page, text) => { await settings(page); await restore(page, text); await topDialog(page).getByRole('radio', { name: /استبدال كل بياناتي/ }).check(); await answer(page, 'استبدال البيانات'); await saves(page); await page.keyboard.press('Escape'); await settle(page); };
    const all = async (page) => { const d = await content(page); return JSON.stringify(Object.keys(d).sort().map((k) => [k, byId(d[k])])); };
    const of = (d, id) => ({ task: d.tasks.find((x) => x.id === id), events: byId(d.events.filter((e) => e.taskId === id && !e.undone)), sessions: byId(d.sessions.filter((s) => s.taskId === id)), pins: d.days.filter((x) => x.pins.includes(id)).map((x) => x.id) });

    // جهازان من نسخة واحدة: هناك نُقلت وثُبّتت وركّز عليها، وهنا أُعيدت تسميتها وثُبّتت
    const there = await open({ ctx: await context() });
    await quickAdd(there, 'todo', 'مشتركة');
    await focus(there, 'مشتركة', 10);
    const start = await save(there);
    await drag(there, card(there, 'مشتركة'), there.locator(`[data-drop-day="${WED}"]`));
    await saves(there);
    await goDay(there, WED);
    await cardMenu(there, 'مشتركة', 'تثبيت ضمن أهم ثلاث');
    await focus(there, 'مشتركة', 20);
    const text = await save(there);
    const id = JSON.parse(text).data.tasks[0].id;
    const source = of(await disk(there), id);

    const page = await open({ ctx: await context() });
    await load(page, start);
    await cardMenu(page, 'مشتركة', 'تعديل العنوان');
    await page.keyboard.press('Control+A'); await page.keyboard.type('نسختي'); await page.keyboard.press('Enter');
    await cardMenu(page, 'نسختي', 'تثبيت ضمن أهم ثلاث');
    await saves(page);
    await prefer(page, { language: lang });
    const t = say(lang);
    const before = of(await disk(page), id);
    eq([before.events.map((e) => e.type).sort(), before.sessions.length, before.pins], [['create', 'pin'], 1, [TUE]]);
    let merged = false;
    const merge = async () => {
      await page.locator('[data-focus="settings"]').first().click(); await settle(page);
      await restore(page, text);
      const choice = topDialog(page).locator('.option', { hasText: t(`backup.${policy}`) }).locator('input');
      if (await choice.count()) await choice.check(); else eq([policy, merged], ['theirs', true], 'لا سؤال حين لا يبقى اختلاف');
      merged = true;
      await topDialog(page).getByRole('button', { name: t('backup.mergeGo'), exact: true }).click();
      await saves(page);
      const said = await toasts(page);
      await page.keyboard.press('Escape'); await settle(page);
      return said;
    };
    const said = await merge();
    const data = await disk(page);
    const mine = of(data, id);
    const copy = data.tasks.find((x) => x.id !== id);
    const types = (x) => x.events.map((e) => e.type).sort();
    if (policy === 'mine') {
      eq(mine, before);
      eq(data.tasks.length, 1);
      assert.match(said, /اكتمل الدمج: بقيت مهمة واحدة كما هي/);
    } else if (policy === 'both') {
      eq(mine, before, 'الأصلية كما هي');
      const got = of(data, copy.id);
      eq([got.task.title, got.task.date, types(got), got.pins], ['مشتركة', WED, types(source), [WED]]);
      eq(got.sessions.map((s) => s.id), source.sessions.map((s) => s.id).filter((s) => !before.sessions.some((b) => b.id === s)), 'جلسة الملف وحدها، والمشتركة تبقى للأصلية');
      assert.match(said, /Merge complete: 1 task added as copies/);
    } else {
      eq([mine.task.title, mine.task.date, mine.pins, data.tasks.length], ['مشتركة', WED, [WED], 1]);
      eq([mine.events.map((e) => e.id), mine.sessions], [byId(new Map([...before.events, ...source.events].map((e) => [e.id, e])).values()).map((e) => e.id), source.sessions]);
      assert.match(said, /حُدّثت مهمة واحدة/);
    }
    // تكرار الاستيراد لا يكتب شيئًا، ولا إعادة الفتح
    const once = await all(page);
    const at = await rev(page);
    await merge(); await merge();
    eq([await all(page), await rev(page)], [once, at], 'الاستيراد المتكرر');
    await reload(page);
    eq(await all(page), once);
    // ما يراه المستخدم: التثبيت والوقت والسجل على المهمة الصحيحة
    const look = async (day, title) => {
      await goDay(page, day);
      const pins = await page.locator('.pin-chip').allTextContents();
      await card(page, title).locator('.card-title').click();
      await topDialog(page).locator('.history summary').click();
      await topDialog(page).locator('.history li').first().waitFor();
      const log = await topDialog(page).locator('.history li').count();
      await page.keyboard.press('Escape'); await settle(page);
      return [pins, log];
    };
    if (policy !== 'theirs') eq(await look(TUE, 'نسختي'), [['نسختي'], before.events.length]);
    if (policy === 'both') eq(await look(WED, 'مشتركة'), [['مشتركة'], source.events.length]);
    if (policy === 'theirs') eq(await look(WED, 'مشتركة'), [['مشتركة'], mine.events.length]);
    if (policy === 'mine') { await goDay(page, WED); eq(await page.locator('.pin-chip').count(), 0); }
  }])),

  '15 امتلاء التخزين: لا رسالة نجاح كاذبة ولا ضياع': async ({ open }) => {
    const page = await open();
    await seed(page, DESIGN);
    const before = await content(page);
    await fill(page, true);
    await page.locator('[data-focus="add-todo"]').click();
    await page.keyboard.type('كتبتها والقرص ممتلئ');
    await page.keyboard.press('Enter');
    await saves(page);
    const said = await toasts(page);
    assert.match(said, /تعذّر الحفظ على هذا الجهاز/);
    assert.match(said, /المساحة ممتلئة/);
    assert.ok(!/أُضيفت/.test(said + await page.locator('#live').textContent()));
    eq(await page.locator('.quick-input').inputValue(), 'كتبتها والقرص ممتلئ', 'النص باقٍ');
    eq(await titles(page, 'todo'), ['مراجعة المحاضرة', 'تصميم الواجهة'], 'اللوحة تعرض المحفوظ فقط');
    // السحب والإنجاز والتعديل تفشل كلها بأمان
    await drag(page, card(page, 'تصميم الواجهة'), inside(page, 'doing'));
    await card(page, 'ترتيب الملفات').locator('.check').click();
    await saves(page);
    eq(await content(page), before);
    eq(await board(page), { later: ['ترتيب الملفات', 'شراء دفتر جديد'], todo: ['مراجعة المحاضرة', 'تصميم الواجهة'], doing: ['كتابة التقرير'], done: ['إرسال البريد', 'دفع الفاتورة'] });
    eq(await page.locator('.toast.error').count(), 1, 'تنبيه واحد لكل ما لم يُحفظ');
    await card(page, 'مراجعة المحاضرة').locator('.card-title').click();
    await topDialog(page).getByLabel('الوصف').fill('وصف طويل كتبته للتو');
    await answer(page, 'حفظ');
    assert.match(await topDialog(page).textContent(), /تفاصيل المهمة/, 'الحوار يبقى مفتوحًا بالمسودة');
    eq(await topDialog(page).getByLabel('الوصف').inputValue(), 'وصف طويل كتبته للتو');
    // تنزيل نسخة تشمل ما لم يُحفظ
    const file = await download(page, () => page.locator('.toast-btn', { hasText: 'تنزيل نسخة' }).click());
    const rows = JSON.parse(file.text).data.tasks;
    assert.ok(rows.some((x) => x.title === 'كتبتها والقرص ممتلئ'));
    eq(rows.find((x) => x.title === 'مراجعة المحاضرة').description, 'وصف طويل كتبته للتو');
    eq(rows.find((x) => x.title === 'تصميم الواجهة').columnId, 'doing');
    // عودة المساحة ثم إعادة المحاولة تحفظ كل شيء مرة واحدة
    await fill(page, false);
    await toastDo(page, 'إعادة المحاولة');
    await saves(page);
    const now = await board(page);
    eq(now, { later: ['شراء دفتر جديد'], todo: ['مراجعة المحاضرة', 'كتبتها والقرص ممتلئ'], doing: ['كتابة التقرير', 'تصميم الواجهة'], done: ['إرسال البريد', 'دفع الفاتورة', 'ترتيب الملفات'] });
    eq((await saved(page, 'مراجعة المحاضرة'))[0].description, 'وصف طويل كتبته للتو');
    eq((await saved(page, 'كتبتها والقرص ممتلئ')).length, 1);
    eq(await page.locator('.toast.error').count(), 0);
    await reload(page);
    eq(await board(page), now);
  },

  '15ب حصة تخزين حقيقية لا تكفي الصورة': async ({ open, context, server }) => {
    const ctx = await context();
    const cdp = await ctx.newCDPSession(await ctx.newPage());
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(server.url).origin, quotaSize: 300_000 }); // قبل أول فتح، فالمتصفح يحتفظ بآخر حصة قرأها
    const page = await open({ ctx });
    await quickAdd(page, 'todo', 'قبل الامتلاء');
    // تشويش لوني لا ينضغط: الصورة بعد التصغير أكبر من المساحة الباقية
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 1000; const x = c.getContext('2d'); const d = x.createImageData(1280, 1000); for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, i + 65536)); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1]; });
    await card(page, 'قبل الامتلاء').locator('.card-title').click();
    await topDialog(page).getByLabel('الوصف').fill('نص مهم مع الصورة');
    await topDialog(page).locator('input[type=file]').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForSelector('dialog .cover.image.big img');
    await answer(page, 'حفظ');
    assert.match(await topDialog(page).textContent(), /تعذّر حفظ الصورة.*لا توجد مساحة كافية/);
    eq([(await saved(page, 'قبل الامتلاء'))[0].description, (await disk(page)).images.length], ['', 0], 'لم يُكتب شيء بعد');
    await answer(page, 'حفظ بدون الصورة');
    const [task] = await saved(page, 'قبل الامتلاء');
    eq([task.description, task.cover, (await disk(page)).images.length, await page.locator('dialog[open]').count()], ['نص مهم مع الصورة', null, 0, 0], 'النص محفوظ دون الصورة');
    return 'رفض المتصفح الكتابة فعليًا عند تجاوز حصة ٣٠٠ كيلوبايت، وحُفظ النص دون الصورة';
  },

  '15ج تعارض بين نافذتين': async ({ open, context }) => {
    const ctx = await context();
    const one = await open({ ctx });
    const [id] = await seed(one, [{ title: 'مشتركة', date: TUE }, { title: 'ثانية', date: TUE }]);
    const two = await open({ ctx });
    // حفظ من نافذة في الخلفية لا ينتظر عودتها إلى الواجهة
    await cardMenu(one, 'ثانية', 'تعديل العنوان');
    await one.keyboard.press('End');
    await one.keyboard.type('+');
    await one.keyboard.press('Enter');
    await two.waitForTimeout(200);
    eq((await saved(two, 'ثانية+')).length, 1);
    await one.bringToFront();
    await toastDo(one, 'تراجع');
    // تغيير متزامن من النافذتين: كلاهما محفوظ
    await Promise.all([quickAdd(one, 'todo', 'من الأولى'), quickAdd(two, 'todo', 'من الثانية')]);
    await saves(one); await saves(two);
    eq((await titles(one, 'todo')).sort(), ['ثانية', 'مشتركة', 'من الأولى', 'من الثانية'].sort());
    eq(await titles(one, 'todo'), await titles(two, 'todo'), 'النافذتان متطابقتان');
    // نافذة قديمة لا تكتب فوق الأحدث حتى لو لم يصلها الإشعار
    await two.evaluate(async () => { const { app } = await import(new URL('js/ui/ctx.js', document.baseURI).href); app.store.channel.onmessage = null; });
    await card(one, 'مشتركة').locator('.check').click();
    await saves(one);
    await two.bringToFront();
    await cardMenu(two, 'مشتركة', 'تعديل العنوان');
    await two.keyboard.press('Control+A');
    await two.keyboard.type('عنوان من الثانية');
    await two.keyboard.press('Enter');
    await saves(two);
    const task = (await disk(two)).tasks.find((x) => x.id === id);
    eq([task.title, task.columnId], ['عنوان من الثانية', 'done'], 'تغييرا النافذتين باقيان');
    // تعديل الحقل نفسه في نافذتين يسأل بدل الاستبدال
    await reload(two);
    await card(two, 'ثانية').locator('.card-title').click();
    await topDialog(two).getByLabel('عنوان المهمة').fill('ثانية معدّلة هنا');
    await one.bringToFront();
    await cardMenu(one, 'ثانية', 'تعديل العنوان');
    await one.keyboard.press('Control+A');
    await one.keyboard.type('ثانية معدّلة هناك');
    await one.keyboard.press('Enter');
    await saves(one);
    await two.bringToFront();
    await saves(two);
    await answer(two, 'حفظ');
    assert.match(await topDialog(two).textContent(), /تغيّرت هذه المهمة في نافذة أخرى/);
    eq((await saved(two, 'ثانية معدّلة هناك')).length, 1, 'لا شيء استُبدل بعد');
    await answer(two, 'حفظ تعديلاتي');
    eq((await saved(two, 'ثانية معدّلة هنا')).length, 1);
    eq((await disk(two)).tasks.length, 4);
  },

  '15د تعذّر قراءة التخزين عند الفتح': async ({ open, errors }) => {
    const page = await open({ wait: false, before: { fn: () => { const real = indexedDB.open.bind(indexedDB); if (!sessionStorage.getItem('ok')) IDBFactory.prototype.open = function open() { const r = real('x'); r.onupgradeneeded = () => {}; queueMicrotask(() => Object.defineProperty(r, 'error', { get: () => new DOMException('no', 'UnknownError') })); setTimeout(() => r.onerror?.(new Event('error')), 5); return new Proxy(r, { set: (t, k, v) => { if (k !== 'onsuccess') t[k] = v; return true; }, get: (t, k) => t[k] }); }; sessionStorage.setItem('ok', '1'); } } });
    await page.waitForSelector('.fatal');
    assert.match(await page.locator('.fatal').textContent(), /تعذّرت قراءة بياناتك.*لم يُحذف أي شيء/);
    assert.ok(errors.length && errors.every((e) => /UnknownError: no/.test(e)), 'الخطأ المتوقع وحده');
    errors.length = 0;
    await page.getByRole('button', { name: 'إعادة المحاولة' }).click();
    await ready(page);
    eq(await page.locator('.lane').count(), 4);
  },
};
