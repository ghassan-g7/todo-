import { answer, AROUND, assert, at, btn, card, cardMenu, choose, DESIGN, eq, pick, prefer, press, saves, say, seed, settle, shot, toastDo, topDialog, THU, TUE, WED } from './lib.mjs';

const LONG = 'مراجعة العقد النهائي مع الفريق القانوني والتأكد من كل الملاحق قبل إرسالها إلى العميل يوم الخميس صباحًا مع نسخة من https://example.com/docs/final-contract-v2.pdf';
const RICH = [
  ...DESIGN, ...AROUND,
  { title: LONG, date: TUE, col: 'todo', label: [['عقود وشؤون قانونية', 'teal'], ['عاجل', 'red'], ['مشروع', 'blue']], project: 'إطلاق المنتج', estimate: 95, priority: 'high', due: { date: TUE, time: '09:30' }, steps: [3, 7], links: [{ id: 'l1', url: 'https://example.com/a', label: 'المستند المرجعي للعقد' }], description: 'سطر أول\nسطر ثانٍ with English' },
  { title: 'Review pull request #42 وتحديث الوثائق', date: TUE, col: 'doing', priority: 'medium', due: { date: THU, time: null }, cover: { type: 'color', color: 'pink' } },
  { title: 'فكرة في الوارد', date: null }, { title: 'فكرة ثانية طويلة قليلًا لتجربة التفاف النص في الوارد على الشاشات الضيقة', date: null },
];

const open = (page, view) => async () => { await page.evaluate(async (v) => { const { app } = await import(new URL('js/ui/ctx.js', document.baseURI).href); app.go(v); }, view); await settle(page); };
export const closeAll = async (page) => {
  for (let i = 0; i < 6 && await page.locator('dialog[open]').count(); i++) {
    const drop = topDialog(page).getByRole('button', { name: /^(تجاهل|تجاهل التعديلات|Discard|Discard changes)$/ });
    if (await drop.count()) await drop.click(); else await page.keyboard.press('Escape');
    await settle(page);
  }
};

/** زر التبديل ظاهر، أو هو أول أمر في «خيارات اليوم» على أضيق الشاشات. */
const swap = async (page, label, menu) => {
  if (await btn(page, label).isVisible()) await press(page, label);
  else { await press(page, menu); await choose(page, label); }
};
/** يغلق التنبيهات كما يفعل المستخدم. قد ينتهي وقت التنبيه وحده قبل النقرة، فلا تفشل إلا إن بقي ظاهرًا. */
export const hush = async (page) => {
  const close = page.locator('.toast-x');
  for (let i = 0; i < 8 && await close.count(); i++) { await close.first().click({ timeout: 2000 }).catch(() => {}); await settle(page); }
  eq(await close.count(), 0, 'التنبيهات أُغلقت');
};

/** كل شاشة وحوار، بالترتيب. كل مشهد يبدأ بلا حوارات. t: نصوص اللغة المعروضة، و task و long و find من بيانات المشهد. */
export const scenes = (page, t, { task = 'تصميم الواجهة', long = LONG, find = 'مراجعة' } = {}) => ({
  board: async () => { await open(page, 'board')(); },
  toast: async () => { await cardMenu(page, task, t('card.archive')); },
  menu: async () => { await toastDo(page, t('common.undo')); await hush(page); await card(page, task).locator('.grip').click(); await settle(page); },
  column: async () => { await btn(page, t('lane.options', { column: t('column.todo') })).click(); await settle(page); },
  quick: async () => { await page.locator('[data-focus="add-todo"]').click(); await settle(page); },
  list: async () => { await page.keyboard.press('Escape'); await swap(page, t('day.asList'), t('day.menu')); },
  select: async () => { await press(page, t('list.select')); },
  details: async () => { await press(page, t('list.selectEnd')); await swap(page, t('day.asBoard'), t('day.menu')); await card(page, long).locator('.card-title').click(); await settle(page); },
  'details-end': async () => { await card(page, long).locator('.card-title').click(); await topDialog(page).locator('.dlg-body').evaluate((n) => { n.scrollTop = n.scrollHeight / 2; }); await settle(page); },
  new: async () => { await page.locator('.new-btn').click(); await settle(page); },
  picker: async () => { await press(page, t('day.pick')); },
  filter: async () => { await press(page, t('filter.button')); },
  rollover: async () => { await press(page, t('day.menu')); await choose(page, t('day.rollover')); },
  summary: async () => { await press(page, t('day.menu')); await choose(page, t('nav.summary')); },
  settings: async () => { await btn(page, t('nav.settings')).click(); await settle(page); },
  'settings-end': async () => { await btn(page, t('nav.settings')).click(); await topDialog(page).locator('.dlg-body').evaluate((n) => { n.scrollTop = n.scrollHeight; }); await settle(page); },
  calendar: open(page, 'calendar'),
  week: async () => { await page.locator('.calendar-view .seg button', { hasText: t('calendar.week') }).click(); await settle(page); },
  search: async () => { await open(page, 'search')(); await page.getByLabel(t('search.label')).fill(find); await page.locator('.filter-panel summary').click(); await settle(page); },
  inbox: open(page, 'inbox'), stats: open(page, 'stats'), archive: open(page, 'archive'), trash: open(page, 'trash'),
});

/** يفحص ما هو ظاهر الآن في الطبقة العليا. */
const audit = (page, { touch, lang = 'ar' }) => page.evaluate(({ touch, lang }) => {
  const out = [];
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  const seen = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1 && el.checkVisibility(); };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')?.split(' ').map((i) => document.getElementById(i)?.textContent).join(' ')
    || el.closest('label')?.textContent || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.textContent || el.title || '').trim();
  const tell = (el) => `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ').slice(0, 2).join('.')} «${(name(el) || '').slice(0, 26)}»`;
  /** الجزء الظاهر فعلاً بعد قصّ حاويات التمرير. */
  const visibleBox = (el) => {
    let { left, right, top: t, bottom } = el.getBoundingClientRect();
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') { const r = p.getBoundingClientRect(); left = Math.max(left, r.left); right = Math.min(right, r.right); t = Math.max(t, r.top); bottom = Math.min(bottom, r.bottom); }
      if (s.position === 'fixed') break;
    }
    return { left: Math.max(0, left), right: Math.min(vw, right), top: Math.max(0, t), bottom: Math.min(vh, bottom) };
  };

  if (document.documentElement.scrollWidth > vw || document.body.scrollWidth > vw) out.push(`تمرير أفقي للصفحة: ${document.body.scrollWidth} > ${vw}`);
  for (const box of top.querySelectorAll('.dlg-body, .page, .list-view, .day-view, .topbar, .date-head, .dlg-foot, .lane-list, .bottom-nav, .focus-bar, .notice')) {
    if (seen(box) && box.scrollWidth > box.clientWidth + 1) out.push(`محتوى أعرض من حاويته: ${box.className} ${box.scrollWidth} > ${box.clientWidth}`);
  }

  // نص مقصوص: كل عنصر فيه نص مباشر ويتجاوز حاوية تقصّه
  const TRUNCATED = '.pin-chip span, .focus-title, .mark.link bdi'; // اختصار مقصود بنقاط، والنص كامل في التفاصيل
  const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const texts = new Set();
  while (walker.nextNode()) if (walker.currentNode.textContent.trim() && walker.currentNode.parentElement.closest('option, .sr, select, script, #live') === null) texts.add(walker.currentNode.parentElement);
  const rgb = (c) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return c.startsWith('color(srgb') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  for (const el of texts) {
    if (!seen(el)) continue;
    const range = document.createRange(); range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    if (!el.matches(TRUNCATED)) {
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        if (['hidden', 'clip'].includes(s.overflowX) && (r.left < b.left - 1.5 || r.right > b.right + 1.5)) { out.push(`نص مقصوص أفقيًا: ${tell(el)}`); break; }
        if (['hidden', 'clip'].includes(s.overflowY) && !['auto', 'scroll'].includes(s.overflowX) && (r.top < b.top - 3 || r.bottom > b.bottom + 3) && !p.matches('textarea, .dlg, #app, body')) { out.push(`نص مقصوص عموديًا: ${tell(el)}`); break; }
        if (['auto', 'scroll'].includes(s.overflowX) || ['auto', 'scroll'].includes(s.overflowY) || s.position === 'fixed') break;
      }
    }
    // تباين النص مع خلفيته الفعلية
    const cs = getComputedStyle(el);
    const chain = [];
    let fade = 1;
    for (let p = el; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c[3] > 0) chain.push(c); fade *= Number(getComputedStyle(p).opacity); if (c[3] === 1) break; }
    if (fade < 1 || el.closest('button:disabled')) continue; // المعطّل مستثنى
    const bg = chain.reverse().reduce((acc, c) => over(c, acc), [255, 255, 255, 1]);
    const fg = over(rgb(cs.color), bg);
    const [a, b2] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b2 + 0.05);
    const px = parseFloat(cs.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < need) out.push(`تباين ${ratio.toFixed(2)} < ${need}: ${tell(el)}`);
  }

  for (const el of top.querySelectorAll('button, a[href], input, select, textarea, summary')) {
    if (!seen(el) || el.matches('.sr') || (top === document.body && el.closest('dialog'))) continue;
    const label = name(el);
    const own = el.closest('[dir="auto"]') || el.matches('a') || (el.closest('label') ?? el).querySelector('bdi, [dir="auto"], [lang]'); // نص كتبه المستخدم، أو اسم لغة مكتوب بها
    if (!label || (!own && !(lang === 'ar' ? /[؀-ۿ]/ : /[A-Za-z\d]/).test(label))) out.push(`بلا اسم بلغة الواجهة: ${tell(el)}`);
    if (el.disabled) continue;
    const target = el.matches('input[type="checkbox"], input[type="radio"]') ? el.closest('label') ?? el : el;
    const r = target.getBoundingClientRect();
    const v = visibleBox(target);
    const shown = v.right - v.left > r.width * 0.7 && v.bottom - v.top > r.height * 0.7;
    if (shown) {
      const x = (v.left + v.right) / 2;
      const y = (v.top + v.bottom) / 2;
      const hit = document.elementFromPoint(x, y);
      if (!(hit && (target.contains(hit) || hit.contains(target) && hit.closest('label') === target)) && (!hit?.closest('.toast') || vh >= 700 && el.matches('.add-btn, .topbar *, .bottom-nav *, .focus-bar *, .dlg-foot *'))) out.push(`محجوب: ${tell(el)} خلف ${hit ? tell(hit) : 'لا شيء'}`);
    }
    // أعمدة الرسم البياني لسبعة أيام: ٤٢ بكسلًا على شاشة ٣٦٠، وبديلها أسهم الفترة والجدول
    if (touch && (r.width < (el.matches('.bar-col') ? 42 : 43.5) || r.height < 43.5) && !el.matches('a.mark')) out.push(`هدف صغير ${Math.round(r.width)}×${Math.round(r.height)}: ${tell(el)}`);
  }
  return [...new Set(out)];
}, { touch, lang });

/** يمر على المشاهد كلها بمقاس واحد ويجمع ما يحتاج إصلاحاً. */
function sweep(size, { prefix, keep = [] }, lang = 'ar') {
  const t = say(lang);
  return async ({ open: start }) => {
    const page = await start({ now: at(2026, 11, 10, 11), ...size });
    if (size.font) { const cdp = await page.context().newCDPSession(page); await cdp.send('Page.enable'); await cdp.send('Page.setFontSizes', { fontSizes: { standard: size.font, fixed: Math.round(size.font * 0.8) } }); await settle(page); }
    await seed(page, RICH);
    if (lang !== 'ar') await prefer(page, { language: lang });
    const step = async (title, item) => { await hush(page); await cardMenu(page, title, item); };
    await step('مراجعة المحاضرة', t('card.pin'));
    await step('شراء دفتر جديد', t('card.archive'));
    await step('دفع الفاتورة', t('card.trash'));
    await step('ترتيب الملفات', t('card.toDate'));
    await pick(page, WED);
    await step('كتابة التقرير', t('card.focus'));
    await answer(page, t('focus.start'));
    await page.clock.runFor(33000); // يظهر تنبيه الموعد خلال نصف دقيقة
    await settle(page);
    await hush(page);
    const found = [];
    for (const [name, go] of Object.entries(scenes(page, t))) {
      await closeAll(page);
      await go();
      eq([await page.evaluate(() => document.documentElement.lang + document.documentElement.dir)], [lang === 'ar' ? 'arrtl' : 'enltr']);
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await settle(page);
        for (const issue of await audit(page, { touch: !!size.mobile, lang })) found.push(`${name}${theme === 'light' ? ' (فاتح)' : ''}: ${issue}`);
        if (keep.includes(name) || keep.includes(`${name}-${theme}`)) await shot(page, `${lang === 'ar' ? '' : `${lang}-`}${prefix}-${name}${theme === 'light' ? '-light' : ''}`);
      }
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    }
    await closeAll(page);
    assert.equal(found.length, 0, `${found.length} ملاحظة:\n${[...new Set(found.map((x) => x.replace(/^[^:]+: /, '')))].map((x) => `${x}  [${[...new Set(found.filter((f) => f.endsWith(`: ${x}`)).map((f) => f.split(':')[0]))].slice(0, 4).join('، ')}]`).join('\n')}`);
    return `${Object.keys(scenes(page, t)).length} شاشة وحوارًا في المظهرين`;
  };
}

/** يثبّت حالة المرور على كل زر ثم يعيد فحص التباين، فلا يختفي نص تحت الفأرة. */
async function hovers({ open: start }) {
  const page = await start({ now: at(2026, 11, 10, 11), width: 1586, height: 992 });
  await seed(page, RICH);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const found = [];
  const all = scenes(page, say('ar'));
  all.menu = async () => { await card(page, 'تصميم الواجهة').locator('.grip').click(); await settle(page); };
  all.toast = async () => { await all.board(); await cardMenu(page, 'تصميم الواجهة', 'أرشفة'); await page.locator('.toast-btn').first().waitFor(); };
  for (const name of ['board', 'menu', 'list', 'details', 'details-end', 'new', 'picker', 'filter', 'rollover', 'settings', 'calendar', 'week', 'search', 'inbox', 'stats', 'toast']) {
    await closeAll(page);
    if (name === 'details') { await press(page, 'عرض اللوحة'); await card(page, LONG).locator('.card-title').click(); await settle(page); } else await all[name]();
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'button, a[href], summary, .check, label.btn' });
    await Promise.all(nodeIds.map((nodeId) => cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] })));
    if (name === 'details') { // دليل أن حالة المرور مفعّلة فعلًا
      await settle(page);
      assert.notEqual(await topDialog(page).getByRole('button', { name: 'إلغاء', exact: true }).evaluate((n) => getComputedStyle(n).backgroundColor), 'rgba(0, 0, 0, 0)', 'لم تُفعّل حالة المرور');
    }
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await settle(page);
      for (const issue of await audit(page, { touch: false })) if (issue.startsWith('تباين')) found.push(`${name} ${theme}: ${issue}`);
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await Promise.all(nodeIds.map((nodeId) => cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }).catch(() => {})));
  }
  assert.equal(found.length, 0, [...new Set(found)].join('\n'));
  return 'كل زر في ١٥ شاشة، في المظهرين';
}

const ALL = ['board', 'toast', 'menu', 'list', 'details', 'details-end', 'new', 'picker', 'filter', 'rollover', 'summary', 'settings', 'settings-end', 'calendar', 'week', 'search', 'inbox', 'stats', 'archive', 'trash'];
const SIZES = {
  '20أ سطح المكتب ١٥٨٦×٩٩٢': [{ width: 1586, height: 992 }, { prefix: 'desktop', keep: ALL }],
  '20ب سطح المكتب ١٢٨٠×٧٢٠': [{ width: 1280, height: 720 }, { prefix: 'laptop', keep: ['board-dark'] }],
  '20ج نافذة ١٠٢٤×٧٦٨': [{ width: 1024, height: 768 }, { prefix: 'small', keep: ['board-dark'] }],
  '20د جوال ٣٩٠×٨٤٤ (محاكاة لمس)': [{ width: 390, height: 844, mobile: true }, { prefix: 'mobile', keep: ALL }],
  '20هـ جوال ٣٦٠×٧٤٠ (محاكاة لمس)': [{ width: 360, height: 740, mobile: true }, { prefix: 'mobile360', keep: ['board-dark', 'calendar-dark', 'details-dark', 'picker-dark', 'settings-dark'] }],
  '20و جوال أفقي ٧٤٠×٣٦٠ (محاكاة لمس)': [{ width: 740, height: 360, mobile: true }, { prefix: 'landscape', keep: ['board-dark', 'quick-dark'] }],
  '20ز جهاز لوحي ١١٨٠×٨٢٠ (محاكاة لمس)': [{ width: 1180, height: 820, mobile: true }, { prefix: 'tablet', keep: ['board-dark'] }],
  '20ح تكبير الصفحة ٢٠٠٪ على ١٥٨٦×٩٩٢': [{ width: 793, height: 496 }, { prefix: 'zoom200', keep: ['board-dark', 'details-dark'] }],
  '20ط خط المتصفح ٢٠ بكسل على ١٥٨٦×٩٩٢': [{ width: 1586, height: 992, font: 20 }, { prefix: 'font20', keep: ['board-dark'] }],
  '20ي خط المتصفح ٣٢ بكسل على ١٥٨٦×٩٩٢': [{ width: 1586, height: 992, font: 32 }, { prefix: 'font32', keep: ['board-dark'] }],
  '20ل شاشة عريضة ٢٥٦٠×١٤٤٠': [{ width: 2560, height: 1440 }, { prefix: 'wide', keep: ['board-dark'] }],
};
const inLanguage = (lang, suffix = '') => Object.fromEntries(Object.entries(SIZES).map(([name, [size, shots]]) => [`${name}${suffix}`, sweep(size, shots, lang)]));

export default { ...inLanguage('ar'), '20ك تباين حالات المرور': hovers, ...inLanguage('en', ' · English') };
