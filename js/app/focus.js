// جلسات التركيز: تُحفظ لحظات البدء والإيقاف، فيُحسب الوقت بدقة بعد إعادة التحميل أو السكون.
import { startOfNextDay, toKey } from '../core/dates.js';
import { newId } from '../core/ids.js';
import { UserError } from '../core/schema.js';
import { num } from '../core/text.js';

export const MAX_MINUTES = 600;

const ms = (iso) => Date.parse(iso);

export function elapsed(session, now = Date.now()) {
  const total = session.segments.reduce((sum, [a, b]) => sum + Math.max(0, (b ? ms(b) : now) - ms(a)), 0) / 1000;
  return Math.min(total, session.planned);
}

export const activeSession = (source) => {
  const all = source.all ? source.all('sessions') : [...source.sessions.values()];
  return all.find((s) => s.status !== 'finished') ?? null;
};

export function startFocus(t, task, minutes) {
  if (activeSession(t)) throw new UserError('error.focusRunning');
  if (!(minutes >= 1 && minutes <= MAX_MINUTES)) throw new UserError('error.focusRange', { max: num(MAX_MINUTES) });
  return t.put('sessions', {
    id: newId(), taskId: task.id, taskTitle: task.title, planned: Math.round(minutes * 60),
    status: 'running', segments: [[t.iso, null]], createdAt: t.iso,
  });
}

/** يغلق المقطع المفتوح عند الآن أو عند اكتمال المدة، أيهما أسبق. */
function close(session, now) {
  const segments = session.segments.map((s) => [...s]);
  const open = segments.at(-1);
  if (open && !open[1]) {
    const before = segments.slice(0, -1).reduce((sum, [a, b]) => sum + ms(b) - ms(a), 0);
    const limit = ms(open[0]) + session.planned * 1000 - before;
    open[1] = new Date(Math.max(ms(open[0]), Math.min(now.getTime(), limit))).toISOString();
  }
  return segments;
}

export function pauseFocus(t) {
  const s = activeSession(t);
  if (s?.status === 'running') t.put('sessions', { ...s, status: 'paused', segments: close(s, t.now) });
}

export function resumeFocus(t) {
  const s = activeSession(t);
  if (s?.status === 'paused') t.put('sessions', { ...s, status: 'running', segments: [...s.segments, [t.iso, null]] });
}

export function finishFocus(t) {
  const s = activeSession(t);
  if (!s) return null;
  const segments = close(s, t.now);
  return t.put('sessions', { ...s, status: 'finished', segments, finishedAt: segments.at(-1)[1] });
}

/** ثواني التركيز موزّعة على الأيام المحلية، مع تقسيم ما يعبر منتصف الليل. */
export function focusByDay(session, now = Date.now()) {
  const days = new Map();
  let left = session.planned;
  for (const [a, b] of session.segments) {
    let start = new Date(a);
    const end = new Date(b ?? now);
    while (start < end && left > 0) {
      const stop = new Date(Math.min(end, startOfNextDay(start)));
      const secs = Math.min(left, (stop - start) / 1000);
      const key = toKey(start);
      days.set(key, (days.get(key) ?? 0) + secs);
      left -= secs;
      start = stop;
    }
  }
  return days;
}
