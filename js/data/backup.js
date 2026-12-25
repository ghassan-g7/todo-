// النسخ الاحتياطي: تصدير كامل، وفحص صارم قبل أي كتابة، ودمج لا يستبدل بصمت.
import { isKey, isTime } from '../core/dates.js';
import { positiveWhole } from '../core/recurrence.js';
import { hash } from '../core/ids.js';
import { isRank } from '../core/rank.js';
import { LANGUAGES, tx } from '../core/i18n.js';
import { upgradeLater } from './upgrade.js';
import { isHexColor, DENSITIES, ACCENTS, APP_VERSION, BACKGROUNDS, BACKUP_FORMAT, COLORS, DEFAULT_PREFS, emptyTask, isLive, PIN_LIMIT, PRIORITIES, safeUrl, SORTS, STORES, THEMES, UserError } from '../core/schema.js';

export const MAX_BACKUP_MB = 300;

export class BackupError extends UserError {
  constructor(key, params) { super(key, params); this.name = 'BackupError'; }
}

const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

/** يزيل المراجع المعلّقة حتى تبقى كل نسخة نصدّرها قابلة للاستعادة. */
function tidy(dump) {
  const has = Object.fromEntries(['labels', 'projects', 'series', 'images'].map((s) => [s, new Set(dump[s].map((r) => r.id))]));
  return {
    ...dump,
    tasks: dump.tasks.map((x) => ({
      ...x,
      labels: x.labels.filter((id) => has.labels.has(id)),
      projectId: has.projects.has(x.projectId) ? x.projectId : null,
      ...(x.seriesId && !has.series.has(x.seriesId) && { seriesId: null, seriesDate: null }),
      cover: x.cover?.type === 'image' && !has.images.has(x.cover.imageId) ? null : x.cover,
    })),
  };
}

export function buildBackup(source, now = new Date()) {
  const dump = tidy(source);
  return {
    app: 'mahami', format: BACKUP_FORMAT, version: APP_VERSION, exportedAt: now.toISOString(),
    data: {
      ...dump,
      meta: dump.meta.filter((m) => m.id !== 'rev'),
      images: dump.images.map((i) => ({ id: i.id, type: i.type, base64: toBase64(i.bytes) })),
    },
  };
}

/* ---------- الفحص ---------- */

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;
const isIso = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const orNull = (test) => (v) => v === null || v === undefined || test(v);
const str = (max) => (v) => typeof v === 'string' && v.length <= max;
const list = (test, max) => (v) => Array.isArray(v) && v.length <= max && v.every(test);
const bool = (v) => typeof v === 'boolean';
const color = (v) => COLORS.includes(v);
const isRule = (r) => isObj(r) && ['daily', 'weekly', 'monthly'].includes(r.freq) && orNull(isKey)(r.end)
  && (r.interval == null || (r.freq === 'daily' && positiveWhole(r.interval)))
  && (r.count == null || (!r.end && positiveWhole(r.count)))
  && (r.freq !== 'weekly' || (list((d) => Number.isInteger(d) && d >= 0 && d <= 6, 7)(r.weekdays) && r.weekdays.length > 0))
  && (r.freq !== 'monthly' || (Number.isInteger(r.monthDay) && r.monthDay >= 1 && r.monthDay <= 31));
const isLink = (l) => isObj(l) && isId(l.id) && str(300)(l.label ?? '') && str(4000)(l.url) && safeUrl(l.url) === l.url;
const isCover = (c) => isObj(c) && ((c.type === 'color' && color(c.color)) || (c.type === 'image' && isId(c.imageId)));
const isStep = (s) => isObj(s) && isId(s.id) && str(2000)(s.text) && bool(s.done);
const isDue = (d) => isObj(d) && isKey(d.date) && orNull(isTime)(d.time);
const isPlace = (p) => isObj(p) && orNull(isKey)(p.date);
const isPriority = (p) => PRIORITIES.includes(p);
const estimate = (v) => Number.isFinite(v) && v > 0 && v <= 100000;
const isFields = (f) => isObj(f) && str(20000)(f.title) && str(200000)(f.description ?? '') && list(isId, 200)(f.labels ?? [])
  && list(str(2000), 2000)(f.checklist ?? []) && list(isLink, 500)(f.links ?? []) && orNull(isCover)(f.cover)
  && orNull(isPriority)(f.priority) && orNull(estimate)(f.estimate) && orNull(isId)(f.projectId)
  && orNull((d) => isObj(d) && Number.isInteger(d.offset) && Math.abs(d.offset) < 40000 && orNull(isTime)(d.time))(f.due);
const tag = { name: str(200), color };

const SHAPES = {
  tasks: {
    title: (v) => str(20000)(v) && v.trim().length > 0, description: str(200000), date: orNull(isKey), columnId: orNull(isId),
    rank: isRank, prevColumnId: orNull(isId), createdAt: isIso, updatedAt: isIso,
    completedAt: orNull(isIso), completedOn: orNull(isKey), completionUnknown: bool,
    due: orNull(isDue), reminder: bool, estimate: orNull(estimate), priority: orNull(isPriority),
    labels: list(isId, 200), projectId: orNull(isId), checklist: list(isStep, 2000), links: list(isLink, 500), cover: orNull(isCover),
    seriesId: orNull(isId), seriesDate: orNull(isKey), archivedAt: orNull(isIso), deletedAt: orNull(isIso), rev: Number.isInteger,
  },
  columns: {
    name: str(200), role: (v) => ['later', 'todo', 'doing', 'done', 'custom'].includes(v), color: (v) => color(v) || isHexColor(v), rank: isRank,
    collapsed: bool, sort: (v) => SORTS.includes(v), renamed: orNull(bool),
  },
  labels: tag,
  projects: tag,
  series: {
    skipped: list(isKey, 100000), through: orNull(isKey),
    segments: (v) => Array.isArray(v) && v.length > 0 && v.every((s, i) => isObj(s) && isKey(s.from)
      && (i === 0 || v[i - 1].from < s.from) && ((s.rule === null && s.fields === null) || (isRule(s.rule) && isFields(s.fields) && orNull(isId)(s.fields.columnId)))),
  },
  templates: { name: str(20000), fields: isFields },
  days: { id: isKey, pins: list(isId, PIN_LIMIT) },
  sessions: {
    taskId: isId, taskTitle: str(20000), planned: (v) => Number.isFinite(v) && v > 0 && v <= 360000,
    status: (v) => ['running', 'paused', 'finished'].includes(v),
    segments: (v) => Array.isArray(v) && v.length > 0 && v.every((s) => Array.isArray(s) && isIso(s[0]) && orNull(isIso)(s[1])),
  },
  events: { taskId: isId, type: str(40), at: isIso, on: isKey, from: orNull(isPlace), to: orNull(isPlace), snapshot: isObj },
  images: { type: (v) => /^image\/(webp|png|jpeg|gif|avif)$/.test(v), base64: (v) => typeof v === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(v) },
  meta: {},
};

const pick = (value, options, fallback) => (options.includes(value) ? value : fallback);
function cleanPrefs(p) {
  return {
    ...DEFAULT_PREFS,
    language: pick(p.language, LANGUAGES, null), // نسخة سابقة لاختيار اللغة: تبقى لغة الجهاز المستعيد
    density: pick(p.density, DENSITIES, null),
    theme: pick(p.theme, THEMES, 'dark'),
    background: pick(p.background, BACKGROUNDS, 'plain'),
    accent: pick(p.accent, ACCENTS, 'mint'),
    dayView: pick(p.dayView, ['board', 'list'], 'board'),
    focusMinutes: Number.isInteger(p.focusMinutes) && p.focusMinutes >= 1 && p.focusMinutes <= 600 ? p.focusMinutes : 25,
    lastActiveDay: isKey(p.lastActiveDay) ? p.lastActiveDay : null,
  };
}

/** الاستعادة تأخذ لغة الملف إن حفظها، وإلا تُبقي اللغة المعروضة الآن. */
export function keepLanguage(data, current) {
  const prefs = data.meta.find((m) => m.id === 'prefs') ?? { ...DEFAULT_PREFS, language: null };
  return { ...data, meta: [...data.meta.filter((m) => m.id !== 'prefs'), { ...prefs, language: prefs.language ?? current }] };
}

/** يعيد بيانات سليمة جاهزة للكتابة، أو يرمي BackupError برسالة محددة. */
export function parseBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new BackupError('backup.badJson'); }
  if (!isObj(file) || file.app !== 'mahami') throw new BackupError('backup.badApp');
  if (!Number.isInteger(file.format) || file.format < 1) throw new BackupError('backup.badFormat');
  if (file.format > BACKUP_FORMAT) throw new BackupError('backup.newer');
  if (!isObj(file.data)) throw new BackupError('backup.badData');

  const data = {};
  for (const store of STORES) {
    const rows = file.data[store];
    if (!Array.isArray(rows)) throw new BackupError('backup.badSection', { section: tx(`store.${store}`) });
    const seen = new Set();
    data[store] = rows.map((row) => {
      const rec = store === 'tasks' && isObj(row) ? { ...emptyTask(), ...row } : row;
      const bad = !isObj(rec) || !isId(rec.id) || seen.has(rec.id) || Object.entries(SHAPES[store]).some(([k, test]) => !test(rec[k]));
      if (bad) throw new BackupError('backup.badRecord', { section: tx(`store.${store}`) });
      seen.add(rec.id);
      return rec;
    });
  }

  // العلاقات
  const ids = Object.fromEntries(STORES.map((s) => [s, new Set(data[s].map((r) => r.id))]));
  if (data.columns.filter((c) => c.role === 'done').length !== 1 || data.columns.length < 2) {
    throw new BackupError('backup.badDone');
  }
  for (const x of data.tasks) {
    if (x.date === null ? x.columnId !== null && !(x.columnId === 'later' && ids.columns.has('later')) : !ids.columns.has(x.columnId)) throw new BackupError('backup.badColumn');
    if (x.labels.some((id) => !ids.labels.has(id))) throw new BackupError('backup.badLabel');
    if (x.projectId && !ids.projects.has(x.projectId)) throw new BackupError('backup.badProject');
    if (x.seriesId && (!ids.series.has(x.seriesId) || !x.seriesDate)) throw new BackupError('backup.badSeries');
    if (x.cover?.type === 'image' && !ids.images.has(x.cover.imageId)) throw new BackupError('backup.badImage');
  }
  if (data.sessions.filter((s) => s.status !== 'finished').length > 1) throw new BackupError('backup.badSessions');

  const changes = upgradeLater(data);
  for (const [store, rows] of Object.entries(changes)) {
    if (!rows.length) continue;
    const all = new Map(data[store].map((x) => [x.id, x]));
    for (const row of rows) {
      if (store === 'events' && all.has(row.id)) throw new BackupError('backup.badData');
      all.set(row.id, row);
    }
    data[store] = [...all.values()];
  }
  data.images = data.images.map((i) => ({ id: i.id, type: i.type, bytes: fromBase64(i.base64) }));
  data.meta = data.meta.filter((m) => ['prefs', 'legacy', 'reminders'].includes(m.id)).map((m) => (m.id === 'prefs' ? cleanPrefs(m) : m));
  return { data, exportedAt: isIso(file.exportedAt) ? file.exportedAt : null, version: String(file.version ?? '') };
}

/* ---------- الدمج ---------- */

const IGNORED = new Set(['rev', 'updatedAt']);
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).filter((k) => !IGNORED.has(k) && v[k] !== undefined).sort().map((k) => `${k}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};
export const fingerprint = (rec) => hash(canonical(rec));

const MERGED = ['labels', 'projects', 'columns', 'series', 'templates', 'tasks', 'days', 'sessions'];

/** مقارنة دون كتابة: الجديد والمطابق والمختلف. */
export function planMerge(state, data) {
  const plan = { added: 0, same: 0, conflicts: [] };
  for (const store of MERGED) {
    for (const rec of data[store]) {
      const mine = state[store].get(rec.id);
      if (!mine) { if (store === 'tasks') plan.added++; } else if (fingerprint(mine) === fingerprint(rec)) { if (store === 'tasks') plan.same++; } else if (store === 'tasks') plan.conflicts.push({ id: rec.id, mine, theirs: rec });
    }
  }
  return plan;
}

/** معرّف ثابت لما يخص نسخة مضافة: الملف نفسه يعطي المعرّفات نفسها، فلا يتكرر شيء عند استيراده مرتين. */
const copyId = (id, print) => `${id.length > 150 ? `${id.slice(0, 120)}.${hash(id)}` : id}~${print}`;

const coversIn = (t) => new Set([
  ...t.all('tasks'), ...t.all('templates').map((x) => x.fields), ...t.all('series').flatMap((s) => s.segments.map((g) => g.fields)),
].map((x) => x?.cover?.imageId).filter(Boolean));

/**
 * policy للمهام المختلفة: mine يبقي الحالية، theirs يأخذ نسخة الملف، both يحتفظ بالاثنتين.
 * السجل والجلسات والتثبيت تتبع قرار مهمتها: لا تُستورد مع mine، وتذهب إلى النسخة الجديدة مع both.
 * الأعمدة والتسميات والتفضيلات الحالية لا تتغير أبداً أثناء الدمج.
 */
export function mergeBackup(t, data, policy, known) {
  const columnMap = new Map();
  const doneId = t.all('columns').find((c) => c.role === 'done').id;
  for (const column of data.columns) {
    if (column.role === 'done') columnMap.set(column.id, doneId);
    else {
      if (!t.get('columns', column.id)) t.put('columns', column);
      columnMap.set(column.id, column.id);
    }
  }
  const mapped = (id) => (id == null ? id : columnMap.get(id) ?? id);
  for (const store of ['labels', 'projects', 'templates', 'series']) {
    for (const rec of data[store]) if (!t.get(store, rec.id)) t.put(store, rec);
  }

  const counts = { added: 0, replaced: 0, kept: 0, copies: 0 };
  // مهمة الملف ← المهمة التي تأخذ سجلاتها هنا، أو null إن لم تُؤخذ نسخة الملف. print للنسخ المضافة وحدها
  const owners = new Map();
  const replaced = new Set();
  for (const rec of data.tasks) {
    const task = { ...rec, columnId: mapped(rec.columnId), prevColumnId: mapped(rec.prevColumnId) };
    const mine = t.get('tasks', rec.id);
    let owner = { id: rec.id };
    if (!mine) {
      // نسخة متكررة من السلسلة نفسها واليوم نفسه موجودة بمعرّف آخر
      if (task.seriesId && t.occurrence(task.seriesId, task.seriesDate)) { counts.kept++; owner = null; } else {
        t.put('tasks', task);
        counts.added++;
      }
    } else if (fingerprint(mine) !== fingerprint(task)) {
      if (policy === 'theirs') {
        t.put('tasks', task);
        replaced.add(rec.id);
        counts.replaced++;
      } else if (policy === 'both') {
        const print = fingerprint(rec);
        owner = { id: copyId(rec.id, print), print };
        if (!t.get('tasks', owner.id)) { t.put('tasks', { ...task, id: owner.id, seriesId: null, seriesDate: null }); counts.copies++; }
      } else { counts.kept++; owner = null; }
    }
    owners.set(rec.id, owner);
  }

  // للنسخة سجلها الكامل بمعرّفات خاصة بها، فأحداث ما قبل الافتراق تبقى للأصلية أيضًا
  for (const ev of data.events) {
    const owner = owners.get(ev.taskId);
    if (!owner) continue;
    const id = owner.print ? copyId(ev.id, owner.print) : ev.id;
    if (!known.events.has(id)) t.putRaw('events', { ...ev, id, taskId: owner.id });
  }

  // الجلسة وقت حقيقي مضى مرة واحدة: معرّفها لا يتغير، والموجودة هنا لا تُنسخ حتى لا يُحسب وقتها مرتين
  const running = t.all('sessions').some((s) => s.status !== 'finished');
  for (const s of data.sessions) {
    const owner = owners.has(s.taskId) ? owners.get(s.taskId) : { id: s.taskId }; // مهمتها حُذفت نهائيًا: يبقى وقتها
    if (owner && !t.get('sessions', s.id) && !(running && s.status !== 'finished')) t.put('sessions', { ...s, taskId: owner.id });
  }

  const pinnable = (id, date) => { const x = t.get('tasks', id); return !!x && isLive(x) && x.date === date && x.columnId !== doneId; };
  // مهمة أخذت نسخة الملف فتغيّر يومها أو أُنجزت: تثبيتها السابق لا يبقى شاغلًا مكانًا
  if (replaced.size) for (const day of t.all('days')) t.patch('days', day.id, { pins: day.pins.filter((id) => !replaced.has(id) || pinnable(id, day.id)) });
  for (const day of data.days) {
    const mine = t.get('days', day.id);
    const pins = [...(mine?.pins ?? [])]; // تثبيتاتي أولًا، والقادم يأخذ المكان المتاح
    for (const id of day.pins.map((x) => owners.get(x)?.id)) {
      if (id && pins.length < PIN_LIMIT && !pins.includes(id) && pinnable(id, day.id)) pins.push(id);
    }
    if (pins.length > (mine?.pins.length ?? 0)) t.put('days', { ...mine, id: day.id, pins });
  }

  // صورة لا تستخدمها أي مهمة أو قالب بعد القرار لا تُحفظ، فلا يوجد ما يحذفها لاحقًا
  const covers = coversIn(t);
  for (const image of data.images) if (covers.has(image.id) && !known.images.has(image.id)) t.putRaw('images', image);
  return counts;
}
