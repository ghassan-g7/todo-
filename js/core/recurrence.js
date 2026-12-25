// قواعد التكرار. السلسلة مقاطع زمنية: «هذه وما بعدها» يضيف مقطعاً جديداً ولا يمس الماضي.
import { addDays, daysInMonth, diffDays, parseKey, weekday } from './dates.js';
import { tr } from './i18n.js';
import { count, dayNames, listText, num, shortDate } from './text.js';

export const positiveWhole = (n) => Number.isSafeInteger(n) && n > 0;

// Count scheduled slots, including the original task, even if it falls outside
// the selected weekdays. Moving, skipping or completing a task never adds a slot.
export function slotNumber(rule, from, date) {
  const days = diffDays(from, date);
  if (days <= 0) return 1;
  if (rule.freq === 'daily') return 1 + Math.floor(days / (rule.interval ?? 1));
  if (rule.freq === 'weekly') {
    const first = weekday(from);
    let n = 1;
    for (const day of new Set(rule.weekdays)) {
      const offset = (day - first + 7) % 7 || 7;
      if (days >= offset) n += 1 + Math.floor((days - offset) / 7);
    }
    return n;
  }
  const a = parseKey(from), b = parseKey(date);
  const target = ({ y, m }) => Math.min(rule.monthDay, daysInMonth(y, m));
  return 1 + (b.y - a.y) * 12 + b.m - a.m + Number(a.d < target(a)) - Number(b.d < target(b));
}

export function matches(rule, from, date) {
  if (!rule || date < from || (rule.end && date > rule.end)) return false;
  if (rule.count != null && slotNumber(rule, from, date) > rule.count) return false;
  if (rule.freq === 'daily') return diffDays(from, date) % (rule.interval ?? 1) === 0;
  if (rule.freq === 'weekly') return rule.weekdays.includes(weekday(date));
  if (rule.freq === 'monthly') {
    const { y, m, d } = parseKey(date);
    return d === Math.min(rule.monthDay, daysInMonth(y, m)); // ٣١ يصبح آخر يوم في الشهر القصير ثم يعود
  }
  return false;
}

export function segmentOn(series, date) {
  let found = null;
  for (const seg of series.segments) if (seg.from <= date) found = seg;
  return found;
}

export function occursOn(series, date) {
  const seg = segmentOn(series, date);
  return !!seg && matches(seg.rule, seg.from, date) && !series.skipped.includes(date);
}

export function occurrencesBetween(series, start, end) {
  const out = [];
  const total = diffDays(start, end);
  for (let i = 0; i <= total; i++) {
    const date = addDays(start, i);
    if (occursOn(series, date)) out.push(date);
  }
  return out;
}

export function ruleText(rule) {
  if (!rule) return tr('repeat.textNone');
  let text = rule.interval > 1 ? tr('repeat.textInterval', { days: count(rule.interval, 'day') }) : tr('repeat.textDaily');
  if (rule.freq === 'weekly' && rule.weekdays.length < 7) {
    const names = dayNames();
    text = tr('repeat.textWeekly', { days: listText([...rule.weekdays].sort((a, b) => a - b).map((d) => names[d])) });
  } else if (rule.freq === 'monthly') {
    text = tr('repeat.textMonthly', { day: num(rule.monthDay) });
  }
  if (rule.count) return tr('repeat.textCount', { rule: text, n: num(rule.count) });
  return rule.end ? tr('repeat.textUntil', { rule: text, date: shortDate(rule.end) }) : text;
}
