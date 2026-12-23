// اللغتان: اكتمال القاموسين، وصيغ العدد والتواريخ، وأسماء الأعمدة، والتفضيلات في النسخ الاحتياطية.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ar from '../../js/i18n/ar.js';
import en from '../../js/i18n/en.js';
import { language, parts, resolveLanguage, setLanguage, systemLanguage, tr, tx, val, words } from '../../js/core/i18n.js';
import { byName, clockText, count, dayName, dayNames, duration, hourText, longDate, monthNames, monthTitle, num, shortDate, timeText } from '../../js/core/text.js';
import { ruleText } from '../../js/core/recurrence.js';
import { ACCENTS, BACKGROUNDS, COLORS, columnName, columnThen, DEFAULT_COLUMNS, DEFAULT_PREFS, PRIORITIES, SORTS, STORES, UserError } from '../../js/core/schema.js';
import { duplicateColumn, renameColumn } from '../../js/app/columns.js';
import { addTask, moveToDate, placeTask } from '../../js/app/tasks.js';
import { buildBackup, keepLanguage, parseBackup } from '../../js/data/backup.js';
import { memory } from './harness.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const inEnglish = (fn) => { setLanguage('en'); try { return fn(); } finally { setLanguage('ar'); } };
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const sources = walk('js').filter((f) => !f.startsWith('js/i18n/')).map((f) => [f, readFileSync(join(root, f), 'utf8')]);
const TODAY = { today: '2026-11-10' };
const DAY = '2026-11-10';

test('القاموسان متطابقان في المفاتيح ومواضع القيم وبلا نص فارغ', () => {
  assert.deepEqual(Object.keys(en).filter((k) => !(k in ar)), [], 'مفاتيح إنجليزية بلا عربية');
  assert.deepEqual(Object.keys(ar).filter((k) => !(k in en)), [], 'مفاتيح عربية بلا إنجليزية');
  const slots = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const key of Object.keys(ar)) {
    if (key.startsWith('count.')) {
      for (const [pack, locale] of [[ar, 'ar'], [en, 'en']]) {
        for (const form of new Intl.PluralRules(locale).resolvedOptions().pluralCategories) assert.ok(pack[key][form], `${key}.${form} (${locale})`);
      }
      continue;
    }
    assert.ok(ar[key].trim() && en[key].trim(), key);
    assert.equal(slots(ar[key]), slots(en[key]), `مواضع القيم في ${key}`);
  }
});

test('كل نص بلغته: لا عربية في القاموس الإنجليزي ولا كلمات إنجليزية منسية في العربي', () => {
  const allowed = /JSON|JPEG|PNG|WebP|https|Enter/g;
  for (const [key, value] of Object.entries(en)) assert.doesNotMatch(JSON.stringify(value), /[\u0600-\u06FF]/, key);
  for (const [key, value] of Object.entries(ar)) {
    const text = typeof value === 'string' ? value : Object.values(value).join(' ');
    assert.doesNotMatch(text.replace(/\{\w+\}/g, '').replace(allowed, ''), /[A-Za-z]/, key);
  }
});

test('كل مفتاح في الشيفرة موجود في القاموس، وكل مفتاح في القاموس مستخدم', () => {
  const used = new Set();
  const heads = new Set();
  for (const [file, text] of sources) {
    for (const [, quote, body] of text.matchAll(/(['`])([a-z]+\.[\w.$|{} ?'?:!=-]*?)\1/gi)) {
      if (quote === '`' && body.includes('${')) heads.add(body.slice(0, body.indexOf('${')));
      else if (body in ar) used.add(body);
      else if (/^(tr|tx|words|parts)$/.test(text.slice(0, text.indexOf(`${quote}${body}${quote}`)).match(/(\w+)\($/)?.[1] ?? '')) assert.fail(`${file}: مفتاح مفقود ${body}`);
    }
  }
  const dynamic = [...heads, 'background.'].filter((x) => /^[a-z]+\./i.test(x)); // swatches(names: 'background')
  const unused = Object.keys(ar).filter((k) => !used.has(k) && !dynamic.some((d) => k.startsWith(d)));
  assert.deepEqual(unused, []);
  // المفاتيح المركّبة من قيم البيانات
  const made = [
    ...COLORS.map((k) => `color.${k}`), ...ACCENTS.map((k) => `color.${k}`), ...BACKGROUNDS.map((k) => `background.${k}`), ...[...PRIORITIES, 'none'].map((k) => `priority.${k}`),
    ...SORTS.map((k) => `sort.${k}`), ...DEFAULT_COLUMNS.map((c) => `column.${c.id}`), ...STORES.map((k) => `store.${k}`),
    ...['board', 'calendar', 'archive', 'inbox', 'stats', 'trash', 'search'].map((k) => `nav.${k}`), ...['ready', 'preparing', 'failed', 'unsupported', 'unknown'].map((k) => `offline.${k}`),
    ...['move', 'archive', 'trash'].flatMap((v) => ['all', 'active', 'done', 'picked'].map((k) => `list.${v}.${k}`)), ...['Added', 'Updated', 'Copies', 'Kept'].map((k) => `backup.merged${k}`),
    ...['off', 'daily', 'weekly', 'monthly'].map((k) => `repeat.${k}`), ...['status', 'priority', 'timing', 'label', 'project'].map((k) => `filter.${k}`), ...['overdue', 'today', 'week', 'none'].map((k) => `timing.${k}`),
    ...['import', 'complete', 'reopen', 'archive', 'delete', 'restore', 'pin', 'unpin'].map((k) => `event.${k}`), ...['day', 'week', 'month'].flatMap((k) => [`stats.${k}`, `stats.tiles.${k}`]),
  ];
  assert.deepEqual(made.filter((k) => !(k in ar) || !(k in en)), []);
});

test('لا نص واجهة خارج القاموسين', () => {
  const kept = { 'js/core/text.js': /٠١٢٣٤٥٦٧٨٩|\[[٠۰]-[٩۹]\]|الاثنين|\/g, '/, 'js/core/schema.js': /id: '(later|todo|doing|done)'/, 'js/ui/settings.js': /'العربية'|'ع'/ }; // أرقام وتطبيع بحث، وأسماء محفوظة، واسم اللغة بلغتها
  for (const [file, text] of sources) {
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\*.*?\*\/|\/\/.*$|^\s*(\/\*\*|\*).*$/g, '');
      if (/[\u0600-\u06FF]/.test(code) && !kept[file]?.test(line)) assert.fail(`${file}:${i + 1} ${line.trim()}`);
    });
  }
});

test('لغة الجهاز: العربية بكل لهجاتها، وما سواها إنجليزية', () => {
  for (const tag of ['ar', 'ar-EG', 'AR-sa', 'ar-u-nu-latn']) assert.equal(systemLanguage(tag), 'ar', tag);
  for (const tag of ['en', 'en-GB', 'fr-FR', 'arn', 'ary-MA', 'fa', 'he', '', undefined]) assert.equal(systemLanguage(tag ?? ''), 'en', String(tag));
  assert.deepEqual([resolveLanguage('ar'), resolveLanguage('en'), resolveLanguage(undefined), resolveLanguage('xx')], ['ar', 'en', 'ar', 'ar']);
});

test('boot.js يختار اللغة والمظهر نفسيهما قبل أول رسم', () => {
  const boot = readFileSync(join(root, 'js/boot.js'), 'utf8');
  const start = ({ look, tag = 'ar', light = false }) => {
    const meta = {};
    const document = { documentElement: { dataset: {} }, querySelector: () => meta, title: 'مهامي' };
    vm.runInNewContext(boot, { document, navigator: { language: tag }, matchMedia: () => ({ matches: light }), localStorage: { getItem: () => (typeof look === 'string' || look === undefined ? look ?? null : JSON.stringify(look)) } });
    const { lang, dir, dataset } = document.documentElement;
    return [lang, dir, dataset.theme, dataset.bg, dataset.accent, document.title, meta.content ?? 'dark'];
  };
  assert.deepEqual(start({ tag: 'en-US', light: true }), ['ar', 'rtl', 'dark', 'plain', 'mint', 'مهامي', 'dark'], 'مستخدم جديد: عربية وداكنة مهما كان جهازه');
  assert.deepEqual(start({ look: '{تالف' }).slice(0, 3), ['ar', 'rtl', 'dark']);
  assert.deepEqual(start({ look: { theme: 'light', background: 'sand', accent: 'pink' } }), ['ar', 'rtl', 'light', 'sand', 'pink', 'مهامي', '#f3f5f9'], 'مستخدم سابق: مظهره محفوظ ولغته العربية');
  assert.deepEqual(start({ look: { language: 'en', theme: 'dark' } }).slice(0, 6), ['en', 'ltr', 'dark', 'plain', 'mint', 'Mahami']);
  for (const tag of ['ar', 'ar-EG', 'AR', 'en', 'fr', 'arn', 'fa-IR', '']) assert.equal(start({ look: { language: 'system', theme: 'system' }, tag, light: true })[0], systemLanguage(tag), tag);
  assert.equal(start({ look: { theme: 'system' }, light: false })[2], 'dark');
});

test('صيغ العدد في اللغتين', () => {
  const list = [0, 1, 2, 3, 10, 11, 99, 100, 101, 1234];
  assert.deepEqual(list.map((n) => count(n, 'task')), ['لا مهام', 'مهمة واحدة', 'مهمتان', '٣ مهام', '١٠ مهام', '١١ مهمة', '٩٩ مهمة', '١٠٠ مهمة', '١٠١ مهمة', '١٬٢٣٤ مهمة']);
  assert.deepEqual(inEnglish(() => list.map((n) => count(n, 'task'))), ['0 tasks', '1 task', '2 tasks', '3 tasks', '10 tasks', '11 tasks', '99 tasks', '100 tasks', '101 tasks', '1,234 tasks']);
  assert.deepEqual([duration(45), duration(60), duration(95)], ['٤٥ دقيقة', 'ساعة', 'ساعة و٣٥ دقيقة']);
  assert.deepEqual(inEnglish(() => [duration(45), duration(60), duration(95), num(3.25), clockText(3900)]), ['45 min', '1 hr', '1 hr 35 min', '3.3', '1:05:00']);
});

test('التواريخ والأوقات في اللغتين، دون أي انزياح مع توقيت الجهاز', () => {
  assert.deepEqual([longDate(DAY, TODAY), shortDate(DAY, TODAY), longDate('2027-01-02', TODAY), monthTitle(2026, 11), dayName('2026-11-09'), timeText('09:30'), timeText('00:05'), hourText('15')],
    ['الثلاثاء، ١٠ نوفمبر', '١٠ نوفمبر', 'السبت، ٢ يناير ٢٠٢٧', 'نوفمبر ٢٠٢٦', 'الإثنين', '٩:٣٠ ص', '١٢:٠٥ ص', '٣ م']);
  assert.deepEqual(inEnglish(() => [longDate(DAY, TODAY), shortDate(DAY, TODAY), longDate('2027-01-02', TODAY), shortDate('2027-01-02', TODAY), monthTitle(2026, 11), dayName('2026-11-11', 'short'), timeText('09:30'), timeText('00:05'), hourText('15')]),
    ['Tuesday, November 10', 'Nov 10', 'Saturday, January 2, 2027', 'Jan 2, 2027', 'November 2026', 'Wed', '9:30 AM', '12:05 AM', '3 PM']);
  assert.deepEqual([dayNames(), dayNames('short')].map((x) => x.join()), Array(2).fill('الأحد,الإثنين,الثلاثاء,الأربعاء,الخميس,الجمعة,السبت'));
  assert.deepEqual(inEnglish(() => [dayNames('short').join(), monthNames()[0], monthNames()[11]]), ['Sun,Mon,Tue,Wed,Thu,Fri,Sat', 'January', 'December']);
  assert.equal(monthNames().join(), 'يناير,فبراير,مارس,أبريل,مايو,يونيو,يوليو,أغسطس,سبتمبر,أكتوبر,نوفمبر,ديسمبر');
});

test('قواعد التكرار في اللغتين', () => {
  const rules = [null, { freq: 'daily', end: null }, { freq: 'weekly', weekdays: [4, 2], end: null }, { freq: 'weekly', weekdays: [0, 1, 2, 3, 4, 5, 6], end: null }, { freq: 'monthly', monthDay: 31, end: null }];
  assert.deepEqual(rules.map(ruleText), ['بلا تكرار', 'يوميًا', 'أسبوعيًا: الثلاثاء، الخميس', 'يوميًا', 'شهريًا، يوم ٣١']);
  assert.deepEqual(inEnglish(() => rules.map(ruleText)), ['Does not repeat', 'Every day', 'Weekly on Tuesday, Thursday', 'Every day', 'Monthly on day 31']);
});

test('القيم المكتوبة باتجاه مخالف معزولة، والنص المؤجل يتبع اللغة', () => {
  assert.equal(tr('card.complete', { title: 'Review PR (#4)' }), 'إنجاز \u2068Review PR (#4)\u2069');
  assert.equal(tr('card.complete', { title: 'كتابة' }), 'إنجاز كتابة');
  assert.equal(inEnglish(() => tr('card.complete', { title: 'كتابة التقرير' })), 'Complete \u2068كتابة التقرير\u2069');
  assert.equal(tr('card.complete', { title: '$& {title} $1' }), 'إنجاز \u2068$& {title} $1\u2069', 'نص المستخدم لا يُفسَّر');
  assert.deepEqual(parts('new.whereInbox', { inbox: 1 }), ['ستُضاف إلى ', 1, ' بلا تاريخ']);
  const later = tx('move.archivedMany', { tasks: () => count(3, 'task') });
  assert.deepEqual([val(later), inEnglish(() => val(later)), val('نص المستخدم')], ['أُرشفت ٣ مهام', '3 tasks archived', 'نص المستخدم']);
  const error = new UserError('error.titleLong', { n: 200 });
  assert.deepEqual([error.message, inEnglish(() => error.message)], ['العنوان أطول من 200 حرف', 'The title is longer than 200 characters']);
  assert.equal(words('مفتاح.غير.موجود'), 'مفتاح.غير.موجود');
  assert.equal(language(), 'ar');
  assert.equal(setLanguage('fr'), false);
});

test('ترتيب الأسماء حسب لغة الواجهة', () => {
  const rows = ['ياء', 'Zeta', 'ألف', 'alpha'].map((name) => ({ name }));
  assert.deepEqual([...rows].sort(byName).map((x) => x.name).filter((x) => /[\u0600-\u06ff]/.test(x)), ['ألف', 'ياء']);
  assert.deepEqual(inEnglish(() => [...rows].sort(byName).map((x) => x.name)).filter((x) => /[a-z]/.test(x)), ['alpha', 'Zeta']);
});

test('الأعمدة المدمجة تُترجم دون تغيير المحفوظ، والمخصصة تبقى كما كُتبت', () => {
  const m = memory();
  const col = (id) => m.state.columns.get(id);
  const names = () => ['later', 'todo', 'doing', 'done'].map((id) => columnName(col(id)));
  assert.deepEqual(names(), ['لاحقًا', 'للإنجاز', 'قيد التنفيذ', 'منجزة']);
  assert.deepEqual(inEnglish(names), ['Later', 'To do', 'In progress', 'Done']);
  assert.equal(col('todo').name, 'للإنجاز', 'المحفوظ لم يتغير');
  // إعادة تسمية: تثبت في اللغتين، حتى لو طابقت الاسم المحفوظ بلغة أخرى
  m.run((t) => renameColumn(t, 'doing', 'جارٍ مع الفريق'));
  inEnglish(() => m.run((t) => renameColumn(t, 'later', 'لاحقًا')));
  assert.deepEqual(inEnglish(names), ['لاحقًا', 'To do', 'جارٍ مع الفريق', 'Done']);
  assert.deepEqual(names(), ['لاحقًا', 'للإنجاز', 'جارٍ مع الفريق', 'منجزة']);
  // كتابة الاسم المدمج نفسه تعيده إلى الترجمة
  inEnglish(() => m.run((t) => renameColumn(t, 'doing', 'In progress')));
  assert.deepEqual([columnName(col('doing')), inEnglish(() => columnName(col('doing')))], ['قيد التنفيذ', 'In progress']);
  // نسخة العمود اسمها مخصص بلغة وقت إنشائها
  const copy = inEnglish(() => m.run((t) => duplicateColumn(t, 'todo')));
  assert.equal(columnName(m.state.columns.get(copy.id)), 'To do (copy)');
  // اسم سابق لإضافة اللغات، بلا علامة renamed
  assert.equal(inEnglish(() => columnName({ id: 'todo', name: 'مهام الأسبوع' })), 'مهام الأسبوع');
  assert.equal(columnName(undefined), '');
});

test('سجل المهمة يعرض اسم العمود وقت الحدث: المدمج مترجم والمخصص كما كان', () => {
  const m = memory();
  const { id } = m.run((t) => addTask(t, { title: 'مهمة', date: DAY, columnId: 'todo' }));
  m.run((t) => placeTask(t, id, { columnId: 'doing' }));
  m.run((t) => renameColumn(t, 'later', 'Someday'));
  m.run((t) => placeTask(t, id, { columnId: 'later' }));
  const shown = () => [...m.events.values()].filter((e) => e.type === 'stage').map(columnThen);
  assert.deepEqual(shown(), ['قيد التنفيذ', 'Someday']);
  assert.deepEqual(inEnglish(shown), ['In progress', 'Someday']);
});

test('تبديل اللغة لا يغيّر أي بيانات', () => {
  const m = memory();
  const { id } = m.run((t) => addTask(t, { title: 'تقرير Q4', date: DAY, columnId: 'todo', description: 'وصف' }));
  m.run((t) => moveToDate(t, id, '2026-11-11'));
  const before = JSON.stringify(m.dump());
  inEnglish(() => { for (const c of m.state.columns.values()) columnName(c); longDate(DAY); JSON.stringify(m.dump()); });
  assert.equal(JSON.stringify(m.dump()), before);
});

test('النسخة الاحتياطية تحفظ اللغة، والنسخ السابقة تبقى مقبولة', () => {
  const m = memory();
  const prefs = (data) => data.meta.find((x) => x.id === 'prefs');
  const write = (fields) => { const file = buildBackup({ ...m.dump(), meta: [{ ...DEFAULT_PREFS, ...fields }] }); return JSON.stringify(file); };
  const file = JSON.parse(write({ language: 'en', theme: 'system' }));
  assert.equal(file.format, 1, 'الصيغة نفسها، فيقرؤها الإصدار السابق أيضًا');
  const { data } = parseBackup(JSON.stringify(file));
  assert.deepEqual([prefs(data).language, prefs(data).theme], ['en', 'system']);
  assert.equal(prefs(keepLanguage(data, 'ar')).language, 'en', 'لغة الملف محفوظة فيه');
  // ملف أُنشئ قبل اختيار اللغة: تبقى اللغة الحالية ويُستعاد المظهر
  const old = JSON.parse(write({ theme: 'light', accent: 'pink' }));
  delete old.data.meta[0].language;
  const restored = keepLanguage(parseBackup(JSON.stringify(old)).data, 'en');
  assert.deepEqual([prefs(restored).language, prefs(restored).theme, prefs(restored).accent], ['en', 'light', 'pink']);
  // قيمة غير معروفة أو تفضيلات غائبة
  assert.equal(prefs(keepLanguage(parseBackup(write({ language: 'xx' })).data, 'system')).language, 'system');
  const none = JSON.parse(write({}));
  none.data.meta = [];
  assert.equal(prefs(keepLanguage(parseBackup(JSON.stringify(none)).data, 'en')).language, 'en');
  // علامة الاسم المخصص تعود مع العمود
  m.run((t) => renameColumn(t, 'todo', 'Sprint'));
  const back = parseBackup(write({})).data.columns.find((c) => c.id === 'todo');
  assert.deepEqual([back.name, back.renamed], ['Sprint', true]);
  file.data.columns[0].renamed = 'yes';
  assert.throws(() => parseBackup(JSON.stringify(file)), /«الأعمدة»/);
  assert.throws(() => inEnglish(() => { try { parseBackup('{'); } catch (e) { assert.match(e.message, /isn’t valid JSON/); throw e; } }));
});
