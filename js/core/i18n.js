// اللغة الحالية ونصوصها. الترجمة للواجهة فقط: ما يكتبه المستخدم يمر كقيمة ولا يُترجم.
import ar from '../i18n/ar.js';
import en from '../i18n/en.js';

const PACKS = {
  ar: { words: ar, dir: 'rtl', locale: 'ar-EG-u-ca-gregory-nu-arab', foreign: /[A-Za-z\u00C0-\u024F]/ },
  en: { words: en, dir: 'ltr', locale: 'en-US-u-ca-gregory-nu-latn', foreign: /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/ },
};
/** ما يُحفظ في التفضيلات. system تتبع لغة الجهاز. */
export const LANGUAGES = ['ar', 'en', 'system'];

// boot.js حدّد اللغة على <html> قبل أول رسم
const started = globalThis.document?.documentElement.lang;
let current = started in PACKS ? started : 'ar';

export const language = () => current;
export const direction = () => PACKS[current].dir;
export const isRtl = () => PACKS[current].dir === 'rtl';
export const locale = () => PACKS[current].locale;

/** لغة الجهاز الأولى إن كانت مدعومة، وإلا الإنجليزية. القاعدة نفسها في boot.js. */
export const systemLanguage = (tag = globalThis.navigator?.language) => (/^ar\b/i.test(tag ?? '') ? 'ar' : 'en');
export const resolveLanguage = (pref) => (pref === 'system' ? systemLanguage() : pref in PACKS ? pref : 'ar');

/** يعيد true عندما تتغير اللغة فعلًا. */
export function setLanguage(next) {
  if (next === current || !(next in PACKS)) return false;
  current = next;
  return true;
}

/** نص المفتاح كما هو في القاموس. المفتاح الناقص يظهر بالإنجليزية بدل أن تتعطل الشاشة. */
export const words = (key) => PACKS[current].words[key] ?? en[key] ?? key;

/** يعزل القيمة المكتوبة باتجاه مخالف، فلا تعيد ترتيب الجملة من حولها. */
const isolate = (value) => (typeof value === 'string' && PACKS[current].foreign.test(value) ? `\u2068${value}\u2069` : value);
const settle = (value) => isolate(typeof value === 'function' ? value() : value);

/** أجزاء الجملة بترتيب اللغة. القيمة قد تكون نصًا أو عنصر DOM. */
export const parts = (key, params = {}) =>
  words(key).split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? settle(params[piece] ?? '') : piece));

/** tr('move.day', { day }) ← «نُقلت إلى الأربعاء.» */
export const tr = (key, params) => (params ? parts(key, params).join('') : words(key));

/** نص مؤجل لما يبقى على الشاشة: العناوين والأزرار والتنبيهات. يُقرأ عند كل رسم فيتبع تغيير اللغة. */
export const tx = (key, params) => () => tr(key, params);
export const val = (text) => (typeof text === 'function' ? text() : text);

const cache = new Map();
/** منسّقات Intl مكلفة الإنشاء، فيُحفظ واحد لكل لغة واستخدام. */
export function formatter(name, make) {
  const key = `${current} ${name}`;
  if (!cache.has(key)) cache.set(key, make(locale()));
  return cache.get(key);
}
