import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../js/core/dates.js';
import { byRank, isRank, rankBetween } from '../../js/core/rank.js';
import { count, duration, fold, longDate } from '../../js/core/text.js';
import { safeUrl } from '../../js/core/schema.js';

test('حدود الأسبوع والشهر والسنة', () => {
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(D.weekday('2026-11-10'), 2);
  assert.deepEqual(D.weekOf('2026-11-10'), ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
  assert.deepEqual(D.weekOf('2027-01-01').slice(0, 1), ['2026-12-27']);
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.addMonths('2026-01-15', -1), '2025-12-15');
  for (let i = 0; i < 800; i++) {
    const key = D.addDays('2025-01-01', i);
    const { y, m, d } = D.parseKey(key);
    assert.equal(D.weekday(key), new Date(y, m - 1, d, 12).getDay());
  }
});

test('شبكة الشهر أسابيع كاملة تبدأ بالأحد', () => {
  for (let m = 1; m <= 12; m++) {
    const grid = D.monthGrid(2026, m);
    assert.equal(grid.length % 7, 0);
    assert.equal(D.weekday(grid[0]), 0);
    assert.ok(grid.includes(D.makeKey(2026, m, 1)) && grid.includes(D.makeKey(2026, m, D.daysInMonth(2026, m))));
  }
});

test('التحقق من التاريخ والوقت', () => {
  assert.ok(D.isKey('2028-02-29'));
  assert.ok(!D.isKey('2026-02-29') && !D.isKey('2026-13-01') && !D.isKey('x') && !D.isKey(null));
  assert.ok(D.isTime('23:59') && !D.isTime('24:00'));
});

test('الموعد بلا وقت ينتهي بنهاية يومه المحلي', () => {
  assert.equal(D.dueMoment({ date: '2026-11-10', time: null }).getTime(), new Date(2026, 10, 11).getTime());
  assert.equal(D.dueMoment({ date: '2026-11-10', time: '09:30' }).getTime(), new Date(2026, 10, 10, 9, 30).getTime());
});

test('الرتب تحفظ الترتيب مع إدراج عشوائي', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const list = [];
  for (let i = 0; i < 4000; i++) {
    const at = rnd(4) === 0 ? 0 : rnd(3) === 0 ? list.length : rnd(list.length + 1);
    const rank = rankBetween(list[at - 1] ?? null, list[at] ?? null);
    assert.ok(isRank(rank), rank);
    list.splice(at, 0, rank);
  }
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1] < list[i]);
  assert.throws(() => rankBetween('a1', 'a0'));
  assert.deepEqual([{ id: 'b', rank: 'a1', createdAt: '' }, { id: 'a', rank: 'a1', createdAt: '' }].sort(byRank).map((x) => x.id), ['a', 'b']);
});

test('تمييز العدد والأرقام والتاريخ', () => {
  assert.equal(count(0, 'task'), 'لا مهام');
  assert.equal(count(2, 'task'), 'مهمتان');
  assert.equal(count(3, 'task'), '٣ مهام');
  assert.equal(count(11, 'task'), '١١ مهمة');
  assert.equal(count(103, 'task'), '١٠٣ مهام');
  assert.equal(count(45, 'minute'), '٤٥ دقيقة');
  assert.equal(count(5, 'minute'), '٥ دقائق');
  assert.equal(duration(90), 'ساعة و٣٠ دقيقة');
  assert.equal(longDate('2026-11-10', { today: '2026-01-01' }), 'الثلاثاء، ١٠ نوفمبر');
  assert.equal(longDate('2027-11-10', { today: '2026-01-01' }), 'الأربعاء، ١٠ نوفمبر ٢٠٢٧');
});

test('تطبيع البحث وسلامة الروابط', () => {
  assert.equal(fold('  مُراجعـة الإختبار ٢٠ '), fold('مراجعه الاختبار 20'));
  assert.equal(safeUrl('example.com/a'), 'https://example.com/a');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'مرحبا', '']) assert.equal(safeUrl(bad), null);
});
