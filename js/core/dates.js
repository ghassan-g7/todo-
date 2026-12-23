// التواريخ المحلية (Gregorian). يوم العمل نص YYYY-MM-DD ولا يُشتق أبداً من UTC.

export const DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const pad = (n, len = 2) => String(n).padStart(len, '0');

export const makeKey = (y, m, d) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;

/** تاريخ الجهاز المحلي للحظة معيّنة. */
export const toKey = (date = new Date()) =>
  makeKey(date.getFullYear(), date.getMonth() + 1, date.getDate());

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}

export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function isKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { y, m, d } = parseKey(value);
  return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export const isTime = (value) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// حساب الأيام على UTC حتى لا يؤثر التوقيت الصيفي
const serial = (key) => {
  const { y, m, d } = parseKey(key);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

export function addDays(key, n) {
  const date = new Date((serial(key) + n) * 86400000);
  return makeKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export const diffDays = (a, b) => serial(b) - serial(a);
export const weekday = (key) => (((serial(key) + 4) % 7) + 7) % 7; // 1970-01-01 = الخميس

export function addMonths(key, n) {
  const { y, m, d } = parseKey(key);
  const index = y * 12 + (m - 1) + n;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  return makeKey(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** الأسبوع من الأحد إلى السبت. */
export function weekOf(key) {
  const start = addDays(key, -weekday(key));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** أسابيع كاملة تغطي الشهر. */
export function monthGrid(y, m) {
  const first = makeKey(y, m, 1);
  const start = addDays(first, -weekday(first));
  const last = makeKey(y, m, daysInMonth(y, m));
  const cells = Math.ceil((diffDays(start, last) + 1) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(start, i));
}

export const monthRange = (key) => {
  const { y, m } = parseKey(key);
  return [makeKey(y, m, 1), makeKey(y, m, daysInMonth(y, m))];
};

/** لحظة محلية من تاريخ ووقت اختياري. */
export function localDate(key, time = '00:00') {
  const { y, m, d } = parseKey(key);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0);
}

export const startOfNextDay = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

/** لحظة انتهاء الموعد: الموعد بلا وقت ينتهي بنهاية يومه المحلي. */
export const dueMoment = (due) =>
  due.time ? localDate(due.date, due.time) : localDate(addDays(due.date, 1));
