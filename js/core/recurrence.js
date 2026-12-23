// قواعد التكرار. السلسلة مقاطع زمنية: «هذه وما بعدها» يضيف مقطعاً جديداً ولا يمس الماضي.
import { addDays, daysInMonth, diffDays, parseKey, weekday } from './dates.js';
import { DAY_NAMES } from './dates.js';
import { digits, shortDate } from './text.js';

export function matches(rule, from, date) {
  if (!rule || date < from || (rule.end && date > rule.end)) return false;
  if (rule.freq === 'daily') return true;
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
  if (!rule) return 'بلا تكرار';
  let text = 'يوميًا';
  if (rule.freq === 'weekly') {
    text = rule.weekdays.length === 7 ? 'يوميًا'
      : `أسبوعيًا: ${[...rule.weekdays].sort((a, b) => a - b).map((d) => DAY_NAMES[d]).join('، ')}`;
  } else if (rule.freq === 'monthly') {
    text = `شهريًا، يوم ${digits(rule.monthDay)}`;
  }
  return rule.end ? `${text} حتى ${shortDate(rule.end)}` : text;
}
