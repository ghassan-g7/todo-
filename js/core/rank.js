// ترتيب كسري: نقل بطاقة يغيّر رتبتها وحدها، فيبقى التراجع دقيقاً ولا تتأثر البطاقات الأخرى.
// الخوارزمية: fractional indexing (David Greenspan، CC0).

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function midpoint(a, b) {
  if (b !== null) {
    let n = 0;
    while ((a[n] || '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;
  if (db - da > 1) return DIGITS[Math.round(0.5 * (da + db))];
  if (b && b.length > 1) return b.slice(0, 1);
  return DIGITS[da] + midpoint(a.slice(1), null);
}

function integerLength(head) {
  if (head >= 'a' && head <= 'z') return head.charCodeAt(0) - 97 + 2;
  if (head >= 'A' && head <= 'Z') return 90 - head.charCodeAt(0) + 2;
  return 0;
}

export function isRank(value) {
  if (typeof value !== 'string' || !/^[0-9A-Za-z]+$/.test(value)) return false;
  const len = integerLength(value[0]);
  return len > 0 && value.length >= len && !(value.length > len && value.endsWith('0'));
}

function increment(x) {
  const [head, ...rest] = x.split('');
  for (let i = rest.length - 1; i >= 0; i--) {
    const d = DIGITS.indexOf(rest[i]) + 1;
    if (d < DIGITS.length) { rest[i] = DIGITS[d]; return head + rest.join(''); }
    rest[i] = '0';
  }
  if (head === 'Z') return 'a0';
  if (head === 'z') return null;
  const h = String.fromCharCode(head.charCodeAt(0) + 1);
  if (h > 'a') rest.push('0'); else rest.pop();
  return h + rest.join('');
}

function decrement(x) {
  const [head, ...rest] = x.split('');
  for (let i = rest.length - 1; i >= 0; i--) {
    const d = DIGITS.indexOf(rest[i]) - 1;
    if (d >= 0) { rest[i] = DIGITS[d]; return head + rest.join(''); }
    rest[i] = 'z';
  }
  if (head === 'a') return 'Zz';
  if (head === 'A') return null;
  const h = String.fromCharCode(head.charCodeAt(0) - 1);
  if (h < 'Z') rest.push('z'); else rest.pop();
  return h + rest.join('');
}

/** رتبة بين رتبتين؛ null تعني بداية القائمة أو نهايتها. */
export function rankBetween(a, b) {
  if (a !== null && b !== null && a >= b) throw new RangeError(`rank order: ${a} >= ${b}`);
  if (a === null) {
    if (b === null) return 'a0';
    const ib = b.slice(0, integerLength(b[0]));
    if (ib === 'A' + '0'.repeat(26)) return ib + midpoint('', b.slice(ib.length));
    return ib < b ? ib : decrement(ib);
  }
  const ia = a.slice(0, integerLength(a[0]));
  const fa = a.slice(ia.length);
  if (b === null) return increment(ia) ?? ia + midpoint(fa, null);
  const ib = b.slice(0, integerLength(b[0]));
  if (ia === ib) return ia + midpoint(fa, b.slice(ib.length));
  const next = increment(ia);
  return next < b ? next : ia + midpoint(fa, null);
}

export const byRank = (x, y) =>
  x.rank < y.rank ? -1 : x.rank > y.rank ? 1
    : x.createdAt < y.createdAt ? -1 : x.createdAt > y.createdAt ? 1
      : x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
