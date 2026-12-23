// نصوص مشتقة من البيانات باللغة الحالية: أرقام وأعداد وتواريخ وأوقات، وتطبيع البحث.
import { formatter, language, tr, words } from './i18n.js';
import { parseKey, toKey } from './dates.js';

/** أرقام نص جاهز مثل الساعة أو رقم الإصدار. للكميات استخدم num. */
export const digits = (value) => (language() === 'ar' ? String(value).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : String(value));
export const num = (n) => formatter('number', (l) => new Intl.NumberFormat(l, { maximumFractionDigits: 1 })).format(n);

/** يحوّل الأرقام العربية والفارسية إلى لاتينية للتحليل. */
export const latinDigits = (value) =>
  String(value)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0);

/** count(3, 'task') ← «٣ مهام» */
export function count(n, noun) {
  const forms = words(`count.${noun}`);
  const form = (n === 0 && forms.zero) || forms[formatter('plural', (l) => new Intl.PluralRules(l)).select(n)] || forms.other;
  return form.replace('{n}', num(n));
}

export function duration(minutes) {
  const m = Math.round(minutes);
  const hours = Math.floor(m / 60);
  if (!hours) return count(m, 'minute');
  return m % 60 ? tr('duration.both', { hours: count(hours, 'hour'), minutes: count(m % 60, 'minute') }) : count(hours, 'hour');
}

/** ٢٥:٠٣ أو ١:٠٥:٠٠ */
export function clockText(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const text = `${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  return digits(h ? `${h}:${text}` : text);
}

/** عنوان مختصر للتنبيهات. النص الكامل يبقى في البطاقة. */
export const brief = (text, max = 60) => { const chars = [...text]; return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : text; };

export const listText = (items) => items.filter(Boolean).join(words('common.sep'));
export const ratio = (done, total) => tr('common.ratio', { done: num(done), total: num(total) });
export const byName = (a, b) => formatter('names', (l) => new Intl.Collator(l)).compare(a.name, b.name);

/* ---------- التواريخ: مفتاح اليوم يُنسّق على UTC فلا ينزاح مع توقيت الجهاز ---------- */

const format = (name, options, date) =>
  formatter(name, (l) => new Intl.DateTimeFormat(l, { timeZone: 'UTC', ...options })).format(date)
    .replace('الاثنين', 'الإثنين') // إملاء التصميم المعتمد
    .replace(/[\u202f\u00a0]/g, ' ');
const utc = (key) => { const { y, m, d } = parseKey(key); return Date.UTC(y, m - 1, d); };

/** style: long أو short. الاسم القصير في العربية هو الكامل نفسه. */
export const dayName = (key, style = 'long') => format(`day-${style}`, { weekday: style }, utc(key));
/** من الأحد (٠) إلى السبت (٦). */
export const dayNames = (style = 'long') => Array.from({ length: 7 }, (_, i) => format(`day-${style}`, { weekday: style }, Date.UTC(2023, 0, 1 + i)));
export const monthNames = () => Array.from({ length: 12 }, (_, i) => format('month', { month: 'long' }, Date.UTC(2023, i, 1)));
export const monthTitle = (y, m) => format('month-year', { month: 'long', year: 'numeric' }, Date.UTC(y, m - 1, 1));

const showsYear = (key, year, today) => year === true || (year === 'auto' && key.slice(0, 4) !== today.slice(0, 4));

/** «الثلاثاء، ١٠ نوفمبر» مع السنة عندما تختلف عن السنة الحالية. */
export function longDate(key, { year = 'auto', today = toKey() } = {}) {
  const base = { weekday: 'long', day: 'numeric', month: 'long' };
  return showsYear(key, year, today) ? format('long-year', { ...base, year: 'numeric' }, utc(key)) : format('long', base, utc(key));
}

/** «١٠ نوفمبر» */
export function shortDate(key, { year = 'auto', today = toKey() } = {}) {
  const base = { day: 'numeric', month: 'short' };
  return showsYear(key, year, today) ? format('short-year', { ...base, year: 'numeric' }, utc(key)) : format('short', base, utc(key));
}

const clock = (time) => { const [h, m] = time.split(':').map(Number); return Date.UTC(2023, 0, 1, h, m); };
/** «٩:٣٠ ص» */
export const timeText = (time) => format('time', { hour: 'numeric', minute: '2-digit', hour12: true }, clock(time));
export const hourText = (hour) => format('hour', { hour: 'numeric', hour12: true }, clock(`${hour}:00`));

export function momentText(iso) {
  const date = new Date(iso);
  return `${longDate(toKey(date))} · ${timeText(`${date.getHours()}:${date.getMinutes()}`)}`;
}

/** تطبيع للبحث فقط؛ النص الأصلي لا يتغيّر. */
export const fold = (value) =>
  latinDigits(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
