// التسميات والمشاريع والقوالب والتفضيلات.
import { newId } from '../core/ids.js';
import { DEFAULT_PREFS, UserError } from '../core/schema.js';
import { fold } from '../core/text.js';
import { addTask } from './tasks.js';

/** تسمية أو مشروع. الاسم المطابق يعيد الموجود بدل إنشاء نسخة ثانية. */
export function saveTag(t, store, { id = null, name, color = 'purple' }) {
  const text = String(name ?? '').trim().slice(0, 40);
  if (!text) throw new UserError('error.name');
  const twin = t.all(store).find((x) => x.id !== id && fold(x.name) === fold(text));
  if (twin) {
    if (id) throw new UserError('error.nameTaken');
    return twin;
  }
  if (id) return t.patch(store, id, { name: text, color });
  return t.put(store, { id: newId(), name: text, color, createdAt: t.iso });
}

export function deleteTag(t, store, id) {
  for (const task of t.all('tasks')) {
    if (store === 'labels' && task.labels.includes(id)) t.patch('tasks', task.id, { labels: task.labels.filter((x) => x !== id) });
    if (store === 'projects' && task.projectId === id) t.patch('tasks', task.id, { projectId: null });
  }
  const strip = (f) => (store === 'labels'
    ? { ...f, labels: (f.labels ?? []).filter((x) => x !== id) }
    : { ...f, projectId: f.projectId === id ? null : f.projectId });
  for (const tpl of t.all('templates')) t.patch('templates', tpl.id, { fields: strip(tpl.fields) });
  for (const s of t.all('series')) {
    t.patch('series', s.id, { segments: s.segments.map((seg) => (seg.fields ? { ...seg, fields: strip(seg.fields) } : seg)) });
  }
  t.delete(store, id);
}

export const TEMPLATE_FIELDS = ['title', 'description', 'labels', 'projectId', 'priority', 'estimate', 'links', 'cover', 'reminder'];

export function saveTemplate(t, task, name = task.title) {
  const fields = Object.fromEntries(TEMPLATE_FIELDS.map((k) => [k, task[k]]));
  fields.checklist = task.checklist.map((s) => s.text);
  return t.put('templates', { id: newId(), name: String(name).trim().slice(0, 200) || task.title, fields, createdAt: t.iso });
}

export const templateFields = ({ fields }) => ({
  ...fields,
  labels: [...(fields.labels ?? [])],
  links: (fields.links ?? []).map((l) => ({ ...l, id: newId() })),
  checklist: (fields.checklist ?? []).map((text) => ({ id: newId(), text, done: false })),
});

export function useTemplate(t, templateId, { date, columnId, title }) {
  const tpl = t.get('templates', templateId);
  if (!tpl) throw new UserError('error.templateGone');
  return addTask(t, { ...templateFields(tpl), title: title?.trim() || tpl.fields.title.slice(0, 200), date, columnId });
}

export const setPrefs = (t, fields) =>
  t.put('meta', { ...DEFAULT_PREFS, ...t.get('meta', 'prefs'), ...fields, id: 'prefs' });
