// سياق الواجهة المشترك. main.js يملأ الدوال، والشاشات تستوردها من هنا دون اعتماد دائري.
import { NO_FILTERS } from '../core/query.js';
import { toKey } from '../core/dates.js';
import { DEFAULT_PREFS } from '../core/schema.js';

export const app = {
  store: null,
  images: null,
  render: () => {},
  run: async () => null,
  go: () => {},
  selectDate: () => {},
  openDay: () => {},
  ui: {
    view: 'board',
    date: toKey(),
    follow: true,          // المستخدم يتابع «اليوم»
    filters: { ...NO_FILTERS },
    find: { ...NO_FILTERS },
    findScope: 'all',
    listFilter: 'all',
    quick: null,           // { columnId, text, templateId? }
    selecting: null,       // Set
    movedOpen: false,
    calendarMonth: null,   // YYYY-MM-01
    calendarMode: 'month',
    stats: { range: 'week', date: toKey(), metric: 'completed' },
    archiveText: '',
    trash: new Set(),
    limits: {},
    notices: [],
    stage: 0,
    pwa: { offline: 'unknown', update: false },
  },
  get state() { return this.store.state; },
  /** تفضيلات محفوظة قبل إضافة خيار جديد تأخذ قيمته الافتراضية. */
  get prefs() { return { ...DEFAULT_PREFS, ...this.state.meta.get('prefs') }; },
};

export function notice(id, data) {
  const rest = app.ui.notices.filter((n) => n.id !== id);
  app.ui.notices = data ? [...rest, { id, ...data }] : rest;
  app.render();
}
