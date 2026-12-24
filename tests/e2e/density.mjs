import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { start, OUT, TUE, WED, THU, goDay, press, prefer, seed, settle, drag, card, inside, saves, titles, eq, assert, AROUND } from './lib.mjs';


const out = process.env.MAHAMI_SHOTS ?? OUT;
mkdirSync(out, { recursive: true });
const lab = await start();
const results = [];
const sizes = [[1280,575],[1280,720],[1366,768],[1440,900],[1536,864],[1920,1080],[2560,1440],[390,844],[360,800]];
const shot = async (page, name) => {
  await settle(page);
  await page.screenshot({ path: join(out, name + '.png') });
};
const rows = [
  'دورة التصوير|اختيار وجهة السفر|تنظيم الصور|تجربة وصفة جديدة|تجديد المكتبة|قراءة كتاب|تعلّم اختصارات لوحة المفاتيح|ترتيب المكتب|استكشاف مسار جديد|التخطيط للإجازة',
  'مراجعة المحاضرة|شراء دفتر|متابعة الطلب|تجهيز العرض|تحديد موعد|الاتصال بالفريق|كتابة ملخص الاجتماع الأسبوعي وإرساله|زيارة المكتبة|تسجيل الملاحظات|حجز القاعة',
  'تصميم الواجهة|اختبار التطبيق|كتابة التقرير|ترتيب الأولويات|توثيق التغييرات|تدقيق المحتوى|مراجعة الخطة مع فريق المشروع|مقارنة النتائج|تحديث الجدول|تنظيم المراجع',
  'إرسال البريد|دفع الفاتورة|قراءة الرسائل|نسخ الملفات|مراجعة الحساب|تحديث التقويم|تأكيد مواعيد الأسبوع مع الفريق|إغلاق الطلب|رفع المستندات|مراجعة الملخص',
].flatMap((line, c) => line.split('|').map((title, i) => ({
  title, date: TUE, col: ['later','todo','doing','done'][c],
  ...(i === 5 && c !== 1 && { label: [['هواية','green'],['عمل','blue'],['مشروع','purple'],['تنظيم','red']][c] }),
  ...(i === 6 && { description: 'ملاحظات المشروع', estimate: 30 }),
  ...(i === 7 && { steps: [2,4] }), ...(i === 8 && { due: { date: THU, time: '14:00' } }),
})));
async function measure(page, name) {
  const m = await page.evaluate(() => {
    const height = (q) => Math.round(document.querySelector(q).getBoundingClientRect().height * 10) / 10;
    const lists = [...document.querySelectorAll('.lane-list')];
    const visible = lists.map((l) => {
      const b = l.getBoundingClientRect();
      return [...l.querySelectorAll('[data-card]')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= b.top - .5 && r.bottom <= Math.min(b.bottom, innerHeight) + .5 && r.x >= 0 && r.right <= innerWidth + 1;
      }).length;
    });
    const overflow = [...document.querySelectorAll('.card-title,.day,.lane-head,.date-head,.topbar,.week,.day-view')].filter((el) => el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2).map(el => el.className);
    const { lang, dataset: {density,theme} } = document.documentElement;
    return { width: innerWidth, height: innerHeight, lang, density, theme, header: height('.topbar'), date: height('.date-head'), week: height('.week'), card: height('.lane-list [data-card]'), visible, overflow };
  });
  results.push({ name, ...m });
  if (m.overflow.length) console.log('overflow', name, m.overflow.slice(0,3));
  return m;
}
let old;
try {
  const home = process.env.MAHAMI_BASE;
  if (home) {
    old = lab.server;
    const current = old.root;
    old.root = home;
    const ctx = await lab.context({ width:1280, height:575, home:old.url });
    const page = await lab.open({ctx,url:old.url});
    await seed(page,[...rows,...AROUND]);
    await measure(page,'before'); await shot(page,'before');
    await lab.clean();
    old.root = current; old = null;
  }
  const p = await lab.open({ width:1280, height:575 });
  await seed(p,[...rows,...AROUND]);
  await p.evaluate(() => document.fonts.ready);
  await shot(p,'after');
  for (const [width,height] of sizes) {
    await p.setViewportSize({ width, height });
    for (const language of ['ar','en']) for (const theme of ['dark','light']) for (const density of ['compact','comfortable','spacious']) {
      await prefer(p,{ language, theme, density });
      const name = [width,height,language,theme,density].join('-');
      const m = await measure(p,name);
      eq([m.lang,m.theme,m.density],[language,theme,density]);
      if ((width === 1280 && height === 575 && language === 'ar' && theme === 'dark') ||
          (width === 1440 && density === 'compact') || (width === 390 && density === 'comfortable') ||
          (width === 360 && density === 'compact' && language === 'ar' && theme === 'dark')) await shot(p,name);
    }
    console.log(width,height,results.at(-12).visible,results.at(-12).card);
  }
  await p.setViewportSize({width:1366,height:768});
  await prefer(p,{language:'ar',density:'compact',theme:'dark'});
  await press(p,'الإعدادات'); await shot(p,'settings'); await p.keyboard.press('Escape');
  await settle(p);
  const task = rows[0].title;
  await drag(p,card(p, task),inside(p,'todo'),{hold:true}); await shot(p,'drag');
  await p.keyboard.press('Escape'); await p.mouse.up(); await settle(p);
  for (const d of [TUE,WED,THU]) {
    await goDay(p,d); eq((await titles(p,'later')).length,10); await shot(p,'later-'+d);
  }
  await drag(p,card(p,task),inside(p,'todo')); await saves(p);
  eq((await titles(p,'later')).length,9); eq(await titles(p,'todo'),[task]);
  await shot(p,'scheduled'); await goDay(p,WED);
  eq((await titles(p,'later')).length,9); eq(await titles(p,'todo'),['قراءة الفصل']);
  await shot(p,'after-schedule');
  await prefer(p,{language:'en',theme:'light'}); await press(p,'Settings'); await shot(p,'settings-en');
  eq(lab.errors,[]); eq(lab.foreign,[]);
  assert.ok(results.filter(x=>x.density==='compact' && x.width>=1280).every(x=>Math.min(...x.visible)>=4));
  eq(results.filter(x=>x.overflow.length),[]);
} finally {
  writeFileSync(join(out,'measurements.json'),JSON.stringify(results,null,2));
  await lab.close(); await old?.close();
}
