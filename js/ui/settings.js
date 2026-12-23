// الإعدادات: المظهر والتنظيم والتنبيهات والنسخ الاحتياطي والعمل دون اتصال.
import { ACCENTS, APP_VERSION, BACKGROUNDS, COLORS, DEFAULT_PREFS } from '../core/schema.js';
import { count, digits, duration } from '../core/text.js';
import { deleteTag, saveTag, setPrefs } from '../app/organize.js';
import { readLegacy } from '../data/legacy.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { confirm, openDialog, promptText, toast } from './overlay.js';
import { saved } from './commands.js';
import { checkForUpdate, installApp } from './pwa.js';
import { confirmPersist, downloadLegacy, exportBackup, importFile, legacyDialog } from './transfer.js';

const LOOK = ['theme', 'background', 'accent', 'dayView'];
const pref = (fields) => app.run((t) => setPrefs(t, fields));

const segment = (label, key, options) => h('div.setting', h('span', label), h('div.seg', { role: 'group', 'aria-label': label },
  Object.entries(options).map(([k, name]) => h('button', { type: 'button', 'aria-pressed': String(app.prefs[key] === k), onClick: () => pref({ [key]: k }) }, name))));

function manage(store, noun) {
  const all = [...app.state[store].values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const uses = (id) => [...app.state.tasks.values()].filter((x) => (store === 'labels' ? x.labels.includes(id) : x.projectId === id)).length;
  return [
    !all.length && h('small', `لا توجد ${noun} بعد. أضفها من تفاصيل أي مهمة.`),
    h('ul.manage', all.map((x) => h('li', { 'data-key': x.id },
      h('select.color-pick', { 'aria-label': `لون ${x.name}`, value: x.color, 'data-color': x.color, onChange: (e) => app.run((t) => saveTag(t, store, { ...x, color: e.target.value })) },
        Object.entries(COLORS).map(([k, name]) => h('option', { value: k, selected: k === x.color }, name))),
      h('span.grow.named', h('span', { dir: 'auto' }, x.name), h('small', count(uses(x.id), 'task'))),
      iconButton('edit', `إعادة تسمية ${x.name}`, { onClick: async () => { const name = await promptText({ title: 'إعادة تسمية', label: 'الاسم', value: x.name }); if (name) await app.run((t) => saveTag(t, store, { ...x, name })); } }),
      iconButton('trash', `حذف ${x.name}`, { onClick: async () => {
        if (await confirm(`حذف «${x.name}»`, `ستُزال من ${count(uses(x.id), 'task')}. المهام نفسها لا تُحذف.`, 'حذف', true)) {
          await app.run((t) => deleteTag(t, store, x.id), { onSuccess: ({ op }) => saved(`حُذفت «${x.name}»`, op) });
        }
      } })))),
  ];
}

async function toggleNotifications(on) {
  if (!on) { await pref({ systemNotifications: false }); return; }
  if (!('Notification' in window)) { toast('هذا المتصفح لا يدعم إشعارات النظام. تبقى التنبيهات داخل التطبيق', { kind: 'error' }); return; }
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission === 'granted') await pref({ systemNotifications: true });
  else { toast('لم يُمنح إذن الإشعارات. تبقى التنبيهات داخل التطبيق', { kind: 'error' }); app.render(); }
}

const OFFLINE = {
  ready: ['check', 'جاهز للعمل دون اتصال'],
  preparing: ['download', 'يجري تجهيز العمل دون اتصال…'],
  failed: ['alert', 'لم يكتمل تجهيز العمل دون اتصال. ستُعاد المحاولة عند الاتصال'],
  unsupported: ['alert', 'هذا المتصفح لا يدعم العمل دون اتصال'],
  unknown: ['clock', 'يجري التحقق…'],
};

export function openSettings() {
  let usage = null;
  let persisted = null;
  const measure = async () => {
    try { usage = (await navigator.storage?.estimate?.())?.usage ?? null; persisted = (await navigator.storage?.persisted?.()) ?? null; } catch { /* المتصفح لا يوفّر القياس */ }
    d.refresh();
  };
  const sec = (name, title, ...content) => h('section.form-sec', { 'data-key': title }, h('h3', icon(name), title), content);

  const d = openDialog({
    title: 'الإعدادات', className: 'settings',
    render: () => {
      const { prefs, state, ui } = app;
      const [glyph, text] = OFFLINE[ui.pwa.offline];
      const hasOld = !!readLegacy();
      const templates = [...state.templates.values()];
      return [
        sec('sun', 'المظهر',
          segment('السمة', 'theme', { dark: 'داكنة', light: 'فاتحة', system: 'حسب الجهاز' }),
          segment('عرض اليوم', 'dayView', { board: 'لوحة', list: 'قائمة' }),
          h('div.setting', h('span', 'الخلفية'), h('div.swatches', { role: 'group', 'aria-label': 'الخلفية' }, Object.entries(BACKGROUNDS).map(([k, name]) => h('button.swatch.bg', { type: 'button', 'data-bg-sample': k, 'aria-label': name, title: name, 'aria-pressed': String(prefs.background === k), onClick: () => pref({ background: k }) })))),
          h('div.setting', h('span', 'اللون المميز'), h('div.swatches', { role: 'group', 'aria-label': 'اللون المميز' }, Object.entries(ACCENTS).map(([k, name]) => h('button.swatch', { type: 'button', 'data-color': k, 'aria-label': name, title: name, 'aria-pressed': String(prefs.accent === k), onClick: () => pref({ accent: k }) })))),
          h('button.btn', { type: 'button', disabled: LOOK.every((k) => prefs[k] === DEFAULT_PREFS[k]), onClick: () => pref(Object.fromEntries(LOOK.map((k) => [k, DEFAULT_PREFS[k]]))) }, 'استعادة المظهر الافتراضي'),
          h('small', 'استعادة المظهر لا تغيّر مهامك.')),
        sec('download', 'النسخ الاحتياطي',
          h('p', 'بياناتك محفوظة في هذا المتصفح على هذا الجهاز فقط، ولكل متصفح وجهاز نسخته المستقلة. مسح بيانات الموقع أو تغيير الجهاز قد يفقدك الوصول إليها. احتفظ بنسخة احتياطية، واستخدمها لنقل بياناتك يدويًا.'),
          h('div.field-row',
            h('button.btn.primary', { type: 'button', onClick: () => exportBackup() }, icon('download'), 'تنزيل نسخة احتياطية'),
            h('label.btn.file', icon('upload'), 'استعادة من ملف', h('input.sr', { type: 'file', accept: '.json,application/json', 'data-role': 'import', onChange: (e) => { const [file] = e.target.files; e.target.value = ''; if (file) importFile(file); } }))),
          hasOld && h('div.field-row',
            h('button.btn', { type: 'button', onClick: () => legacyDialog(readLegacy()) }, 'استيراد القائمة السابقة'),
            h('button.btn', { type: 'button', onClick: () => downloadLegacy() }, 'تنزيل القائمة السابقة'))),
        sec('wifi', 'العمل دون اتصال والتخزين',
          h('p.status-line', { role: 'status', 'data-state': ui.pwa.offline }, icon(glyph), text),
          usage !== null && h('small', `المساحة المستخدمة: ${digits((usage / 1048576).toFixed(1).replace('.', '٫'))} ميغابايت`),
          h('div.field-row',
            persisted === false && h('button.btn', { type: 'button', onClick: async () => { await confirmPersist(); measure(); } }, 'تثبيت التخزين'),
            persisted === true && h('small', 'التخزين مثبّت ولن يحذفه المتصفح تلقائيًا.'),
            h('button.btn', { type: 'button', onClick: checkForUpdate }, 'التحقق من تحديث'),
            ui.pwa.install && h('button.btn', { type: 'button', onClick: installApp }, icon('download'), 'تثبيت التطبيق'))),
        sec('bell', 'التنبيهات والتركيز',
          h('label.switch', h('input', { type: 'checkbox', checked: prefs.systemNotifications, onChange: (e) => toggleNotifications(e.target.checked) }), h('span', 'إشعارات النظام أثناء تشغيل التطبيق')),
          h('small', 'التنبيهات تعمل محليًا أثناء تشغيل مهامي. لا نضمن وصولها عندما يكون التطبيق مغلقًا، وسترى ملخص ما فاتك عند عودتك.'),
          h('div.setting', h('span', 'مدة جلسة التركيز'), h('div.chips', [15, 25, 45, 60].map((m) => h('button.chip', { type: 'button', 'aria-pressed': String(prefs.focusMinutes === m), onClick: () => pref({ focusMinutes: m }) }, duration(m)))))),
        sec('filter', 'التسميات', manage('labels', 'تسميات')),
        sec('board', 'المشاريع', manage('projects', 'مشاريع')),
        sec('template', 'القوالب',
          !templates.length && h('small', 'لا توجد قوالب بعد. احفظ أي مهمة كقالب من قائمتها.'),
          h('ul.manage', templates.map((x) => h('li', { 'data-key': x.id }, icon('template'), h('span.grow', { dir: 'auto' }, x.name),
            iconButton('trash', `حذف القالب ${x.name}`, { onClick: () => app.run((t) => t.delete('templates', x.id), { onSuccess: ({ op }) => saved('حُذف القالب', op) }) }))))),
        h('p.about', { 'data-key': 'about' }, `مهامي، الإصدار ${digits(APP_VERSION)}. لا حساب ولا خادم: كل بياناتك على جهازك.`),
      ];
    },
  });
  const off = app.store.subscribe(() => d.refresh());
  app.refreshSettings = () => d.refresh();
  d.closed.then(() => { off(); app.refreshSettings = null; });
  measure();
}
