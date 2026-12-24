// شكل البيانات وقيمها الافتراضية.
import { tr } from './i18n.js';

export const APP_VERSION = '2.1.0';
export const SCHEMA_VERSION = 2;
export const BACKUP_FORMAT = 2;
export const TITLE_MAX = 200;
export const PIN_LIMIT = 3;

/** المخازن المحمّلة في الذاكرة. الأحداث والصور تُقرأ عند الحاجة. */
export const MEMORY_STORES = ['tasks', 'columns', 'labels', 'projects', 'series', 'templates', 'days', 'sessions', 'meta'];
export const STORES = [...MEMORY_STORES, 'events', 'images'];

// القيم المسموحة بترتيب عرضها. أسماؤها في القاموس: color.mint و priority.high وهكذا.
export const isHexColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const COLORS = ['mint', 'purple', 'amber', 'gray', 'red', 'brown', 'green', 'blue', 'pink', 'teal'];
export const PRIORITIES = ['high', 'medium', 'low'];
export const SORTS = ['manual', 'priority', 'due'];
export const DENSITIES = ['compact', 'comfortable', 'spacious'];
export const isLater = (task) => task?.columnId === 'later';
export const THEMES = ['light', 'dark', 'system'];
export const BACKGROUNDS = ['plain', 'dusk', 'forest', 'ocean', 'sand'];
export const ACCENTS = ['mint', 'purple', 'amber', 'blue', 'pink'];

/** الأسماء هنا جزء من البيانات المحفوظة والنسخ السابقة، فلا تتغير مع اللغة. العرض عبر columnName. */
export const DEFAULT_COLUMNS = [
  { id: 'later', name: 'لاحقًا', role: 'later', color: 'gray', rank: 'a0' },
  { id: 'todo', name: 'للإنجاز', role: 'todo', color: 'purple', rank: 'a1' },
  { id: 'doing', name: 'قيد التنفيذ', role: 'doing', color: 'amber', rank: 'a2' },
  { id: 'done', name: 'منجزة', role: 'done', color: 'mint', rank: 'a3' },
].map((c) => ({ ...c, collapsed: false, sort: 'manual' }));

/** اسم العمود كما يُعرض: المدمج يُترجم ما لم يسمّه المستخدم، والمخصص يبقى كما كُتب. */
export const columnName = (column) => {
  if (!column) return '';
  const builtin = !column.renamed && DEFAULT_COLUMNS.find((c) => c.id === column.id);
  return builtin && builtin.name === column.name ? tr(`column.${column.id}`) : column.name;
};

/** العمود كما كان وقت الحدث، حتى لو حُذف أو تغيّر اسمه بعده. */
export const columnThen = ({ snapshot: s }) => columnName({ id: s.columnId, name: s.columnName, renamed: s.columnRenamed });

export const DEFAULT_PREFS = {
  id: 'prefs',
  language: 'ar',       // ar | en | system
  density: null,
  theme: 'dark',        // dark | light | system
  background: 'plain',  // plain | dusk | forest | sand | ocean
  accent: 'mint',
  dayView: 'board',     // board | list
  focusMinutes: 25,
  systemNotifications: false,
  lastActiveDay: null,
};

export const emptyTask = () => ({
  title: '', description: '',
  date: null, columnId: null, rank: 'a0', prevColumnId: null,
  createdAt: null, updatedAt: null,
  completedAt: null, completedOn: null, completionUnknown: false,
  due: null, reminder: true, estimate: null, priority: null,
  labels: [], projectId: null, checklist: [], links: [], cover: null,
  seriesId: null, seriesDate: null,
  archivedAt: null, deletedAt: null, rev: 0,
});

/** خطأ متوقّع يُعرض للمستخدم. رسالته مفتاح في القاموس، فتُقرأ باللغة الحالية. */
export class UserError extends Error {
  constructor(key, params) { super(); this.name = 'UserError'; this.key = key; this.params = params; }
  get message() { return tr(this.key, this.params); }
}

export function cleanTitle(value) {
  const title = String(value ?? '').trim();
  if (!title) throw new UserError('error.title');
  return title;
}

/** رابط ويب آمن أو null. */
export function safeUrl(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

export const isLive = (task) => !task.archivedAt && !task.deletedAt;
