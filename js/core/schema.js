// شكل البيانات وقيمها الافتراضية.
export const APP_VERSION = '2.0.0';
export const SCHEMA_VERSION = 1;
export const BACKUP_FORMAT = 1;
export const TITLE_MAX = 200;
export const PIN_LIMIT = 3;

/** المخازن المحمّلة في الذاكرة. الأحداث والصور تُقرأ عند الحاجة. */
export const MEMORY_STORES = ['tasks', 'columns', 'labels', 'projects', 'series', 'templates', 'days', 'sessions', 'meta'];
export const STORES = [...MEMORY_STORES, 'events', 'images'];

export const COLORS = {
  mint: 'نعناعي', purple: 'بنفسجي', amber: 'كهرماني', gray: 'رمادي',
  red: 'أحمر', brown: 'بني', green: 'أخضر', blue: 'أزرق', pink: 'وردي', teal: 'فيروزي',
};

export const PRIORITIES = {
  high: { name: 'عالية', order: 0 },
  medium: { name: 'متوسطة', order: 1 },
  low: { name: 'منخفضة', order: 2 },
};
export const NO_PRIORITY = 'بلا أولوية';

export const SORTS = { manual: 'ترتيب يدوي', priority: 'حسب الأولوية', due: 'حسب الموعد النهائي' };

export const DEFAULT_COLUMNS = [
  { id: 'later', name: 'لاحقًا', role: 'later', color: 'gray', rank: 'a0' },
  { id: 'todo', name: 'للإنجاز', role: 'todo', color: 'purple', rank: 'a1' },
  { id: 'doing', name: 'قيد التنفيذ', role: 'doing', color: 'amber', rank: 'a2' },
  { id: 'done', name: 'منجزة', role: 'done', color: 'mint', rank: 'a3' },
].map((c) => ({ ...c, collapsed: false, sort: 'manual' }));

export const DEFAULT_PREFS = {
  id: 'prefs',
  theme: 'dark',        // dark | light | system
  background: 'plain',  // plain | dusk | forest | sand | ocean
  accent: 'mint',
  dayView: 'board',     // board | list
  focusMinutes: 25,
  systemNotifications: false,
  lastActiveDay: null,
};

export const BACKGROUNDS = { plain: 'الأساسية', dusk: 'غسق', forest: 'غابة', ocean: 'محيط', sand: 'رمال' };
export const ACCENTS = { mint: 'نعناعي', purple: 'بنفسجي', amber: 'كهرماني', blue: 'أزرق', pink: 'وردي' };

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

/** خطأ متوقّع يُعرض للمستخدم كما هو. */
export class UserError extends Error {
  constructor(message) { super(message); this.name = 'UserError'; }
}

export function cleanTitle(value) {
  const title = String(value ?? '').trim();
  if (!title) throw new UserError('اكتب عنوان المهمة أولًا');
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
