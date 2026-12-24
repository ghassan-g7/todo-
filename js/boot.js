// يُنفَّذ قبل أول رسم، فلا يومض مظهر أو اتجاه غير الذي اختاره المستخدم.
// اللغة لمن لم يختر: العربية. لغة الجهاز غير المدعومة تصبح الإنجليزية، كما في core/i18n.js.
(function () {
  var root = document.documentElement;
  var look = {};
  try { look = JSON.parse(localStorage.getItem('mahami.look')) || {}; } catch (e) { /* القيم الافتراضية */ }
  var light = look.theme === 'light' || (look.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  var english = look.language === 'en' || (look.language === 'system' && !/^ar\b/i.test(navigator.language || ''));
  root.dataset.theme = light ? 'light' : 'dark';
  root.dataset.density = ['compact', 'comfortable', 'spacious'].includes(look.density) ? look.density
    : matchMedia('(max-width: 51.25em)').matches ? 'comfortable' : 'compact';
  root.dataset.bg = look.background || 'plain';
  root.dataset.accent = look.accent || 'mint';
  root.lang = english ? 'en' : 'ar';
  root.dir = english ? 'ltr' : 'rtl';
  if (light) document.querySelector('meta[name="theme-color"]').content = '#f3f5f9';
  if (english) document.title = 'Mahami';
}());
