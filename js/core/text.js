// نصوص عربية: أرقام، تمييز العدد، وتطبيع البحث.
import { DAY_NAMES, MONTH_NAMES, parseKey, weekday, toKey } from './dates.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const digits = (value) => String(value).replace(/\d/g, (d) => AR_DIGITS[d]);

/** يحوّل الأرقام العربية والفارسية إلى لاتينية للتحليل. */
export const latinDigits = (value) =>
  String(value)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0);

const NOUNS = {
  task: ['لا مهام', 'مهمة واحدة', 'مهمتان', 'مهام', 'مهمة'],
  minute: ['٠ دقيقة', 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة'],
  hour: ['٠ ساعة', 'ساعة', 'ساعتان', 'ساعات', 'ساعة'],
  day: ['٠ يوم', 'يوم واحد', 'يومان', 'أيام', 'يومًا'],
  result: ['لا نتائج', 'نتيجة واحدة', 'نتيجتان', 'نتائج', 'نتيجة'],
  image: ['لا صور', 'صورة واحدة', 'صورتان', 'صور', 'صورة'],
  item: ['لا عناصر', 'عنصر واحد', 'عنصران', 'عناصر', 'عنصرًا'],
  event: ['لا أحداث', 'حدث واحد', 'حدثان', 'أحداث', 'حدثًا'],
  reminder: ['لا تذكيرات', 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيرًا'],
};

/** count(3,'task') ← «٣ مهام» */
export function count(n, noun) {
  const [zero, one, two, few, many] = NOUNS[noun];
  if (n === 0) return zero;
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  if (r >= 3 && r <= 10) return `${digits(n)} ${few}`;
  return `${digits(n)} ${r >= 11 ? many : NOUNS[noun][4].replace(/ًا$/, '')}`;
}

export function duration(minutes) {
  const m = Math.round(minutes);
  if (m < 60) return count(m, 'minute');
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${count(h, 'hour')} و${count(rest, 'minute')}` : count(h, 'hour');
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

export const dayName = (key) => DAY_NAMES[weekday(key)];
export const monthTitle = (y, m) => `${MONTH_NAMES[m - 1]} ${digits(y)}`;

/** «الثلاثاء، ١٠ نوفمبر» مع السنة عندما تختلف عن السنة الحالية. */
export function longDate(key, { year = 'auto', weekdayName = true, today = toKey() } = {}) {
  const { y, m, d } = parseKey(key);
  const showYear = year === true || (year === 'auto' && y !== parseKey(today).y);
  const base = `${digits(d)} ${MONTH_NAMES[m - 1]}${showYear ? ` ${digits(y)}` : ''}`;
  return weekdayName ? `${dayName(key)}، ${base}` : base;
}

export const shortDate = (key) => longDate(key, { weekdayName: false });

/** «٩:٣٠ ص» */
export function timeText(time) {
  const [h, m] = time.split(':').map(Number);
  return digits(`${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`);
}

export function momentText(iso) {
  const date = new Date(iso);
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${longDate(toKey(date))} · ${timeText(time)}`;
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
