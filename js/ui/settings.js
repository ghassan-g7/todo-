// الإعدادات: اللغة والمظهر والتنظيم والتنبيهات والنسخ الاحتياطي والعمل دون اتصال.
import { language, tr, tx } from '../core/i18n.js';
import { ACCENTS, APP_VERSION, BACKGROUNDS, COLORS, DEFAULT_PREFS } from '../core/schema.js';
import { byName, count, digits, duration, num } from '../core/text.js';
import { deleteTag, saveTag, setPrefs } from '../app/organize.js';
import { readLegacy } from '../data/legacy.js';
import { app } from './ctx.js';
import { h, icon, iconButton } from './dom.js';
import { confirm, openDialog, promptText, toast } from './overlay.js';
import { saved, swatches } from './commands.js';
import { checkForUpdate, installApp } from './pwa.js';
import { confirmPersist, downloadLegacy, exportBackup, importFile, legacyDialog } from './transfer.js';

const LOOK = ['density', 'theme', 'background', 'accent', 'dayView'];
const pref = (fields) => app.run((t) => setPrefs(t, fields));

/* ---------- اللغة والمظهر ---------- */

/** اسم كل لغة بلغتها نفسها، فيعرفه صاحبها مهما كانت لغة الواجهة الآن. */
const NATIVE = { ar: 'العربية', en: 'English' };
const LANGUAGE_CARDS = [
  { value: 'ar', mark: () => h('span.glyph', { lang: 'ar' }, 'ع'), name: () => h('span', { lang: 'ar', dir: 'rtl' }, NATIVE.ar) },
  { value: 'en', mark: () => h('span.glyph', { lang: 'en' }, 'En'), name: () => h('span', { lang: 'en', dir: 'ltr' }, NATIVE.en) },
  { value: 'system', mark: () => icon('globe'), name: () => tr('settings.languageSystem') },
];
const THEME_CARDS = [
  { value: 'light', mark: () => icon('sun'), name: () => tr('settings.themeLight') },
  { value: 'dark', mark: () => icon('moon'), name: () => tr('settings.themeDark') },
  { value: 'system', mark: () => icon('device'), name: () => tr('settings.themeSystem') },
];

const preview = (size) => () => h('span.density-preview', { class: size }, h('i'), h('i'), h('i'));
const DENSITY_CARDS = [
  { value: 'compact', mark: preview('compact'), name: () => tr('settings.compact') },
  { value: 'comfortable', mark: preview('comfortable'), name: () => tr('settings.comfortable') },
  { value: 'spacious', mark: preview('spacious'), name: () => tr('settings.spacious') },
];

const choices = (key, label, cards) => h('fieldset.choices', { 'data-key': `pick-${key}` }, h('legend', label),
  h('div.choice-row', cards.map(({ value, mark, name }) => h('label.choice', { 'data-key': value },
    h('input', { type: 'radio', name: `pref-${key}`, value, checked: (key === 'density' ? document.documentElement.dataset.density : app.prefs[key]) === value, 'data-focus': `${key}-${value}`, onChange: () => pref({ [key]: value }) }),
    h('span.choice-mark', { 'aria-hidden': 'true' }, mark()), h('span.choice-name', name()), icon('check', 'choice-tick')))));

const setting = (label, control) => h('div.setting', h('span', label), control);

function lookSection(prefs) {
  const theme = document.documentElement.dataset.theme;
  const views = tr('settings.dayView');
  return [
    choices('language', tr('settings.language'), LANGUAGE_CARDS),
    h('small', { 'data-key': 'language-note' }, prefs.language === 'system' ? tr('settings.languageNow', { language: NATIVE[language()] }) : tr('settings.languageNote')),
    choices('theme', tr('settings.theme'), THEME_CARDS),
    prefs.theme === 'system' && h('small', { 'data-key': 'theme-note' }, tr('settings.themeNow', { theme: tr(theme === 'light' ? 'settings.themeLight' : 'settings.themeDark') })),
    choices('density', tr('settings.density'), DENSITY_CARDS),
    setting(tr('settings.accent'), swatches(ACCENTS, prefs.accent, (accent) => pref({ accent }), { label: tr('settings.accent') })),
    setting(tr('settings.background'), swatches(BACKGROUNDS, prefs.background, (background) => pref({ background }), { label: tr('settings.background'), names: 'background' })),
    setting(views, h('div.seg', { role: 'group', 'aria-label': views }, ['board', 'list'].map((k) =>
      h('button', { type: 'button', 'aria-pressed': String(prefs.dayView === k), onClick: () => pref({ dayView: k }) }, icon(k), tr(`settings.${k}`))))),
    h('div.field-row',
      h('button.btn', { type: 'button', disabled: LOOK.every((k) => prefs[k] === DEFAULT_PREFS[k]), onClick: () => pref(Object.fromEntries(LOOK.map((k) => [k, DEFAULT_PREFS[k]]))) }, tr('settings.resetLook')),
      h('small', tr('settings.resetNote'))),
  ];
}

/* ---------- التنظيم ---------- */

function manage(store, none) {
  const all = [...app.state[store].values()].sort(byName);
  const uses = (id) => [...app.state.tasks.values()].filter((x) => (store === 'labels' ? x.labels.includes(id) : x.projectId === id)).length;
  return [
    !all.length && h('small', none),
    h('ul.manage', all.map((x) => h('li', { 'data-key': x.id },
      h('select.color-pick', { 'aria-label': tr('settings.colorOf', { name: x.name }), value: x.color, 'data-color': x.color, onChange: (e) => app.run((t) => saveTag(t, store, { ...x, color: e.target.value })) },
        COLORS.map((k) => h('option', { value: k, selected: k === x.color }, tr(`color.${k}`)))),
      h('span.grow.named', h('span', { dir: 'auto' }, x.name), h('small', count(uses(x.id), 'task'))),
      iconButton('edit', tr('settings.renameItem', { name: x.name }), { onClick: async () => { const name = await promptText({ title: tx('settings.renameTitle'), label: tx('common.name'), value: x.name }); if (name) await app.run((t) => saveTag(t, store, { ...x, name })); } }),
      iconButton('trash', tr('settings.deleteItem', { name: x.name }), { onClick: async () => {
        if (await confirm(tx('settings.deleteTitle', { name: x.name }), tx('settings.deleteText', { tasks: () => count(uses(x.id), 'task') }), tx('common.delete'), true)) {
          await app.run((t) => deleteTag(t, store, x.id), { onSuccess: ({ op }) => saved(tx('settings.deleted', { name: x.name }), op) });
        }
      } })))),
  ];
}

async function toggleNotifications(on) {
  if (!on) { await pref({ systemNotifications: false }); return; }
  if (!('Notification' in window)) { toast(tx('settings.notifyUnsupported'), { kind: 'error' }); return; }
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission === 'granted') await pref({ systemNotifications: true });
  else { toast(tx('settings.notifyDenied'), { kind: 'error' }); app.render(); }
}

const OFFLINE_ICON = { ready: 'check', preparing: 'download', failed: 'alert', unsupported: 'alert', unknown: 'clock' };

export function openSettings() {
  let usage = null;
  let persisted = null;
  const measure = async () => {
    try { usage = (await navigator.storage?.estimate?.())?.usage ?? null; persisted = (await navigator.storage?.persisted?.()) ?? null; } catch { /* المتصفح لا يوفّر القياس */ }
    d.refresh();
  };
  const sec = (name, title, ...content) => h('section.form-sec', { 'data-key': name }, h('h3', icon(name), title), content);

  const d = openDialog({
    title: tx('nav.settings'), className: 'settings',
    render: () => {
      const { prefs, state, ui } = app;
      const hasOld = !!readLegacy();
      const templates = [...state.templates.values()];
      return [
        sec('globe', tr('settings.look'), lookSection(prefs)),
        sec('download', tr('settings.backup'),
          h('p', tr('settings.backupText')),
          h('div.field-row',
            h('button.btn.primary', { type: 'button', onClick: () => exportBackup() }, icon('download'), tr('settings.export')),
            h('label.btn.file', icon('upload'), tr('settings.import'), h('input.sr', { type: 'file', accept: '.json,application/json', 'data-role': 'import', onChange: (e) => { const [file] = e.target.files; e.target.value = ''; if (file) importFile(file); } }))),
          hasOld && h('div.field-row',
            h('button.btn', { type: 'button', onClick: () => legacyDialog(readLegacy()) }, tr('settings.oldImport')),
            h('button.btn', { type: 'button', onClick: () => downloadLegacy() }, tr('settings.oldDownload')))),
        sec('wifi', tr('settings.offline'),
          h('p.status-line', { role: 'status', 'data-state': ui.pwa.offline }, icon(OFFLINE_ICON[ui.pwa.offline]), tr(`offline.${ui.pwa.offline}`)),
          usage !== null && h('small', tr('settings.usage', { size: num(usage / 1048576) })),
          h('div.field-row',
            persisted === false && h('button.btn', { type: 'button', onClick: async () => { await confirmPersist(); measure(); } }, tr('settings.persist')),
            persisted === true && h('small', tr('settings.persisted')),
            h('button.btn', { type: 'button', onClick: checkForUpdate }, tr('settings.update')),
            ui.pwa.install && h('button.btn', { type: 'button', onClick: installApp }, icon('download'), tr('settings.install')))),
        sec('bell', tr('settings.alerts'),
          h('label.switch', h('input', { type: 'checkbox', checked: prefs.systemNotifications, onChange: (e) => toggleNotifications(e.target.checked) }), h('span', tr('settings.notify'))),
          h('small', tr('settings.notifyNote')),
          setting(tr('settings.focusLength'), h('div.chips', { role: 'group', 'aria-label': tr('settings.focusLength') }, [15, 25, 45, 60].map((m) => h('button.chip', { type: 'button', 'aria-pressed': String(prefs.focusMinutes === m), onClick: () => pref({ focusMinutes: m }) }, duration(m)))))),
        sec('filter', tr('settings.labels'), manage('labels', tr('settings.noLabels'))),
        sec('board', tr('settings.projects'), manage('projects', tr('settings.noProjects'))),
        sec('template', tr('settings.templates'),
          !templates.length && h('small', tr('settings.noTemplates')),
          h('ul.manage', templates.map((x) => h('li', { 'data-key': x.id }, icon('template'), h('span.grow', { dir: 'auto' }, x.name),
            iconButton('trash', tr('settings.deleteTemplate', { name: x.name }), { onClick: () => app.run((t) => t.delete('templates', x.id), { onSuccess: ({ op }) => saved(tx('settings.templateDeleted'), op) }) }))))),
        h('p.about', { 'data-key': 'about' }, tr('app.about', { version: digits(APP_VERSION) })),
      ];
    },
  });
  const off = app.store.subscribe(() => d.refresh());
  app.refreshSettings = () => d.refresh();
  d.closed.then(() => { off(); app.refreshSettings = null; });
  measure();
}
